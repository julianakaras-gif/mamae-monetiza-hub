// Resumo de etapa NÃO concluída: quando a aluna vai para outro robô sem clicar em Concluir, o que já foi
// conversado vira contexto para os próximos, marcado como não concluído. Não marca a etapa como concluída
// e só é refeito quando há mensagem nova. Só roda com o pacote de melhorias ligado para a conta.
import { conversaParaResumo, pedidoDeResumo, resumoFinal } from "./melhorias-prompts.ts";
import { isFreeAgent } from "./trilha-rules.ts";
import { linhaDeFechamento } from "./aya-fechamento.ts";

type Deps = {
  url: string;
  key: string;
  userId: string;
  projectId: string;
  agenteAtual: string;
  gerar: (pedido: string) => Promise<string>;
  limpar: (conteudo: string) => string;
};

const nomeDe = (id: string) => id.charAt(0).toUpperCase() + id.slice(1);
const ID_RE = /^[a-z0-9_-]{1,32}$/;
const MAX_POR_CHAMADA = 3;

/** Quais etapas precisam de resumo parcial novo. Regra pura, para os testes. */
export function etapasParaResumir(input: {
  agenteAtual: string;
  conversas: { agent_id: string; temFalaDaAluna: boolean; ultimaMensagem: string | null }[];
  resumos: { agent_id: string; is_partial: boolean; covers_until: string | null }[];
}): string[] {
  const out: string[] = [];
  for (const c of input.conversas) {
    if (c.agent_id === input.agenteAtual || isFreeAgent(c.agent_id) || !c.temFalaDaAluna || !c.ultimaMensagem) continue;
    const r = input.resumos.find((x) => x.agent_id === c.agent_id);
    if (r && !r.is_partial) continue; // etapa concluída: o resumo dela é o da conclusão
    if (r && r.covers_until && Date.parse(r.covers_until) >= Date.parse(c.ultimaMensagem)) continue; // nada novo
    if (!out.includes(c.agent_id)) out.push(c.agent_id);
  }
  return out;
}

export async function garantirResumosParciais(d: Deps): Promise<void> {
  const headers = { apikey: d.key, Authorization: `Bearer ${d.key}` };
  const get = async (path: string) => {
    const r = await fetch(`${d.url}/rest/v1/${path}`, { headers });
    const j = await r.json();
    if (!r.ok || !Array.isArray(j)) throw new Error(`leitura ${r.status}`);
    return j as any[];
  };
  const [sessoes, resumos] = await Promise.all([
    get(`agent_sessions?user_id=eq.${d.userId}&project_id=eq.${d.projectId}&select=id,agent_id&order=started_at.desc&limit=200`),
    get(`agent_outputs?user_id=eq.${d.userId}&project_id=eq.${d.projectId}&select=id,agent_id,is_partial,covers_until`),
  ]);
  const concluido = new Set(resumos.filter((r) => !r.is_partial).map((r) => r.agent_id));
  // Por robô, a conversa mais recente que tem fala da aluna (a mesma que a tela abre).
  const porRobo = new Map<string, string[]>();
  for (const s of sessoes) {
    const a = String(s.agent_id ?? "");
    if (!ID_RE.test(a) || a === d.agenteAtual || isFreeAgent(a) || concluido.has(a)) continue;
    const l = porRobo.get(a) ?? [];
    if (l.length < 3) l.push(s.id);
    porRobo.set(a, l);
  }
  if (porRobo.size === 0) return;

  const conversas: { agent_id: string; session: string; temFalaDaAluna: boolean; ultimaMensagem: string | null }[] = [];
  await Promise.all([...porRobo].map(async ([agent_id, ids]) => {
    for (const id of ids) {
      const ms = await get(`messages?session_id=eq.${id}&select=role,created_at&order=created_at.asc&limit=1000`);
      if (ms.some((m) => m.role === "user")) {
        conversas.push({ agent_id, session: id, temFalaDaAluna: true, ultimaMensagem: ms[ms.length - 1].created_at });
        return;
      }
    }
  }));
  const fazer = etapasParaResumir({ agenteAtual: d.agenteAtual, conversas, resumos }).slice(0, MAX_POR_CHAMADA);
  await Promise.all(fazer.map(async (agent_id) => {
    try {
      const c = conversas.find((x) => x.agent_id === agent_id)!;
      const ms = await get(`messages?session_id=eq.${c.session}&select=role,content&order=created_at.asc&limit=1000`);
      const texto = await d.gerar(pedidoDeResumo(nomeDe(agent_id), conversaParaResumo(ms, nomeDe(agent_id), d.limpar), true));
      const fechamento = agent_id === "aya" ? linhaDeFechamento(ms) : "";
      const body = JSON.stringify({ summary: `${fechamento ? `${fechamento}\n\n` : ""}${resumoFinal(texto, true)}`, is_partial: true, covers_until: c.ultimaMensagem });
      const existente = resumos.find((r) => r.agent_id === agent_id);
      const w = existente
        ? await fetch(`${d.url}/rest/v1/agent_outputs?id=eq.${existente.id}&is_partial=is.true`, { method: "PATCH", headers: { ...headers, "Content-Type": "application/json" }, body })
        : await fetch(`${d.url}/rest/v1/agent_outputs`, { method: "POST", headers: { ...headers, "Content-Type": "application/json" }, body: JSON.stringify({ user_id: d.userId, agent_id, project_id: d.projectId, ...JSON.parse(body) }) });
      if (!w.ok) console.error("resumo parcial: não salvou:", agent_id, w.status);
    } catch (e) {
      console.error("resumo parcial: erro:", agent_id, e instanceof Error ? e.message : e);
    }
  }));
}
