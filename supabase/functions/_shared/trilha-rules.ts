// Regras puras das trilhas (agrupamento e desbloqueio), sem o conteúdo delas.
// Usadas pela tela e pelo servidor; sem imports do Deno, para o Vitest exercitar o mesmo código.

export type TrilhaId = "af" | "ugc" | "pp" | "dk";
export type StepStatus = "locked" | "unlocked" | "completed" | "skipped";
export type ProgressRow = { agent_id: string; completed?: boolean | null; skipped?: boolean | null };

export interface TrilhaAlternativa {
  agentId: string;
  nome: string;
  oque: string;
}

export interface TrilhaStep {
  ordem: number;
  agentId: string;
  oque: string;
  textoAntes?: string;
  textoDepois?: string;
  divisoria?: string;
  alternativas?: TrilhaAlternativa[];
}

export interface TrilhaDef {
  id: TrilhaId;
  nome: string;
  objetivo: string;
  descricao: string;
  cor: string;
  emoji: string;
  passos: TrilhaStep[];
}

/**
 * Versão das etapas de um projeto. `nova`: Sofia nova (Produto Próprio sem a Clara). `semTalia`: pacote de
 * melhorias, a Aya fecha formato e preço. `formato`: o formato fechado com a aluna (lira, noa ou eron);
 * `feitos`: etapas concluídas ou puladas, para não esconder uma opção que ela já fez.
 */
export type VarianteTrilha = { nova?: boolean; semTalia?: boolean; formato?: string | null; feitos?: ReadonlySet<string> };

// Sofia (diagnóstico) e Serena (apoio) ficam sempre liberadas e não fazem parte de nenhuma trilha.
export const FREE_AGENTS: readonly string[] = ["sofia", "serena"];

export function isFreeAgent(agentId: string): boolean {
  return FREE_AGENTS.includes(agentId);
}

/**
 * Agrupa os passos em etapas: passos seguidos com o mesmo robô (ex.: Manu 4x) são uma
 * conversa só, e um passo com alternativas vira uma etapa com os robôs das opções juntos.
 */
export function groupSteps(passos: Array<{ agentId: string; alternativas?: Array<{ agentId: string }> }>): string[][] {
  const nodes: string[][] = [];
  for (const passo of passos) {
    const ids = passo.alternativas ? passo.alternativas.map((a) => a.agentId) : [passo.agentId];
    const last = nodes[nodes.length - 1];
    if (last && !passo.alternativas && last.length === 1 && last[0] === ids[0]) continue;
    nodes.push(ids);
  }
  return nodes;
}

/** Situação de um robô dentro das etapas de uma trilha. É a regra que a tela mostra e que o servidor exige. */
export function stepStatus(
  nodes: string[][],
  agentId: string,
  completed: ReadonlySet<string>,
  skipped: ReadonlySet<string>,
  isAdmin = false,
): StepStatus {
  if (completed.has(agentId)) return "completed";
  if (skipped.has(agentId)) return "skipped";

  const nodeIndex = nodes.findIndex((n) => n.includes(agentId));
  if (nodeIndex === -1) return "locked";

  // Administradora vê todos os robôs da trilha liberados, para testar.
  if (isAdmin) return "unlocked";

  const isDone = (id: string) => completed.has(id) || skipped.has(id);
  const node = nodes[nodeIndex];
  // Escolha de um: se outra opção da mesma etapa já foi feita ou pulada, esta fica bloqueada.
  if (node.length > 1 && node.some((id) => id !== agentId && isDone(id))) return "locked";

  if (nodeIndex === 0) return "unlocked";
  return nodes[nodeIndex - 1].some(isDone) ? "unlocked" : "locked";
}
