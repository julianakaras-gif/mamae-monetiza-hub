// Regras puras de transição para a Sofia nova. Nunca apaga nem modifica conversas anteriores.
import { type ProgressRow } from "./trilha-rules.ts";

/** Quem já passou da Clara (ou de outra etapa depois dela) mantém a trilha antiga. */
export function precisaSofiaNova(trilha: unknown, rows: ProgressRow[], jaTemDiagnosticoNovo = false): boolean {
  if (jaTemDiagnosticoNovo) return true;
  if (!trilha) return true;
  if (trilha !== "pp") return false; // terminou Sofia e não tem Clara nessa trilha
  return !rows.some((r) => (r.completed || r.skipped) && !["sofia", "serena"].includes(r.agent_id));
}

/** O resumo novo, depois de confirmado, define a versão deste projeto. */
export function usaEtapasNovas(rows: ProgressRow[], confirmado: boolean): boolean {
  return confirmado && !rows.some((r) => r.agent_id === "clara" && (r.completed || r.skipped));
}
