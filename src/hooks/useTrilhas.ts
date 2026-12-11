import { useCallback } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { useProject } from "@/hooks/useProject";
import type { TrilhaDef, TrilhaId } from "@/data/agents";
import { groupSteps } from "../../supabase/functions/_shared/trilha-rules";

type Trilhas = Partial<Record<TrilhaId, TrilhaDef>>;
const EMPTY: Trilhas = {};

/**
 * Etapas das trilhas, vindas do servidor: só as trilhas dos projetos da própria aluna
 * (administradora recebe todas). O app não guarda a lista de etapas.
 */
export function useTrilhas() {
  const { user } = useAuth();
  const { projects } = useProject();
  // Busca de novo quando um projeto ganha trilha (ex.: logo depois da Sofia).
  const owned = [...new Set(projects.map((p) => p.trilha).filter(Boolean))].sort().join(",");

  const { data = EMPTY, isLoading } = useQuery({
    queryKey: ["trilhas", user?.id, owned],
    enabled: !!user,
    staleTime: 10 * 60 * 1000,
    queryFn: async (): Promise<Trilhas> => {
      const { data, error } = await supabase.functions.invoke("get-trilhas", { body: {} });
      if (error) throw error;
      return (data?.trilhas ?? {}) as Trilhas;
    },
  });

  const nodesOf = useCallback(
    (trilhaId: string | null | undefined): string[][] => {
      const def = trilhaId ? data[trilhaId as TrilhaId] : undefined;
      return def ? groupSteps(def.passos) : [];
    },
    [data],
  );

  return { trilhas: data, nodesOf, loading: isLoading };
}
