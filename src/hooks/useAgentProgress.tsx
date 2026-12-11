import { useEffect, useState, useCallback, useMemo } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { useAdmin } from "@/hooks/useAdmin";
import { useProject } from "@/hooks/useProject";
import { useRealtimeProgress } from "@/contexts/AgentProgressContext";
import { findAgent, type Agent, type TrilhaId } from "@/data/agents";
import { useTrilhas } from "@/hooks/useTrilhas";
import { stepStatus, type StepStatus } from "../../supabase/functions/_shared/trilha-rules";
import { toast } from "sonner";

export type AgentStatus = StepStatus;

export function useAgentProgress(overrideTrilhaId?: TrilhaId) {
  const { user } = useAuth();
  const { isAdmin } = useAdmin();
  const { activeProject, activeProjectId } = useProject();
  const { realtimeCompleted } = useRealtimeProgress();

  const [favorites, setFavorites] = useState<Set<string>>(new Set());
  const queryClient = useQueryClient();
  const progressKey = ["agent-progress", user?.id, activeProjectId];
  const { nodesOf, loading: trilhasLoading } = useTrilhas();
  const { data: progressRows = [], isLoading: progressLoading } = useQuery({
    queryKey: progressKey,
    enabled: !!user && !!activeProjectId,
    queryFn: async () => {
      if (!user || !activeProjectId) return [];
      const { data, error } = await supabase.from("user_progress")
        .select("agent_id, completed, skipped")
        .eq("user_id", user.id).eq("project_id", activeProjectId);
      if (error) throw error;
      return data ?? [];
    },
  });
  const completedAgents = useMemo(() => new Set(progressRows.filter((r) => r.completed).map((r) => r.agent_id)), [progressRows]);
  const skippedAgents = useMemo(() => new Set(progressRows.filter((r) => r.skipped).map((r) => r.agent_id)), [progressRows]);

  const trilhaId = overrideTrilhaId ?? ((activeProject as any)?.trilha as TrilhaId | undefined);
  // Etapas da trilha: vêm do servidor, com o mesmo agrupamento que ele usa para liberar os robôs.
  const nodes = useMemo(() => nodesOf(trilhaId), [nodesOf, trilhaId]);
  const loading = progressLoading || trilhasLoading;

  const fetchData = useCallback(async () => {
    if (!user) return;
    const [, favRes] = await Promise.all([
      queryClient.invalidateQueries({ queryKey: ["agent-progress", user.id, activeProjectId] }),
      supabase
        .from("user_favorites")
        .select("agent_id")
        .eq("user_id", user.id),
    ]);

    setFavorites(new Set((favRes.data ?? []).map((r) => r.agent_id)));
  }, [user, activeProjectId, queryClient]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  // Mescla o que veio do banco com atualizações em tempo real
  const allCompleted = useMemo(() => {
    if (realtimeCompleted.size === 0) return completedAgents;
    return new Set([...completedAgents, ...realtimeCompleted]);
  }, [completedAgents, realtimeCompleted]);

  const isDone = useCallback(
    (agentId: string) => allCompleted.has(agentId) || skippedAgents.has(agentId),
    [allCompleted, skippedAgents]
  );

  // Mesma regra que o servidor exige para conversar, concluir e pular.
  function getAgentStatus(agentId: string): AgentStatus {
    return stepStatus(nodes, agentId, allCompleted, skippedAgents, !!isAdmin);
  }

  function getTrilhaProgress(): { done: number; total: number } {
    const done = nodes.filter((n) => n.some((id) => isDone(id))).length;
    return { done, total: nodes.length };
  }

  function getNextAgent(): Agent | null {
    for (const node of nodes) {
      for (const agentId of node) {
        if (getAgentStatus(agentId) === "unlocked") {
          const agent = findAgent(agentId);
          if (agent) return agent;
        }
      }
    }
    return null;
  }

  const { done: doneCount, total: totalAgents } = getTrilhaProgress();
  const progressPercent = totalAgents > 0 ? Math.round((doneCount / totalAgents) * 100) : 0;

  async function toggleFavorite(agentId: string) {
    if (!user) return;
    const isFav = favorites.has(agentId);
    if (isFav) {
      await supabase
        .from("user_favorites")
        .delete()
        .eq("user_id", user.id)
        .eq("agent_id", agentId);
      setFavorites((prev) => {
        const next = new Set(prev);
        next.delete(agentId);
        return next;
      });
    } else {
      await supabase
        .from("user_favorites")
        .insert({ user_id: user.id, agent_id: agentId });
      setFavorites((prev) => new Set(prev).add(agentId));
    }
  }

  // Pular passa pelo servidor, que confere se a etapa está liberada no projeto.
  async function skipAgent(agentId: string) {
    if (!user || !activeProjectId) return;
    const { data: { session } } = await supabase.auth.getSession();
    const resp = await fetch(`${import.meta.env.VITE_SUPABASE_URL}/functions/v1/complete-agent`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${session?.access_token}` },
      body: JSON.stringify({ action: "skip", agent_id: agentId, project_id: activeProjectId }),
    }).catch(() => null);
    if (!resp || !resp.ok) {
      const err = resp ? await resp.json().catch(() => ({})) : {};
      toast.error(err.error || "Não foi possível pular a etapa");
    }
    await queryClient.invalidateQueries({ queryKey: progressKey });
  }

  return {
    loading,
    completedAgents: allCompleted,
    skippedAgents,
    favorites,
    getAgentStatus,
    getTrilhaProgress,
    getNextAgent,
    progressPercent,
    toggleFavorite,
    skipAgent,
    refetch: fetchData,
  };
}
