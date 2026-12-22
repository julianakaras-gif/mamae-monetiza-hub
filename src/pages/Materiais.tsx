import { useMemo } from "react";
import { Link, Navigate } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { useProject } from "@/hooks/useProject";
import { useTrilhas } from "@/hooks/useTrilhas";
import { findAgent } from "@/data/agents";
import PromptPonte from "@/components/PromptPonte";
import { BRIDGE_PROMPT_COLUMNS, bridgePromptKeys, type BridgePrompt } from "@/lib/bridgePrompts";
import { TIPO_LABEL, type TipoEntrega } from "../../supabase/functions/_shared/prompt-ponte";

// Os prompts-ponte da aluna, o mais recente de cada conversa.
const Materiais = () => {
  const { user } = useAuth();
  const { projects } = useProject();
  const { promptPonte, loading: trilhasLoading } = useTrilhas();
  const queryClient = useQueryClient();

  const { data, isLoading, error, refetch } = useQuery({
    queryKey: bridgePromptKeys.mine(user?.id),
    enabled: !!user && promptPonte.length > 0,
    queryFn: async (): Promise<BridgePrompt[]> => {
      const { data, error } = await supabase
        .from("bridge_prompts")
        .select(BRIDGE_PROMPT_COLUMNS)
        .order("created_at", { ascending: false })
        .order("id", { ascending: false })
        .limit(200);
      if (error) throw error;
      return data ?? [];
    },
  });

  const latest = useMemo(() => {
    const seen = new Set<string>();
    return (data ?? []).filter((p) => (seen.has(p.session_id) ? false : (seen.add(p.session_id), true)));
  }, [data]);

  if (trilhasLoading) {
    return (
      <div className="h-full flex items-center justify-center">
        <div className="w-6 h-6 border-2 border-primary border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }
  // Nesta etapa a área só existe para quem tem o prompt-ponte ligado.
  if (promptPonte.length === 0) return <Navigate to="/home" replace />;

  return (
    <div className="p-4 md:p-8 max-w-3xl mx-auto animate-fade-in">
      <h1 className="font-display text-2xl text-foreground">Meus materiais</h1>
      <p className="text-sm text-muted-foreground mt-1 mb-6">
        Os textos para colar no seu Muse ficam guardados aqui. Você pode copiar e editar quando quiser.
      </p>

      {isLoading ? (
        <p role="status" className="text-sm text-muted-foreground">Carregando seus materiais…</p>
      ) : error ? (
        <div role="alert" className="text-sm text-foreground">
          Não consegui carregar seus materiais.{" "}
          <button type="button" onClick={() => refetch()} className="text-primary underline">Tentar novamente</button>
        </div>
      ) : latest.length === 0 ? (
        <p className="text-sm text-muted-foreground">
          Ainda não há nenhum material. Ele aparece aqui quando a Lira concluir a entrega do seu produto.
        </p>
      ) : (
        <ul className="space-y-6 list-none p-0 m-0">
          {latest.map((p) => {
            const project = projects.find((x) => x.id === p.project_id);
            const agentName = findAgent(p.agent_id)?.name ?? "especialista";
            return (
              <li key={p.id} data-testid="material">
                <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 mb-2">
                  <p className="text-sm font-semibold text-foreground m-0">
                    {TIPO_LABEL[p.delivery_type as TipoEntrega] ?? "Material"}
                    {project ? ` · ${project.name}` : ""}
                  </p>
                  <p className="text-xs text-muted-foreground m-0">
                    {new Date(p.created_at).toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" })}
                    {p.copied_at ? " · já copiado" : ""}
                  </p>
                </div>
                <PromptPonte
                  ponte={p}
                  onSaved={() => queryClient.invalidateQueries({ queryKey: bridgePromptKeys.all })}
                />
                <Link to={`/chat/${p.agent_id}?session=${p.session_id}`} className="inline-block mt-2 text-sm text-primary underline">
                  Abrir a conversa com a {agentName}
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
};

export default Materiais;
