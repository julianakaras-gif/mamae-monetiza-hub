// Regras puras de transição para a Sofia nova. Nunca apaga nem modifica conversas anteriores.
import { type ProgressRow } from "./trilha-rules.ts";

/**
 * A Sofia nova vale para projeto novo. Quem já conversou com a Sofia antiga continua de onde está:
 * projeto com trilha definida (terminou a Sofia antiga; em Produto Próprio a Clara segue visível) ou
 * projeto sem trilha que já respondeu à Sofia antiga. Uma vez no diagnóstico novo, continua nele.
 */
export function precisaSofiaNova(trilha: unknown, _rows: ProgressRow[], jaTemDiagnosticoNovo = false, conversouComAntiga = false): boolean {
  if (jaTemDiagnosticoNovo) return true;
  if (trilha) return false;
  return !conversouComAntiga;
}

/** O resumo novo, depois de confirmado, define a versão deste projeto. */
export function usaEtapasNovas(rows: ProgressRow[], confirmado: boolean): boolean {
  return confirmado && !rows.some((r) => r.agent_id === "clara" && (r.completed || r.skipped));
}
