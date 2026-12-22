// Aya fecha formato e preço (pacote de melhorias, projeto sem a Talia). Regras puras, sem imports do Deno:
// o que a conversa já encontrou (preços e links), o preço que a ALUNA escolheu e a linha que vai no resumo.
import { lerFormato, type Formato } from "./melhorias.ts";

type Msg = { role?: unknown; content?: unknown };
const texto = (m: Msg) => (typeof m.content === "string" ? m.content : "");

// ---------- Valores em reais ----------

const num = (inteiro: string, centavos?: string) => Number(`${inteiro.replace(/\./g, "")}.${(centavos ?? "0").padEnd(2, "0")}`);
export const formatarReais = (n: number) => `R$ ${n.toFixed(2).replace(".", ",").replace(/\B(?=(\d{3})+(?!\d))/g, ".")}`;

/** Todos os valores escritos como "R$ ..." num texto, fora parcelas ("12x de R$ 9,90"). */
export function valoresEmReais(s: string): number[] {
  const out: number[] = [];
  for (const m of String(s ?? "").matchAll(/R\$\s*(\d{1,3}(?:\.\d{3})+|\d+)(?:,(\d{1,2}))?/g)) {
    if (/\d\s*x\s*(?:de\s*)?$/i.test(s.slice(Math.max(0, m.index! - 12), m.index!))) continue;
    const v = num(m[1], m[2]);
    if (Number.isFinite(v) && v > 0) out.push(v);
  }
  return out;
}

/** Valor que a aluna escreveu numa mensagem: "R$ 29", "29,90 reais" ou, em mensagem curta, só o número. */
export function valorDaAluna(s: string): number | null {
  const t = String(s ?? "");
  // conta de meta ou história antiga não é escolha de preço
  if (/\b(juntar|meta|faturar|ganhar|por m[eê]s|ao m[eê]s|gastei|paguei|investi|comprei|custou)\b/i.test(t)) return null;
  let vs = valoresEmReais(t);
  if (!vs.length) vs = [...t.matchAll(/(\d{1,3}(?:\.\d{3})+|\d+)(?:,(\d{1,2}))?\s*(?:reais|real|conto|contos)\b/gi)].map((m) => num(m[1], m[2]));
  if (!vs.length && t.length <= 80) vs = [...t.matchAll(/(?<![\d.,])(\d{1,5})(?:,(\d{1,2}))?(?![\d.,%x])/g)].map((m) => num(m[1], m[2]));
  const unicos = [...new Set(vs.filter((v) => v > 0))];
  return unicos.length === 1 ? unicos[0] : null;
}

// ---------- Sinais da Aya ----------

const PRECO_RE = /\[\[\s*PRECO\s*:\s*(?:R\$\s*)?(\d{1,3}(?:\.\d{3})+|\d+)(?:,(\d{1,2}))?\s*\]\]/gi;
export function lerPrecoSinal(content: unknown): number | null {
  if (typeof content !== "string") return null;
  let ultimo: number | null = null;
  for (const m of content.matchAll(PRECO_RE)) ultimo = num(m[1], m[2]);
  return ultimo;
}

const PERGUNTA_PRECO = /prefere outro/i;

/**
 * O preço fechado é o que a ALUNA escolheu. Vale o sinal da Aya, a não ser que, depois da pergunta
 * "Quer ficar com esse valor ou prefere outro?", a aluna tenha escrito outro valor: aí vale o dela.
 */
export function precoFechado(messages: Msg[]): { valor: number; origem: "aluna" | "sinal" } | null {
  let iSinal = -1;
  let sinal: number | null = null;
  messages.forEach((m, i) => {
    const v = m.role === "assistant" ? lerPrecoSinal(m.content) : null;
    if (v != null) { sinal = v; iSinal = i; }
  });
  const fim = iSinal >= 0 ? iSinal : messages.length;
  let iPergunta = -1;
  for (let i = 0; i < fim; i++) if (messages[i].role === "assistant" && PERGUNTA_PRECO.test(texto(messages[i]))) iPergunta = i;
  let daAluna: number | null = null;
  if (iPergunta >= 0) {
    for (let i = iPergunta + 1; i < fim; i++) {
      if (messages[i].role !== "user") continue;
      const v = valorDaAluna(texto(messages[i]));
      if (v != null) daAluna = v;
    }
  }
  if (daAluna != null && daAluna !== sinal) return { valor: daAluna, origem: "aluna" };
  return sinal != null ? { valor: sinal, origem: "sinal" } : null;
}

export function formatoFechado(messages: Msg[]): Formato | null {
  let f: Formato | null = null;
  for (const m of messages) if (m.role === "assistant") f = lerFormato(m.content) ?? f;
  return f;
}

/** O sinal de entrega da Aya só vale com formato e preço fechados na conversa. */
export function ayaPodeConcluir(messages: Msg[]): boolean {
  return formatoFechado(messages) != null && messages.some((m) => m.role === "assistant" && lerPrecoSinal(m.content) != null);
}

const FORMATO_TEXTO: Record<Formato, string> = {
  lira: "e-book, planner, template ou planilha (quem constrói é a Lira)",
  noa: "curso (quem constrói é a Noa)",
  eron: "mentoria ou consultoria (quem constrói é o Eron)",
};

/** Linha que abre o resumo da Aya: formato e preço escolhidos PELA ALUNA, lidos da conversa pelo sistema. */
export function linhaDeFechamento(messages: Msg[]): string {
  const formato = formatoFechado(messages);
  const preco = precoFechado(messages);
  if (!formato && !preco) return "";
  return [
    "FECHADO PELA ALUNA NESTA ETAPA (registrado pelo sistema; vale sobre qualquer outro número do resumo):",
    formato ? `- Formato: ${FORMATO_TEXTO[formato]}` : "- Formato: ainda não confirmado",
    preco ? `- Preço escolhido pela aluna: ${formatarReais(preco.valor)}` : "- Preço: ainda não fechado",
  ].join("\n");
}

// ---------- O que a pesquisa já encontrou nesta conversa ----------

/** Todos os preços que apareceram nas respostas da Aya, do menor para o maior. */
export function precosDaConversa(messages: Msg[]): number[] {
  const s = new Set<number>();
  for (const m of messages) if (m.role === "assistant") for (const v of valoresEmReais(texto(m))) s.add(v);
  return [...s].sort((a, b) => a - b);
}

export type FonteDaConversa = { titulo: string; url: string };
/** Links que a pesquisa já trouxe nesta conversa (respostas da Aya), sem repetir. */
export function fontesDaConversa(messages: Msg[], max = 40): FonteDaConversa[] {
  const out = new Map<string, FonteDaConversa>();
  for (const m of messages) {
    if (m.role !== "assistant") continue;
    for (const l of texto(m).matchAll(/\[([^\]\n]+)\]\((https?:\/\/[^\s)]+)\)/g)) if (!out.has(l[2])) out.set(l[2], { titulo: l[1].trim(), url: l[2] });
  }
  return [...out.values()].slice(0, max);
}

/** Nota para a Aya com o que já foi encontrado: o relatório final repete os links e usa TODOS os preços. */
export function notaDaAya(history: Msg[]): string {
  const precos = precosDaConversa(history);
  const fontes = fontesDaConversa(history);
  if (!precos.length && !fontes.length) return "";
  const partes = ["[NOTA DO SISTEMA, não mostre nem comente] O que a sua pesquisa já trouxe nesta conversa:"];
  if (precos.length) {
    partes.push(
      `Valores em reais que já apareceram nas suas respostas: ${precos.map(formatarReais).join("; ")}. Menor: ${formatarReais(precos[0])}. Maior: ${formatarReais(precos[precos.length - 1])}. ` +
        "No relatório, o menor e o maior preço saem desta lista INTEIRA, somada ao que você achar agora (descarte só o que não for preço de produto encontrado na pesquisa, como frete, meta ou um valor sugerido por você).",
    );
  }
  if (fontes.length) {
    partes.push(
      "Links que já vieram da pesquisa. No relatório final, o link fica ao lado de cada concorrente e de cada preço, inclusive os das rodadas anteriores: copie daqui, exatamente como está.\n" +
        fontes.map((f) => `- [${f.titulo}](${f.url})`).join("\n"),
    );
  }
  return partes.join("\n\n");
}
