import { useCallback } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { useProject } from "@/hooks/useProject";
import type { TrilhaDef, TrilhaId } from "@/data/agents";
import { groupSteps } from "../../supabase/functions/_shared/trilha-rules";

type Trilhas = Partial<Record<TrilhaId, TrilhaDef>>;
const EMPTY = { trilhas: {} as Trilhas, welcomes: {} as Record<string, string>, projectTrilhas: {} as Record<string, TrilhaDef>, resetProjects: [] as string[], sofiaNova: false, promptPonte: [] as string[], melhorias: false };

/**
 * Etapas das trilhas, vindas do servidor: só as trilhas dos projetos da própria aluna
 * (administradora recebe todas). O app não guarda a lista de etapas.
 */
export function useTrilhas() {
  const { user } = useAuth();
  const { projects, activeProjectId } = useProject();
  // Busca de novo quando um projeto ganha trilha (ex.: logo depois da Sofia).
  const owned = [...new Set(projects.map((p) => p.trilha).filter(Boolean))].sort().join(",");

  const { data = EMPTY, isLoading, error, refetch } = useQuery({
    queryKey: ["trilhas", user?.id, owned, projects.map((p) => `${p.id}:${p.trilha}`).join(",")],
    enabled: !!user,
    staleTime: 10 * 60 * 1000,
    queryFn: async (): Promise<typeof EMPTY> => {
      const { data, error } = await supabase.functions.invoke("get-trilhas", { body: {} });
      if (error) throw error;
      return { trilhas: (data?.trilhas ?? {}) as Trilhas, welcomes: data?.welcomes ?? {}, projectTrilhas: data?.projectTrilhas ?? {}, resetProjects: data?.resetProjects ?? [], sofiaNova: data?.sofiaNova ?? false, promptPonte: Array.isArray(data?.promptPonte) ? data.promptPonte : [], melhorias: data?.melhorias === true };
    },
  });

  const definitionOf = useCallback((trilhaId: string | null | undefined, projectId = activeProjectId) => {
    const def = projectId ? data.projectTrilhas[projectId] : undefined;
    return def && def.id === trilhaId ? def : trilhaId ? data.trilhas[trilhaId as TrilhaId] : undefined;
  }, [data, activeProjectId]);

  const nodesOf = useCallback(
    (trilhaId: string | null | undefined, projectId = activeProjectId): string[][] => {
      const def = definitionOf(trilhaId, projectId);
      return def ? groupSteps(def.passos) : [];
    },
    [definitionOf, activeProjectId],
  );

  return { trilhas: data.trilhas, welcomes: data.welcomes, nodesOf, definitionOf, resetProjects: data.resetProjects, sofiaNova: data.sofiaNova, promptPonte: data.promptPonte, melhorias: data.melhorias, loading: isLoading, error, retry: refetch };
}
