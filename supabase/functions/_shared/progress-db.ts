// Leitura, pelo servidor, da trilha de um projeto e do progresso da aluna nele.
import type { ProgressRow } from "./trilhas.ts";
import { usaEtapasNovas } from "./sofia-lifecycle.ts";

export async function fetchProjectProgress(
  supabaseUrl: string,
  serviceKey: string,
  userId: string,
  projectId: string,
): Promise<{ found: boolean; trilhaId: string | null; rows: ProgressRow[]; nova: boolean }> {
  const headers = { apikey: serviceKey, Authorization: `Bearer ${serviceKey}` };
  const [projRes, progRes, diagRes] = await Promise.all([
    fetch(`${supabaseUrl}/rest/v1/projects?id=eq.${projectId}&user_id=eq.${userId}&select=trilha`, { headers }),
    fetch(
      `${supabaseUrl}/rest/v1/user_progress?user_id=eq.${userId}&project_id=eq.${projectId}&select=agent_id,completed,skipped`,
      { headers },
    ),
    fetch(`${supabaseUrl}/rest/v1/sofia_diagnostics?user_id=eq.${userId}&project_id=eq.${projectId}&confirmed_at=not.is.null&select=session_id&limit=1`, { headers }),
  ]);
  const proj = await projRes.json();
  const rows = await progRes.json();
  if (!projRes.ok || !progRes.ok || !Array.isArray(proj) || !Array.isArray(rows)) {
    throw new Error("Não foi possível ler o progresso do projeto");
  }
  if (proj.length === 0) return { found: false, trilhaId: null, rows: [], nova: false };
  const diag = await diagRes.json();
  return { found: true, trilhaId: proj[0].trilha ?? null, rows, nova: usaEtapasNovas(rows, diagRes.ok && Array.isArray(diag) && diag.length > 0) };
}
