// Leitura, pelo servidor, do que decide as etapas de Produto Próprio com o pacote de melhorias:
// se o projeto já conversou com a Talia e qual formato foi fechado (sinal salvo na conversa da Aya ou da Talia).
// Só é chamada para contas com o pacote ligado.
import { lerFormato, type Formato } from "./melhorias.ts";

export type TaliaEFormato = { temTalia: boolean; formato: Formato | null };

const ID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function lerTaliaEFormato(url: string, key: string, userId: string, projectId?: string): Promise<Map<string, TaliaEFormato>> {
  const headers = { apikey: key, Authorization: `Bearer ${key}` };
  const out = new Map<string, TaliaEFormato>();
  const filtro = projectId ? `&project_id=eq.${projectId}` : "&project_id=not.is.null";
  const sRes = await fetch(`${url}/rest/v1/agent_sessions?user_id=eq.${userId}&agent_id=in.(talia,aya)${filtro}&select=id,agent_id,project_id&order=started_at.desc&limit=1000`, { headers });
  const sessoes = await sRes.json();
  if (!sRes.ok || !Array.isArray(sessoes)) throw new Error("Não foi possível ler as conversas do projeto");
  const projetoDaSessao = new Map<string, string>();
  for (const s of sessoes) {
    const pid = String(s.project_id ?? "");
    if (!ID_RE.test(pid) || !ID_RE.test(String(s.id))) continue;
    const atual = out.get(pid) ?? { temTalia: false, formato: null };
    if (s.agent_id === "talia") atual.temTalia = true;
    out.set(pid, atual);
    projetoDaSessao.set(s.id, pid);
  }
  const ids = [...projetoDaSessao.keys()].slice(0, 150);
  if (ids.length === 0) return out;
  const mRes = await fetch(
    `${url}/rest/v1/messages?session_id=in.(${ids.join(",")})&role=eq.assistant&content=ilike.*${encodeURIComponent("[[FORMATO:")}*&select=session_id,content,created_at&order=created_at.desc&limit=300`,
    { headers },
  );
  const msgs = await mRes.json();
  if (!mRes.ok || !Array.isArray(msgs)) throw new Error("Não foi possível ler o formato do projeto");
  // A mensagem mais recente com o sinal vale (a lista vem da mais nova para a mais antiga).
  for (const m of msgs) {
    const pid = projetoDaSessao.get(m.session_id);
    const p = pid ? out.get(pid) : undefined;
    if (p && !p.formato) p.formato = lerFormato(m.content);
  }
  return out;
}
