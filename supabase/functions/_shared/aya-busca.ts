// Busca na web da Aya (ferramenta da própria API da Anthropic). Regras puras, sem imports do Deno:
// o que é pedido à API, como as fontes são lidas da resposta e como um link sem fonte é tratado.

export const BUSCA_MAX_POR_RESPOSTA = 3;

/** Ferramenta de busca direta, limitada por resposta e localizada no Brasil. */
export function ferramentaDeBusca(maxUses = BUSCA_MAX_POR_RESPOSTA) {
  return {
    type: "web_search_20250305",
    name: "web_search",
    max_uses: Math.max(1, Math.min(BUSCA_MAX_POR_RESPOSTA, maxUses)),
    user_location: { type: "approximate", country: "BR", timezone: "America/Sao_Paulo" },
  };
}

// O gerador de texto avisa a tela que a busca começou com este prefixo; nunca entra no texto salvo.
export const STATUS_PREFIXO = "\u0000status:";
export const STATUS_PESQUISANDO = "Pesquisando...";

export type Fonte = { url: string; title: string };

/** Endereço comparável: sem "#...", sem parâmetros de campanha e sem barra no fim. */
export function chaveDoLink(url: string): string {
  try {
    const u = new URL(url.trim());
    for (const k of [...u.searchParams.keys()]) if (/^(utm_|fbclid|gclid)/i.test(k)) u.searchParams.delete(k);
    const q = u.searchParams.toString();
    return `${u.hostname.replace(/^www\./, "").toLowerCase()}${u.pathname.replace(/\/+$/, "")}${q ? `?${q}` : ""}`;
  } catch {
    return url.trim().toLowerCase();
  }
}

const URL_RE = /https?:\/\/[^\s<>()\[\]"']+/g;
const limparFim = (u: string) => u.replace(/[.,;:!?*]+$/, "");
export function linksDoTexto(texto: string): string[] {
  return [...new Set((texto.match(URL_RE) ?? []).map(limparFim))];
}

/** Lê os blocos da resposta da API: quantas buscas, os resultados que voltaram, o que foi citado e os erros. */
export class ColetorDeBusca {
  buscas = 0;
  erros: string[] = [];
  private resultados = new Map<string, Fonte>();
  private citadas = new Map<string, Fonte>();

  ler(content: unknown): void {
    if (!Array.isArray(content)) return;
    for (const b of content as any[]) {
      if (b?.type === "server_tool_use" && b.name === "web_search") this.buscas++;
      else if (b?.type === "web_search_tool_result") {
        const c = b.content;
        if (Array.isArray(c)) {
          for (const r of c) if (r?.type === "web_search_result" && typeof r.url === "string") this.guardar(this.resultados, r.url, r.title);
        } else if (c?.type === "web_search_tool_result_error") {
          this.erros.push(String(c.error_code ?? "erro"));
        }
      } else if (b?.type === "text" && Array.isArray(b.citations)) {
        for (const c of b.citations) if (typeof c?.url === "string") this.guardar(this.citadas, c.url, c.title);
      }
    }
  }

  private guardar(m: Map<string, Fonte>, url: string, title: unknown) {
    const k = chaveDoLink(url);
    if (!m.has(k)) m.set(k, { url, title: typeof title === "string" && title.trim() ? title.trim().slice(0, 140) : url });
  }

  /** Todas as buscas da resposta voltaram com erro (ou nenhuma trouxe resultado). */
  get falhou(): boolean {
    return this.buscas > 0 && this.resultados.size === 0;
  }

  conhece(url: string): boolean {
    return this.resultados.has(chaveDoLink(url));
  }

  /** Fontes desta resposta: o que a IA citou e os resultados cujo endereço aparece no texto. */
  fontes(texto: string, max = 15): Fonte[] {
    const out = new Map<string, Fonte>();
    for (const u of linksDoTexto(texto)) {
      const r = this.resultados.get(chaveDoLink(u));
      if (r) out.set(chaveDoLink(u), r);
    }
    for (const [k, f] of this.citadas) if (!out.has(k)) out.set(k, this.resultados.get(k) ?? f);
    return [...out.values()].slice(0, max);
  }
}

export function listaDeFontes(fontes: Fonte[]): string {
  if (!fontes.length) return "";
  const limpo = (t: string) => t.replace(/[\[\]\n]/g, " ").replace(/\s+/g, " ").trim();
  return `\n\n**Fontes**\n${fontes.map((f) => `- [${limpo(f.title)}](${f.url})`).join("\n")}`;
}

export const SEM_FONTE = "(link não confirmado pela pesquisa)";

/**
 * Um link só fica na resposta se veio da busca desta resposta ou já estava na conversa (fontes de respostas
 * anteriores, ou algo que a própria aluna escreveu). O que não tiver fonte perde o endereço e ganha o aviso.
 */
export function conferirLinks(texto: string, conhecido: (url: string) => boolean): { texto: string; removidos: number } {
  let removidos = 0;
  // [nome](endereço)
  let out = texto.replace(/\[([^\]\n]+)\]\((https?:\/\/[^\s)]+)\)/g, (m, nome: string, url: string) => {
    if (conhecido(url)) return m;
    removidos++;
    return `${nome} ${SEM_FONTE}`;
  });
  // endereço solto
  out = out.replace(/(^|[\s(])(https?:\/\/[^\s<>()\[\]"']+)/g, (m, antes: string, bruto: string) => {
    const url = limparFim(bruto);
    if (conhecido(url)) return m;
    removidos++;
    return `${antes}${SEM_FONTE}${bruto.slice(url.length)}`;
  });
  return { texto: out, removidos };
}

/** Endereços que já estão na conversa (respostas anteriores com fontes e mensagens da aluna). */
export function linksDaConversa(mensagens: { content: string }[]): Set<string> {
  const s = new Set<string>();
  for (const m of mensagens) for (const u of linksDoTexto(m.content)) s.add(chaveDoLink(u));
  return s;
}

// ---------- Resposta cortada pelo limite de tamanho ----------

/** Limite de saída das respostas da Aya: os links ao lado de cada concorrente e de cada preço aumentam o texto. */
export const AYA_MAX_TOKENS = 8000;

/**
 * Resposta que parou no limite: o que volta para a API para ela continuar exatamente de onde parou.
 * Só dá para continuar quando o último bloco é texto; o fim do texto vai sem espaço sobrando (exigência da API).
 */
export function paraContinuar(content: unknown): unknown[] | null {
  if (!Array.isArray(content) || content.length === 0) return null;
  const ultimo = content[content.length - 1] as any;
  if (ultimo?.type !== "text" || typeof ultimo.text !== "string" || !ultimo.text.trim()) return null;
  return [...content.slice(0, -1), { ...ultimo, text: ultimo.text.replace(/\s+$/, "") }];
}

export const AYA_PAROU = "Parei aqui para a mensagem não ficar longa demais. **Quer que eu continue?**";

const FIM_DE_FRASE = /[.!?…:](?:\*\*|["”)\]])*$/;

/**
 * Texto que ainda terminou no limite depois da continuação: sai o pedaço final incompleto (link aberto,
 * frase pela metade, linha de lista ou de tabela cortada), para nunca aparecer link quebrado nem palavra cortada.
 */
export function semCorteNoFim(texto: string): string {
  let t = texto.replace(/\s+$/, "");
  // link ou sinal aberto no fim: "[nome", "[nome](https://ende" ou "[[SINAL"
  t = t.replace(/\[[^\]\n]*$/, "").replace(/\[[^\]\n]*\]\([^)\n]*$/, "").replace(/https?:\/\/\S*$/, "").replace(/\s+$/, "");
  const quebra = t.lastIndexOf("\n");
  const antes = t.slice(0, quebra + 1);
  let linha = t.slice(quebra + 1);
  if (!FIM_DE_FRASE.test(linha)) {
    // volta até o fim da última frase completa da linha; sem nenhuma, a linha inteira sai
    let fim = -1;
    for (const m of linha.matchAll(/[.!?…](?:\*\*|["”)\]])*(?=\s)/g)) fim = m.index! + m[0].length;
    linha = fim > 0 ? linha.slice(0, fim) : "";
  }
  return (antes + linha).replace(/\s+$/, "");
}
