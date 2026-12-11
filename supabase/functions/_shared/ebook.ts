// Regras puras (sem imports do Deno) da montagem do e-book em PDF a partir da conversa da Lira.

export const MIN_LIRA_REPLIES = 3;
export const DAILY_BUILD_LIMIT = 10;
export const EBOOK_MAX_TOKENS = 32000;
export const MAX_TRANSCRIPT_CHARS = 250_000;
// Muda quando o formato do e-book montado muda, para não reaproveitar montagens antigas.
export const EBOOK_FORMAT_VERSION = 3;

export type Msg = { role: string; content: string };

export type EbookBlock =
  | { type: "paragraph"; text: string }
  | { type: "subheading"; text: string }
  | { type: "list"; ordered: boolean; items: string[] }
  | { type: "checklist"; items: string[] }
  | { type: "table"; headers: string[]; rows: string[][] }
  | { type: "callout"; title: string; text: string };

export type EbookTheme = {
  background: string | null;
  block: string | null;
  accent: string | null;
  text: string | null;
  heading_font: string | null;
  body_font: string | null;
};

export type Ebook = {
  title: string;
  subtitle: string;
  author: string;
  theme: EbookTheme;
  chapters: { title: string; blocks: EbookBlock[] }[];
};

export function stripMarkers(text: string): string {
  return String(text ?? "").replace(/\[\[[^\]]*\]\]/g, "").trim();
}

// Respostas da Lira depois da primeira mensagem da aluna (a abertura não conta).
export function countLiraReplies(messages: Msg[]): number {
  const firstUser = messages.findIndex((m) => m.role === "user");
  if (firstUser < 0) return 0;
  return messages.slice(firstUser).filter((m) => m.role === "assistant" && stripMarkers(m.content)).length;
}

// Início do dia de hoje em Brasília (UTC-3), em ISO, para o limite diário.
export function dayStartBrasilia(now: Date = new Date()): string {
  const br = new Date(now.getTime() - 3 * 60 * 60 * 1000);
  return new Date(Date.UTC(br.getUTCFullYear(), br.getUTCMonth(), br.getUTCDate(), 3, 0, 0)).toISOString();
}

export function buildTranscript(messages: Msg[]): string {
  const text = messages
    .filter((m) => (m.role === "user" || m.role === "assistant") && stripMarkers(m.content))
    .map((m) => `<${m.role === "user" ? "aluna" : "lira"}>\n${stripMarkers(m.content)}\n</${m.role === "user" ? "aluna" : "lira"}>`)
    .join("\n\n");
  return text.length > MAX_TRANSCRIPT_CHARS ? text.slice(-MAX_TRANSCRIPT_CHARS) : text;
}

// Texto que identifica a conversa: se ele não muda, a montagem anterior é reaproveitada.
export function sourceFingerprint(input: { messages: Msg[]; aliceSummary: string; brand: string; author: string }): string {
  return JSON.stringify([
    EBOOK_FORMAT_VERSION,
    input.messages.map((m) => [m.role, m.content]),
    input.aliceSummary,
    input.brand,
    input.author,
  ]);
}

export const EBOOK_SYSTEM = `Você monta a versão final de um e-book a partir da conversa entre uma autora (a aluna) e a Lira, a assistente que escreveu o texto com ela. Você não é a Lira e não conversa com ninguém: você só organiza o texto final.

REGRAS
1. Use SOMENTE o texto que a Lira escreveu para o produto e que a aluna aprovou. Aprovado é o que a aluna aceitou ou deixou seguir sem pedir mudança.
2. Aplique todas as alterações que a aluna pediu. Quando uma parte foi reescrita, vale a última versão. Quando a aluna pediu para tirar, trocar ou corrigir algo e a Lira não reescreveu, aplique o pedido você mesma com o mínimo de mudança.
3. Tire tudo que é conversa: perguntas à aluna ("Posso seguir?", "Está bom assim?"), avisos ("Na próxima parte...", "Agora vou escrever..."), cumprimentos, explicações sobre o processo, orientações de como montar no Canva, de como vender ou de preço.
4. Não invente conteúdo novo. Não acrescente capítulos, exemplos, dados, promessas nem conclusões que não estejam na conversa. Não resuma nem encurte o texto aprovado: mantenha as palavras da Lira.
5. Se a estrutura (sumário) foi aprovada mas um capítulo ainda não foi escrito, deixe esse capítulo de fora.
6. Preserve a ordem dos capítulos aprovada pela aluna.

FORMATO
- title e subtitle: os que a aluna aprovou. Sem subtítulo aprovado, subtitle fica vazio.
- author: o nome da marca informado nos dados; se não houver, o nome do negócio que aparece no resumo de identidade de marca; se não houver, o nome da autora; se não houver nenhum, vazio.
- chapters: cada capítulo com title (sem o prefixo "Capítulo 1:", só o título) e blocks na ordem do texto.
- Tipos de bloco: paragraph (texto corrido), subheading (subtítulo dentro do capítulo), list (lista, ordered true quando for numerada), checklist (itens para a leitora marcar), table (headers e rows; células para a leitora preencher ficam como texto vazio), callout (caixa de destaque com title e text).
- Use callout sempre que a Lira destacou um trecho com um rótulo, como dica, aviso, cuidado, exercício, exemplo, ponto central, ajuste ou resumo: o rótulo vira o title e o restante vira o text. Não deixe esses trechos como parágrafo comum.
- Dentro dos textos, use **negrito** só onde a Lira usou. Nenhuma outra marcação: sem #, sem listas com hífen dentro de parágrafo, sem tabelas em texto.
- Páginas de introdução, apresentação e encerramento também são capítulos.

IDENTIDADE VISUAL (theme)
- Se os dados trouxerem o resumo da etapa de identidade de marca, copie dele os códigos hex: background (fundo, cor principal de áreas grandes), block (cor de apoio, de blocos e caixas), accent (cor de destaque) e text (cor do texto corrido); e os nomes das fontes: heading_font (títulos) e body_font (texto corrido), só o nome da família, sem peso.
- O que não estiver no resumo fica como texto vazio. Nunca invente cor ou fonte.`;

const str = { type: "string" };
const strArr = { type: "array", items: str };
const obj = (properties: Record<string, unknown>) => ({
  type: "object",
  additionalProperties: false,
  required: Object.keys(properties),
  properties,
});

export const EBOOK_SCHEMA = obj({
  title: str,
  subtitle: str,
  author: str,
  theme: obj({ background: str, block: str, accent: str, text: str, heading_font: str, body_font: str }),
  chapters: {
    type: "array",
    items: obj({
      title: str,
      blocks: {
        type: "array",
        items: {
          anyOf: [
            obj({ type: { type: "string", enum: ["paragraph"] }, text: str }),
            obj({ type: { type: "string", enum: ["subheading"] }, text: str }),
            obj({ type: { type: "string", enum: ["list"] }, ordered: { type: "boolean" }, items: strArr }),
            obj({ type: { type: "string", enum: ["checklist"] }, items: strArr }),
            obj({ type: { type: "string", enum: ["table"] }, headers: strArr, rows: { type: "array", items: strArr } }),
            obj({ type: { type: "string", enum: ["callout"] }, title: str, text: str }),
          ],
        },
      },
    }),
  },
});

export function buildEbookUserPrompt(input: {
  projectName: string;
  brand: string;
  author: string;
  aliceSummary: string;
  transcript: string;
}): string {
  return [
    "DADOS",
    `Projeto: ${input.projectName || "(sem nome)"}`,
    `Nome da marca: ${input.brand || "(não informado)"}`,
    `Nome da autora: ${input.author || "(não informado)"}`,
    "",
    "RESUMO DA ETAPA DE IDENTIDADE DE MARCA",
    input.aliceSummary.trim() || "(etapa não concluída: deixe todos os campos de theme vazios)",
    "",
    "CONVERSA COM A LIRA",
    input.transcript,
    "",
    "Monte o e-book final seguindo as regras.",
  ].join("\n");
}

const clean = (v: unknown, max: number) => String(v ?? "").replace(/\s+/g, " ").trim().slice(0, max);
const cleanText = (v: unknown, max: number) => String(v ?? "").replace(/\[\[[^\]]*\]\]/g, "").trim().slice(0, max);

export function normalizeHex(v: unknown): string | null {
  const s = String(v ?? "").trim();
  const m = s.match(/^#?([0-9a-f]{3}|[0-9a-f]{6})$/i);
  if (!m) return null;
  const h = m[1].length === 3 ? m[1].split("").map((c) => c + c).join("") : m[1];
  return `#${h.toUpperCase()}`;
}

export function normalizeFontName(v: unknown): string | null {
  const s = clean(v, 40);
  return /^[A-Za-z0-9][A-Za-z0-9 ]*$/.test(s) ? s : null;
}

// Confere e limpa o que a IA devolveu. Sem nenhum capítulo com conteúdo, devolve null.
export function normalizeEbook(raw: any): Ebook | null {
  if (!raw || typeof raw !== "object") return null;
  const items = (v: unknown) => (Array.isArray(v) ? v.map((i) => cleanText(i, 2000)).filter(Boolean) : []);
  const chapters = (Array.isArray(raw.chapters) ? raw.chapters : [])
    .map((c: any) => {
      const blocks: EbookBlock[] = [];
      for (const b of Array.isArray(c?.blocks) ? c.blocks : []) {
        if (b?.type === "paragraph" || b?.type === "subheading") {
          const text = cleanText(b.text, b.type === "paragraph" ? 8000 : 300);
          if (text) blocks.push({ type: b.type, text });
        } else if (b?.type === "list") {
          const it = items(b.items);
          if (it.length) blocks.push({ type: "list", ordered: b.ordered === true, items: it });
        } else if (b?.type === "checklist") {
          const it = items(b.items);
          if (it.length) blocks.push({ type: "checklist", items: it });
        } else if (b?.type === "table") {
          const headers = (Array.isArray(b.headers) ? b.headers : []).map((h: unknown) => cleanText(h, 200)).slice(0, 6);
          const cols = headers.length;
          const rows = (Array.isArray(b.rows) ? b.rows : [])
            .filter((r: unknown) => Array.isArray(r))
            .map((r: unknown[]) => Array.from({ length: cols }, (_, i) => cleanText(r[i], 500)));
          if (cols > 0) blocks.push({ type: "table", headers, rows });
        } else if (b?.type === "callout") {
          const title = cleanText(b.title, 200);
          const text = cleanText(b.text, 4000);
          if (title || text) blocks.push({ type: "callout", title, text });
        }
      }
      const title = clean(c?.title, 200).replace(/^cap[ií]tulo\s+\d+\s*[:.\-]\s*/i, "");
      return { title, blocks };
    })
    .filter((c: { title: string; blocks: EbookBlock[] }) => c.title && c.blocks.length > 0);
  const title = clean(raw.title, 200);
  if (!title || chapters.length === 0) return null;
  const t = raw.theme ?? {};
  return {
    title,
    subtitle: clean(raw.subtitle, 300),
    author: clean(raw.author, 120),
    theme: {
      background: normalizeHex(t.background),
      block: normalizeHex(t.block),
      accent: normalizeHex(t.accent),
      text: normalizeHex(t.text),
      heading_font: normalizeFontName(t.heading_font),
      body_font: normalizeFontName(t.body_font),
    },
    chapters,
  };
}
