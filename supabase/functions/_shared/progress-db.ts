// Leitura, pelo servidor, da trilha de um projeto e do progresso da aluna nele.
import type { ProgressRow } from "./trilhas.ts";

export async function fetchProjectProgress(
  supabaseUrl: string,
  serviceKey: string,
  userId: string,
  projectId: string,
): Promise<{ found: boolean; trilhaId: string | null; rows: ProgressRow[] }> {
  const headers = { apikey: serviceKey, Authorization: `Bearer ${serviceKey}` };
  const [projRes, progRes] = await Promise.all([
    fetch(`${supabaseUrl}/rest/v1/projects?id=eq.${projectId}&user_id=eq.${userId}&select=trilha`, { headers }),
    fetch(
      `${supabaseUrl}/rest/v1/user_progress?user_id=eq.${userId}&project_id=eq.${projectId}&select=agent_id,completed,skipped`,
      { headers },
    ),
  ]);
  const proj = await projRes.json();
  const rows = await progRes.json();
  if (!projRes.ok || !progRes.ok || !Array.isArray(proj) || !Array.isArray(rows)) {
    throw new Error("Não foi possível ler o progresso do projeto");
  }
  if (proj.length === 0) return { found: false, trilhaId: null, rows: [] };
  return { found: true, trilhaId: proj[0].trilha ?? null, rows };
}
