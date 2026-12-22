// Leitura, pelo servidor, da trilha de um projeto e do progresso da aluna nele.
import type { ProgressRow, VarianteTrilha } from "./trilhas.ts";
import { usaEtapasNovas } from "./sofia-lifecycle.ts";
import { semTaliaNoProjeto } from "./melhorias.ts";
import { lerTaliaEFormato } from "./talia-db.ts";

export async function fetchProjectProgress(
  supabaseUrl: string,
  serviceKey: string,
  userId: string,
  projectId: string,
  // Pacote de melhorias ligado para a conta: lê também se a Talia sai da trilha e o formato fechado.
  opcoes: { melhorias?: boolean } = {},
): Promise<{ found: boolean; trilhaId: string | null; rows: ProgressRow[]; nova: boolean; variante?: VarianteTrilha }> {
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
  const nova = usaEtapasNovas(rows, diagRes.ok && Array.isArray(diag) && diag.length > 0);
  const trilhaId = proj[0].trilha ?? null;
  // Fora do pacote de melhorias não há variante: as etapas são exatamente as de sempre.
  if (!opcoes.melhorias || trilhaId !== "pp") return { found: true, trilhaId, rows, nova };
  const t = (await lerTaliaEFormato(supabaseUrl, serviceKey, userId, projectId)).get(projectId);
  const semTalia = semTaliaNoProjeto({
    melhorias: true, trilha: trilhaId, temConversaTalia: t?.temTalia === true,
    taliaFeita: rows.some((r: ProgressRow) => r.agent_id === "talia" && (r.completed || r.skipped)),
  });
  return { found: true, trilhaId, rows, nova, variante: { nova, semTalia, formato: t?.formato ?? null } };
}
