// Ordem das etapas de cada trilha e regra de desbloqueio, usadas pela tela e pelo servidor.
// Sem imports do Deno, para o Vitest exercitar o mesmo código.
// A ordem aqui espelha TRILHAS em src/data/agents.ts (um teste garante que as duas listas batem).

export type TrilhaId = "af" | "ugc" | "pp" | "dk";
export type StepStatus = "locked" | "unlocked" | "completed" | "skipped";
export type ProgressRow = { agent_id: string; completed?: boolean | null; skipped?: boolean | null };

// Sofia (diagnóstico) e Serena (apoio) ficam sempre liberadas e não fazem parte de nenhuma trilha.
export const FREE_AGENTS: readonly string[] = ["sofia", "serena"];

// Um item em lista é uma etapa com escolha de um só robô (Lira, Noa ou Eron).
export const TRILHA_ORDER: Record<TrilhaId, Array<string | string[]>> = {
  af: ["bia", "alice", "kaia", "lumi", "nara", "kaena", "maia", "malu", "nina", "alana", "liora", "petra", "luna", "lucca", "vera", "luli"],
  ugc: ["manu", "manu", "manu", "manu", "maia", "alice", "luli", "petra", "kaia", "lumi", "nara", "malu", "liora", "lucca"],
  pp: ["clara", "aya", "talia", "alice", ["lira", "noa", "eron"], "kaia", "lumi", "nara", "kaena", "maia", "malu", "nina", "alana", "lucca", "petra", "liora", "luna", "vera", "cora"],
  dk: ["bill", "bill", "luli", "bia", "maia", "malu", "liora", "luna", "lucca"],
};

export function isTrilhaId(value: unknown): value is TrilhaId {
  return typeof value === "string" && Object.prototype.hasOwnProperty.call(TRILHA_ORDER, value);
}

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

export function trilhaNodes(trilhaId: TrilhaId | null | undefined): string[][] {
  if (!isTrilhaId(trilhaId)) return [];
  return groupSteps(
    TRILHA_ORDER[trilhaId].map((item) =>
      Array.isArray(item) ? { agentId: item[0], alternativas: item.map((agentId) => ({ agentId })) } : { agentId: item },
    ),
  );
}

export function isTrailAgent(agentId: string): boolean {
  return (Object.keys(TRILHA_ORDER) as TrilhaId[]).some((id) => trilhaNodes(id).some((n) => n.includes(agentId)));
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

function statusFor(agentId: string, trilhaId: unknown, rows: ProgressRow[]): StepStatus {
  const completed = new Set(rows.filter((r) => r.completed).map((r) => r.agent_id));
  const skipped = new Set(rows.filter((r) => r.skipped).map((r) => r.agent_id));
  return stepStatus(trilhaNodes(isTrilhaId(trilhaId) ? trilhaId : null), agentId, completed, skipped);
}

/** Pode conversar com o robô (e concluir a etapa dele) neste projeto? */
export function canUseAgent(input: { agentId: string; trilhaId: unknown; rows: ProgressRow[]; isAdmin?: boolean }): boolean {
  if (isFreeAgent(input.agentId) || input.isAdmin) return true;
  return statusFor(input.agentId, input.trilhaId, input.rows) !== "locked";
}

/** Pode pular a etapa? Só a que está liberada agora (ou que já estava pulada). */
export function canSkipAgent(input: { agentId: string; trilhaId: unknown; rows: ProgressRow[]; isAdmin?: boolean }): boolean {
  if (isFreeAgent(input.agentId)) return false;
  if (input.isAdmin) return isTrailAgent(input.agentId);
  const status = statusFor(input.agentId, input.trilhaId, input.rows);
  return status === "unlocked" || status === "skipped";
}
