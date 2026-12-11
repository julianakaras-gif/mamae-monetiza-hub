import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { monthStartBrasilia } from "@/lib/messageUsage";

export const messageUsageKey = (userId: string | undefined) => ["message-usage", userId];

// Mensagens enviadas pela aluna no mês (todos os robôs). As regras de acesso do
// banco já limitam a leitura às conversas da própria aluna.
export function useMessageUsage() {
  const { user } = useAuth();
  const { data } = useQuery({
    queryKey: messageUsageKey(user?.id),
    enabled: !!user,
    queryFn: async () => {
      const { count, error } = await supabase
        .from("messages")
        .select("id", { count: "exact", head: true })
        .eq("role", "user")
        .gte("created_at", monthStartBrasilia());
      if (error) throw error;
      return count ?? 0;
    },
  });
  return data ?? null;
}
