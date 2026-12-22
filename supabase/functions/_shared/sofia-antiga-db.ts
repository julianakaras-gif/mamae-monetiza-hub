// Leitura, pelo servidor, dos projetos em que a aluna já respondeu à Sofia antiga.
// Só é chamada para projetos sem trilha e sem diagnóstico novo: esses continuam com a Sofia antiga.
// deno-lint-ignore-file no-explicit-any
export async function projetosComSofiaAntiga(admin: any, userId: string, projectIds: string[]): Promise<Set<string>> {
  const out = new Set<string>();
  if (projectIds.length === 0) return out;
  const s = await admin.from("agent_sessions").select("id,project_id").eq("user_id", userId).eq("agent_id", "sofia").in("project_id", projectIds).order("started_at", { ascending: false }).limit(60);
  if (s.error) throw s.error;
  await Promise.all((s.data ?? []).map(async (sessao: { id: string; project_id: string }) => {
    const m = await admin.from("messages").select("id", { count: "exact", head: true }).eq("session_id", sessao.id).eq("role", "user");
    if (m.error) throw m.error;
    if ((m.count ?? 0) > 0) out.add(sessao.project_id);
  }));
  return out;
}
