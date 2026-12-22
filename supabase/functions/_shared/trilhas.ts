// Regra de desbloqueio aplicada pelo servidor, a partir do conteúdo das trilhas (só no servidor).
import { TRILHAS, TRILHAS_SOFIA_NOVA, trilhaDoProjeto } from "./trilha-defs.ts";
import { groupSteps, isFreeAgent, stepStatus, type ProgressRow, type StepStatus, type TrilhaDef, type TrilhaId, type VarianteTrilha } from "./trilha-rules.ts";

export { groupSteps, isFreeAgent, stepStatus };
export type { ProgressRow, StepStatus, TrilhaId, VarianteTrilha };

export function isTrilhaId(value: unknown): value is TrilhaId {
  return typeof value === "string" && Object.prototype.hasOwnProperty.call(TRILHAS, value);
}

/** `nova`: etapas de quem está na Sofia nova (Produto Próprio começa na Aya, sem a Clara). */
const defs = (nova?: boolean) => (nova ? TRILHAS_SOFIA_NOVA : TRILHAS);

export function trilhaNodes(trilhaId: TrilhaId | null | undefined, v: boolean | VarianteTrilha = false): string[][] {
  if (!isTrilhaId(trilhaId)) return [];
  return groupSteps((typeof v === "boolean" ? defs(v)[trilhaId] : trilhaDoProjeto(trilhaId, v)).passos);
}

export function isTrailAgent(agentId: string): boolean {
  return (Object.keys(TRILHAS) as TrilhaId[]).some((id) => trilhaNodes(id).some((n) => n.includes(agentId)));
}

/** Trilhas que a pessoa pode receber: as dos próprios projetos; administradora recebe todas. */
export function trilhasFor(projectTrilhas: unknown[], isAdmin: boolean, nova = false): Partial<Record<TrilhaId, TrilhaDef>> {
  const ids = isAdmin ? (Object.keys(TRILHAS) as TrilhaId[]) : [...new Set(projectTrilhas.filter(isTrilhaId))];
  const out: Partial<Record<TrilhaId, TrilhaDef>> = {};
  for (const id of ids) out[id] = defs(nova)[id];
  return out;
}

function statusFor(agentId: string, trilhaId: unknown, rows: ProgressRow[], nova = false, variante?: VarianteTrilha): StepStatus {
  const completed = new Set(rows.filter((r) => r.completed).map((r) => r.agent_id));
  const skipped = new Set(rows.filter((r) => r.skipped).map((r) => r.agent_id));
  // Sem variante (toda conta fora do pacote de melhorias), as etapas são exatamente as de sempre.
  const v = variante ? { nova, ...variante, feitos: new Set([...completed, ...skipped]) } : nova;
  return stepStatus(trilhaNodes(isTrilhaId(trilhaId) ? trilhaId : null, v), agentId, completed, skipped);
}

/** Pode conversar com o robô (e concluir a etapa dele) neste projeto? */
export function canUseAgent(input: { agentId: string; trilhaId: unknown; rows: ProgressRow[]; isAdmin?: boolean; nova?: boolean; variante?: VarianteTrilha }): boolean {
  if (isFreeAgent(input.agentId) || input.isAdmin) return true;
  return statusFor(input.agentId, input.trilhaId, input.rows, input.nova, input.variante) !== "locked";
}

/** Pode pular a etapa? Só a que está liberada agora (ou que já estava pulada). */
export function canSkipAgent(input: { agentId: string; trilhaId: unknown; rows: ProgressRow[]; isAdmin?: boolean; nova?: boolean; variante?: VarianteTrilha }): boolean {
  if (isFreeAgent(input.agentId)) return false;
  if (input.isAdmin) return isTrailAgent(input.agentId);
  const status = statusFor(input.agentId, input.trilhaId, input.rows, input.nova, input.variante);
  return status === "unlocked" || status === "skipped";
}
