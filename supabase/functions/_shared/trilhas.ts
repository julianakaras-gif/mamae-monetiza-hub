// Regra de desbloqueio aplicada pelo servidor, a partir do conteúdo das trilhas (só no servidor).
import { TRILHAS } from "./trilha-defs.ts";
import { groupSteps, isFreeAgent, stepStatus, type ProgressRow, type StepStatus, type TrilhaDef, type TrilhaId } from "./trilha-rules.ts";

export { groupSteps, isFreeAgent, stepStatus };
export type { ProgressRow, StepStatus, TrilhaId };

export function isTrilhaId(value: unknown): value is TrilhaId {
  return typeof value === "string" && Object.prototype.hasOwnProperty.call(TRILHAS, value);
}

export function trilhaNodes(trilhaId: TrilhaId | null | undefined): string[][] {
  return isTrilhaId(trilhaId) ? groupSteps(TRILHAS[trilhaId].passos) : [];
}

export function isTrailAgent(agentId: string): boolean {
  return (Object.keys(TRILHAS) as TrilhaId[]).some((id) => trilhaNodes(id).some((n) => n.includes(agentId)));
}

/** Trilhas que a pessoa pode receber: as dos próprios projetos; administradora recebe todas. */
export function trilhasFor(projectTrilhas: unknown[], isAdmin: boolean): Partial<Record<TrilhaId, TrilhaDef>> {
  const ids = isAdmin ? (Object.keys(TRILHAS) as TrilhaId[]) : [...new Set(projectTrilhas.filter(isTrilhaId))];
  const out: Partial<Record<TrilhaId, TrilhaDef>> = {};
  for (const id of ids) out[id] = TRILHAS[id];
  return out;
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
