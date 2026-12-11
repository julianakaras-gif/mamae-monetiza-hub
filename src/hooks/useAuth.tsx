import { createContext, useCallback, useContext, useEffect, useRef, useState, ReactNode } from "react";
import { useNavigate } from "react-router-dom";
import { User, Session } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";
import { accessState } from "@/lib/access";

interface Profile {
  id: string;
  name: string | null;
  email: string | null;
  subscription_status: string;
  hotmart_purchase_id: string | null;
  subscription_plan?: string | null;
  access_until?: string | null;
  access_source?: string | null;
}

interface AuthContextType {
  user: User | null;
  session: Session | null;
  profile: Profile | null;
  loading: boolean;
  /** Acesso encerrado: a aluna só vê e copia o que já é dela. */
  readOnly: boolean;
  /** "active", "ended" ou "none" (conta nunca liberada). */
  access: "active" | "ended" | "none";
  refreshProfile: () => Promise<void>;
  signIn: (email: string, password: string) => Promise<{ error: any }>;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [loading, setLoading] = useState(true);
  // O perfil decide o acesso: a rota espera ele chegar antes de abrir qualquer tela.
  const [profileUserId, setProfileUserId] = useState<string | null>(null);
  const userIdRef = useRef<string | null>(null);
  const navigate = useNavigate();

  const fetchProfile = useCallback(async (userId: string) => {
    let data: Profile | null = null;
    for (let attempt = 0; attempt < 3; attempt++) {
      const res = await supabase.from("profiles").select("*").eq("id", userId).maybeSingle();
      if (!res.error) {
        data = res.data as Profile | null;
        break;
      }
      await new Promise((resolve) => setTimeout(resolve, 800));
    }
    if (userIdRef.current !== userId) return;
    setProfile(data);
    setProfileUserId(userId);
  }, []);

  const refreshProfile = useCallback(async () => {
    if (userIdRef.current) await fetchProfile(userIdRef.current);
  }, [fetchProfile]);

  // Ao voltar para o app, confere de novo o acesso (plano cancelado ou vencido enquanto a aba estava aberta).
  useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState === "visible") refreshProfile();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, [refreshProfile]);

  useEffect(() => {
    const { data: { subscription } } = supabase.auth.onAuthStateChange(
      async (event, session) => {
        // Link de criar/trocar senha: sempre abre a tela de nova senha
        if (event === "PASSWORD_RECOVERY" && window.location.pathname !== "/reset-password") {
          navigate("/reset-password", { replace: true });
        }
        setSession(session);
        setUser(session?.user ?? null);
        userIdRef.current = session?.user?.id ?? null;
        if (session?.user) {
          setTimeout(() => fetchProfile(session.user.id), 0);
        } else {
          setProfile(null);
          setProfileUserId(null);
        }
        setLoading(false);
      }
    );

    supabase.auth.getSession().then(({ data: { session } }) => {
      setSession(session);
      setUser(session?.user ?? null);
      userIdRef.current = session?.user?.id ?? null;
      if (session?.user) {
        fetchProfile(session.user.id);
      }
      setLoading(false);
    });

    return () => subscription.unsubscribe();
  }, []);

  const signIn = async (email: string, password: string) => {
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    return { error };
  };

  const signOut = async () => {
    await supabase.auth.signOut();
    setUser(null);
    setSession(null);
    setProfile(null);
    setProfileUserId(null);
    userIdRef.current = null;
  };

  // Com alguém logado, "carregando" vale até o perfil dessa pessoa chegar.
  const profileReady = !user || profileUserId === user.id;
  const access = accessState(profileReady ? profile : null);

  return (
    <AuthContext.Provider value={{
        user,
        session,
        profile: profileReady ? profile : null,
        loading: loading || !profileReady,
        readOnly: !!user && profileReady && access === "ended",
        access,
        refreshProfile,
        signIn,
        signOut,
      }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) throw new Error("useAuth must be used within AuthProvider");
  return context;
}
