// Prompt-ponte: briefing curto que a aluna copia e cola no Muse dela. A especialista decide com a aluna
// o que o material é (título, lista de capítulos ou páginas); quem ESCREVE o conteúdo é o Muse.
// Regras puras (sem imports do Deno): as funções do servidor, a tela e os testes usam o mesmo código.

export type PonteModo = "off" | "teste" | "todas";
export type TipoEntrega = "ebook" | "planner" | "template" | "planilha";

// Especialistas que podem entregar prompt-ponte. Nesta etapa só a Lira está ligada.
export const PONTE_ESPECIALISTAS: Record<string, { ativa: boolean }> = {
  lira: { ativa: true },
  noa: { ativa: false },
  eron: { ativa: false },
};

export const TIPO_LABEL: Record<TipoEntrega, string> = {
  ebook: "E-book",
  planner: "Planner",
  template: "Template",
  planilha: "Planilha",
};

// Chave do servidor PROMPT_PONTE: "off", "teste" (padrão: administradora ou conta da lista de teste) ou "todas".
// Valor que não é reconhecido desliga, para nunca liberar por engano.
export function ponteModo(setting: string | null | undefined): PonteModo {
  const s = (setting ?? "").trim().toLowerCase();
  if (!s) return "teste";
  return s === "teste" || s === "todas" ? s : "off";
}

// contaDeTeste: resultado de contaDeTestePonte (_shared/ponte-teste.ts), conferido no servidor pela conta logada.
export function ponteAtiva(setting: string | null | undefined, isAdmin: boolean, agentId: string, contaDeTeste = false): boolean {
  const modo = ponteModo(setting);
  const liberada = modo === "todas" || (modo === "teste" && (isAdmin === true || contaDeTeste === true));
  return liberada && Object.prototype.hasOwnProperty.call(PONTE_ESPECIALISTAS, agentId) && PONTE_ESPECIALISTAS[agentId].ativa;
}

export function ponteAgentes(setting: string | null | undefined, isAdmin: boolean, contaDeTeste = false): string[] {
  return Object.keys(PONTE_ESPECIALISTAS).filter((id) => ponteAtiva(setting, isAdmin, id, contaDeTeste));
}

// ---------- Delimitadores na resposta da especialista ----------

export const PONTE_ABRE = "[PROMPT-PONTE]";
export const PONTE_FECHA = "[/PROMPT-PONTE]";
const ABRE_RE = /\[\s*PROMPT-PONTE\s*\]/i;
const FECHA_RE = /\[\s*\/\s*PROMPT-PONTE\s*\]/i;

export const PONTE_MAX_CHARS = 60000;
// Meta de tamanho do briefing, somando as partes fixas.
export const PONTE_META_PALAVRAS = 900;

// Posição de um começo de delimitador ainda incompleto no fim do texto (ex.: "[PROMPT-PO"), ou -1.
function inicioParcial(text: string): number {
  const i = text.lastIndexOf("[");
  if (i < 0) return -1;
  const tail = text.slice(i);
  if (tail.includes("]") || tail.length > 40) return -1;
  const norm = tail.replace(/\s+/g, "").toUpperCase();
  return PONTE_ABRE.startsWith(norm) || PONTE_FECHA.startsWith(norm) ? i : -1;
}

const pedacoDeDelimitador = (tail: string) => tail.replace(/\s+/g, "").length >= 4;

// Texto que pode ir para a tela: sem os blocos, sem o bloco aberto e, enquanto a resposta chega,
// sem um possível começo de delimitador.
function semBlocos(raw: string, segurarParcial: boolean): string {
  let out = "";
  let rest = raw;
  for (;;) {
    const a = ABRE_RE.exec(rest);
    if (!a) break;
    out += rest.slice(0, a.index);
    const depois = rest.slice(a.index + a[0].length);
    const f = FECHA_RE.exec(depois);
    if (!f) return out;
    rest = depois.slice(f.index + f[0].length);
  }
  rest = rest.replace(new RegExp(FECHA_RE.source, "gi"), "");
  // Enquanto a resposta chega, qualquer começo possível de delimitador fica retido (até um "[" sozinho).
  // No fim, um pedaço de delimitador é descartado; "[" ou "[P" soltos são texto.
  const p = inicioParcial(rest);
  if (p >= 0 && (segurarParcial || pedacoDeDelimitador(rest.slice(p)))) rest = rest.slice(0, p);
  return out + rest;
}

function arrumar(text: string): string {
  let t = text.replace(/```[a-z]*\s*```/gi, "");
  if ((t.match(/```/g) ?? []).length % 2 === 1) t = t.slice(0, t.lastIndexOf("```")) + t.slice(t.lastIndexOf("```") + 3);
  return t.replace(/[ \t]+\n/g, "\n").replace(/\n{3,}/g, "\n\n").trim();
}

export type PonteExtraida = { estado: "ausente" | "completo" | "cortado"; visivel: string; corpo: string | null };

/**
 * Lê a resposta inteira. "completo": bloco aberto e fechado. "cortado": abriu e não fechou.
 * "ausente": sem bloco. `visivel` nunca traz delimitador nem texto do bloco.
 */
export function extrairPonte(raw: string): PonteExtraida {
  const visivel = arrumar(semBlocos(raw, false));
  const a = ABRE_RE.exec(raw);
  if (!a) {
    // resposta que termina no meio do delimitador de abertura também é bloco cortado
    const p = inicioParcial(raw);
    return { estado: p >= 0 && pedacoDeDelimitador(raw.slice(p)) ? "cortado" : "ausente", visivel, corpo: null };
  }
  const depois = raw.slice(a.index + a[0].length);
  const f = FECHA_RE.exec(depois);
  if (!f) return { estado: "cortado", visivel, corpo: null };
  const corpo = depois.slice(0, f.index).replace(/^\s*```[a-z]*\s*\n/i, "").replace(/\n```\s*$/, "").trim();
  if (!corpo) return { estado: "cortado", visivel, corpo: null };
  return { estado: "completo", visivel, corpo: corpo.slice(0, PONTE_MAX_CHARS) };
}

/** Filtro da transmissão: nada do bloco nem dos delimitadores chega à tela, mesmo partido entre trechos. */
export class PonteStreamFilter {
  private raw = "";
  private sent = 0;

  private delta(visible: string): string {
    if (visible.length <= this.sent) return "";
    const out = visible.slice(this.sent);
    this.sent = visible.length;
    return out;
  }
  push(chunk: string): string {
    this.raw += chunk;
    return this.delta(semBlocos(this.raw, true));
  }
  flush(): string {
    return this.delta(semBlocos(this.raw, false));
  }
}

// ---------- Briefing: a especialista preenche os campos, o sistema monta o texto ----------

export function semTravessao(text: string): string {
  return text.replace(/\s+—\s+/g, ", ").replace(/—/g, "-").replace(/–/g, "-");
}

export type Briefing = {
  tipo: TipoEntrega;
  /** Primeiro nome da aluna e quem ela é, em poucas palavras: abrem o texto em primeira pessoa. */
  nome: string;
  quemSou: string;
  caso: string;
  titulo: string;
  subtitulo: string;
  paraQuem: string;
  ajuda: string;
  formato: string;
  total: string;
  cores: string;
  fontes: string;
  estilo: string;
  rodape: string;
  /** Capítulos, páginas, modelos ou abas, na ordem: número, título e uma linha curta. Nunca o texto pronto. */
  itens: string[];
  /** Itens que são o coração do produto e já foram definidos na conversa, uma linha cada. */
  definidosTitulo: string;
  definidos: string[];
  preferencias: string;
};

type Campo = Exclude<keyof Briefing, "itens" | "definidos" | "definidosTitulo"> | "lista" | "definidos";
const CAMPOS: [Campo, RegExp][] = [
  ["tipo", /^TIPO( DE MATERIAL)?$/],
  ["nome", /^(NOME|PRIMEIRO NOME|NOME DA (ALUNA|AUTORA))$/],
  ["quemSou", /^(QUEM SOU|QUEM E|AUTORA|QUEM E A AUTORA)$/],
  ["caso", /^CASO( REAL)?$/],
  ["subtitulo", /^SUBTITULO$/],
  ["titulo", /^TITULO$/],
  ["paraQuem", /^PARA QUEM( E)?$/],
  ["ajuda", /^(AJUDA A|AJUDA|O QUE AJUDA|RESULTADO)$/],
  ["formato", /^(FORMATO|TAMANHO DA PAGINA|TAMANHO E USO)$/],
  ["total", /^(TOTAL|TOTAL DE PAGINAS|NUMERO DE PAGINAS|TAMANHO( APROXIMADO)?)$/],
  ["cores", /^CORES$/],
  ["fontes", /^FONTES?$/],
  ["estilo", /^ESTILO( VISUAL)?$/],
  ["rodape", /^RODAPE$/],
  ["lista", /^(LISTA|ESTRUTURA|CAPITULOS|PAGINAS|MODELOS|ABAS)( NA ORDEM)?$/],
  ["definidos", /^(ITENS )?JA DEFINID[OA]S?$/],
  ["preferencias", /^PREFERENCIAS( E RESTRICOES)?$/],
];
const LIMITE: Record<Campo, number> = {
  tipo: 60, nome: 40, quemSou: 220, caso: 400, titulo: 160, subtitulo: 200, paraQuem: 300, ajuda: 400,
  formato: 220, total: 40, cores: 500, fontes: 220, estilo: 220, rodape: 160, lista: 20000, definidos: 8000, preferencias: 400,
};
const VARIAS_LINHAS: Campo[] = ["lista", "definidos", "cores", "fontes"];
export const PONTE_MAX_ITENS = 60;
export const PONTE_MAX_TITULO = 110;
/** Linha curta de cada item: cerca de 25 palavras. O que passar é cortado. */
export const PONTE_MAX_PALAVRAS_LINHA = 28;

const semAcento = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "");
const limpo = (s: string) => semTravessao(s.replace(/\*\*|__|`/g, "")).replace(/[ \t]+/g, " ").trim();
const vazio = (s: string) => !s || /^(vazio|n[aã]o (foi |foram )?(definid|decidid|informad|contou|h[aá])|nenhum|sem (prefer|restri)|n\/a|-+$)/i.test(s);
const semPontoFinal = (s: string) => s.replace(/[\s.,;:]+$/, "");
const maiuscula = (s: string) => (s ? s[0].toUpperCase() + s.slice(1) : s);
const minuscula = (s: string) => (/^[A-ZÀ-Ú][a-zà-ú]/.test(s) ? s[0].toLowerCase() + s.slice(1) : s);

function campoDaLinha(line: string): { campo: Campo; resto: string } | null {
  const m = /^[\s>*#_-]*([A-Za-zÀ-ú ]{3,32}?)[\s*_]*:[\s*_]*(.*)$/.exec(line);
  if (!m) return null;
  const nome = semAcento(m[1]).toUpperCase().replace(/\s+/g, " ").trim();
  const achado = CAMPOS.find(([, re]) => re.test(nome));
  return achado ? { campo: achado[0], resto: m[2] } : null;
}

// Corta em N palavras, sem deixar pontuação nem palavra de ligação sobrando no fim.
function cortarPalavras(s: string, max: number): string {
  const palavras = s.split(/\s+/).filter(Boolean);
  if (palavras.length <= max) return semPontoFinal(s.trim());
  const ficam = palavras.slice(0, max);
  while (ficam.length > 1 && /^(e|ou|de|do|da|dos|das|com|para|por|em|no|na|que|a|o|um|uma)[,;:]?$/i.test(ficam[ficam.length - 1])) ficam.pop();
  return semPontoFinal(ficam.join(" "));
}

// De cada linha da lista ficam o título e UMA linha curta dizendo o que entra ali. Texto pronto não passa.
function tituloELinha(s: string): string {
  const t = limpo(s);
  const dois = t.indexOf(": ");
  if (dois > 0 && dois <= PONTE_MAX_TITULO) {
    const linha = cortarPalavras(t.slice(dois + 2), PONTE_MAX_PALAVRAS_LINHA);
    return linha ? `${t.slice(0, dois)}: ${linha}` : t.slice(0, dois);
  }
  return cortarPalavras(t, PONTE_MAX_PALAVRAS_LINHA + 4);
}

function tipoDoTexto(s: string): TipoEntrega | null {
  const n = semAcento(s).toLowerCase();
  if (/planilha/.test(n)) return "planilha";
  if (/planner/.test(n)) return "planner";
  if (/template|modelo/.test(n)) return "template";
  if (/e-?book|guia/.test(n)) return "ebook";
  return null;
}

const ITEM_RE = /^\s*(?:(\d{1,3}(?:\s*(?:a|e|at[eé]|-)\s*\d{1,3})?)\s*[.)\-:]|[-•*])\s*(.+)$/i;

/**
 * Lê os campos do bloco. Devolve null quando não é um briefing válido (sem título ou com menos de
 * dois itens na lista). Da lista entram o título e uma linha curta de cada item: o que passar é cortado.
 */
export function lerBriefing(corpo: string): Briefing | null {
  const bruto: Partial<Record<Campo, string[]>> = {};
  let atual: Campo | null = null;
  for (const line of String(corpo ?? "").split("\n")) {
    const c = campoDaLinha(line);
    if (c) {
      atual = c.campo;
      (bruto[atual] ??= []).push(c.resto);
    } else if (atual) bruto[atual]!.push(line);
  }
  const linhas = (c: Campo) => (bruto[c] ?? []).map((l) => limpo(l.replace(/^\s*[-•*]\s*/, ""))).filter(Boolean);
  const texto = (c: Campo) => {
    const v = linhas(c).join(VARIAS_LINHAS.includes(c) ? ", " : " ").slice(0, LIMITE[c]).trim();
    return vazio(v) ? "" : v;
  };
  const itens: string[] = [];
  for (const line of bruto.lista ?? []) {
    if (itens.length >= PONTE_MAX_ITENS) break;
    const m = ITEM_RE.exec(line);
    const solto = m ? null : /^\s*((?:cap[ií]tulo|p[aá]ginas?|modelo|aba)\s+\d.*)$/i.exec(line);
    const t = m ? tituloELinha(m[2]) : solto ? tituloELinha(solto[1]) : "";
    if (!t) continue;
    const rotulo = m?.[1] ? m[1].replace(/\s*(?:-|at[eé])\s*/i, " a ").replace(/\s+/g, " ") : String(itens.length + 1);
    itens.push(solto ? t : `${rotulo}. ${t}`);
  }
  // Já definidos: a primeira linha é o nome do grupo; cada item, uma linha.
  const [cabeca = "", ...resto] = bruto.definidos ?? [];
  const definidos: string[] = [];
  for (const line of resto) {
    const m = ITEM_RE.exec(line);
    const t = m ? cortarPalavras(limpo(m[1] ? `${m[1]}. ${m[2]}` : m[2]), PONTE_MAX_PALAVRAS_LINHA) : "";
    if (t && definidos.length < PONTE_MAX_ITENS) definidos.push(t);
  }
  const definidosTitulo = vazio(limpo(cabeca)) ? "" : semPontoFinal(limpo(cabeca)).slice(0, 120);
  const titulo = texto("titulo").replace(/["“”]/g, "");
  if (!titulo || itens.length < 2) return null;
  // No máximo duas fontes.
  const fontes = vazio(linhas("fontes").join(" ")) ? "" : linhas("fontes").flatMap((l) => l.split(/\s*;\s*/)).filter(Boolean).slice(0, 2).map(semPontoFinal).join(", ").slice(0, LIMITE.fontes);
  return {
    tipo: tipoDoTexto(texto("tipo")) ?? tipoDoTexto(`${titulo} ${texto("subtitulo")}`) ?? "ebook",
    nome: texto("nome").split(/\s+/)[0] ?? "", quemSou: texto("quemSou"), caso: texto("caso"),
    titulo, subtitulo: texto("subtitulo").replace(/["“”]/g, ""), paraQuem: texto("paraQuem"), ajuda: texto("ajuda"),
    formato: texto("formato"), total: texto("total"), cores: texto("cores"), fontes, estilo: texto("estilo"), rodape: texto("rodape"),
    itens, definidosTitulo, definidos: definidos.length ? definidos : [], preferencias: texto("preferencias"),
  };
}

// Sem cores da Alice nem da conversa: padrão provisório, com a função de cada cor e o aviso.
export const IDENTIDADE_PADRAO = `- Cores (provisórias): vinho #7A2E43 como cor principal, vinho profundo #4F1D2C nos títulos de destaque, marfim #FBF6F3 como fundo, rosé #C98B86 como cor de apoio, dourado #B8925A só nos detalhes, texto em #3D2A2E
- Fontes (provisórias): Cormorant Garamond nos títulos, Montserrat no texto
- Ainda não defini a minha identidade visual. Use esse padrão provisório e me avise, na sua resposta, que as cores e as fontes são provisórias e podem ser trocadas depois`;

const MATERIAL: Record<TipoEntrega, string> = {
  ebook: "um e-book completo, pronto para vender, em PDF",
  planner: "um planner digital completo, pronto para vender, em PDF",
  template: "um conjunto de templates completo, pronto para vender, em PDF",
  planilha: "uma planilha completa, pronta para vender, com as fórmulas funcionando e um guia de uso em PDF",
};

// Pedido ao Muse, fixo do sistema: é ele quem escreve o conteúdo.
const PEDIDO: Record<TipoEntrega, string> = {
  ebook: "O conteúdo ainda não está escrito: escreva o texto completo de cada capítulo, seguindo a estrutura acima, na ordem, com explicações práticas, exemplos e exercícios quando fizer sentido. Depois monte o material final.",
  planner: "O conteúdo ainda não está escrito: crie cada página, seguindo a estrutura acima, na ordem, com os campos que a pessoa preenche e as instruções de uso, e com explicações práticas, exemplos e exercícios quando fizer sentido. Depois monte o material final.",
  template: "O conteúdo ainda não está escrito: crie cada modelo, seguindo a estrutura acima, na ordem, com o texto pronto, os campos que a pessoa troca e as instruções de uso, e com explicações práticas e exemplos quando fizer sentido. Depois monte o material final.",
  planilha: "O conteúdo ainda não está escrito: crie cada aba, seguindo a estrutura acima, na ordem, com as colunas, as células que a pessoa preenche e as fórmulas funcionando, e escreva as instruções de uso com explicações práticas e exemplos. Depois monte o material final.",
};

const REGRAS_DE_ESCRITA = `Regras de escrita:
- Português brasileiro, tom de amiga acolhedora, frases curtas.
- Trate a leitora por "você", no feminino.
- Nunca chame a leitora de "mãe" como vocativo. Fale pelo problema dela ou direto com "você". No nome do produto e na descrição do público a palavra pode aparecer.
- Sem promessa de faturamento, de prazo ou de resultado garantido.
- Não use travessão longo. Use vírgula, ponto ou dois-pontos.`;

const ENTREGA: Record<TipoEntrega, string> = {
  ebook: "- Entregue o e-book em PDF.",
  planner: "- Entregue o planner em PDF, pronto para imprimir ou preencher.",
  template: "- Entregue os templates em PDF.",
  planilha: "- Entregue o arquivo de planilha, com as fórmulas funcionando, e também um guia de uso em PDF.",
};

/** Monta o texto que a aluna copia, em primeira pessoa: o que ela decidiu mais as partes fixas, que o sistema garante. */
export function montarPromptPonte(input: { briefing: Briefing }): string {
  const b = input.briefing;
  const frase = (s: string) => `${semPontoFinal(s)}.`;
  const quem = semPontoFinal(b.quemSou.replace(/^(eu\s+)?sou\s+(a\s+\S+,\s*)?/i, ""));
  const abertura = b.nome
    ? `Oi! Sou a ${b.nome}${quem ? `, ${minuscula(quem)},` : ""} e quero que você crie para mim ${MATERIAL[b.tipo]}.`
    : `Oi! ${quem ? `Sou ${minuscula(quem)} e quero` : "Quero"} que você crie para mim ${MATERIAL[b.tipo]}.`;
  const paraQuem = semPontoFinal(b.paraQuem.replace(/^([eé]\s+)?para\s+/i, ""));
  const ajuda = semPontoFinal(b.ajuda.replace(/^(el[ea]\s+)?(ajuda\s+)?(a\s+)?/i, ""));
  const produto = [
    `O produto se chama "${b.titulo}${b.subtitulo ? `: ${semPontoFinal(b.subtitulo)}` : ""}".`,
    paraQuem ? `É para ${minuscula(paraQuem)}.` : "",
    ajuda ? `Ele ajuda a ${minuscula(ajuda)}.` : "",
  ].filter(Boolean).join(" ");
  const formato = [
    b.formato ? `- ${semPontoFinal(b.formato)}` : "",
    b.cores
      ? `- Cores: ${semPontoFinal(b.cores)}\n- Fontes: ${b.fontes || "escolha no máximo duas, uma para os títulos e uma para o texto, bem legíveis"}`
      : IDENTIDADE_PADRAO,
    b.estilo ? `- ${maiuscula(semPontoFinal(b.estilo))}` : "",
    b.rodape ? `- Rodapé: ${semPontoFinal(b.rodape)}` : "",
    b.preferencias ? `- Pedidos meus: ${semPontoFinal(b.preferencias)}` : "",
  ].filter(Boolean).join("\n");
  const total = b.total ? (/^\d+$/.test(b.total) ? `${b.total} páginas` : semPontoFinal(b.total)) : "";
  const definidosTitulo = !b.definidosTitulo ? "Itens já definidos" : /j[aá] definid/i.test(b.definidosTitulo) ? b.definidosTitulo : `${b.definidosTitulo} (já definido)`;
  return [
    abertura,
    produto,
    b.caso ? `Um caso real meu, que você pode usar: ${frase(b.caso)}` : "",
    `Formato e identidade:\n${formato}`,
    `Estrutura, nesta ordem${total ? `, ${total}` : ""}:\n${b.itens.join("\n")}`,
    b.definidos.length ? `${definidosTitulo}:\n${b.definidos.map((d) => `- ${d}`).join("\n")}` : "",
    [
      "O que eu preciso de você:",
      `- ${PEDIDO[b.tipo]}`,
      `- Você tem liberdade para escrever o conteúdo sobre o tema.${b.definidos.length ? " O que já está definido acima, mantenha." : ""}`,
      "- Não invente fatos sobre mim, casos, depoimentos, números, estatísticas nem resultados. Se faltar um dado desses, me pergunte antes de escrever.",
      "- Não diga que eu testei, uso ou aplico algo se eu não contei isso. Na página sobre mim, use só o que está neste texto.",
      "- Não deixe recado para mim dentro do PDF. O que eu precisar revisar ou completar, me diga na conversa. Se faltar meu @ ou contato, pergunte antes; se eu não quiser informar, tire essa parte.",
      "- Em tema de saúde, dinheiro ou lei, evite afirmação sem fonte e me diga na conversa o que eu preciso revisar.",
    ].join("\n"),
    REGRAS_DE_ESCRITA,
    [
      "Entrega:",
      ENTREGA[b.tipo],
      "- Antes de me entregar, faça uma conferência visual de todas as páginas do PDF: nenhum texto pode encostar no rodapé nem sair da margem. Corrija o que encontrar e confira de novo.",
      "- Se alguma página ficar apertada, divida em duas em vez de diminuir a letra.",
      "- Entregue a capa separada, em imagem.",
    ].join("\n"),
  ].filter(Boolean).join("\n\n");
}

export const contarPalavras = (s: string) => s.split(/\s+/).filter(Boolean).length;

// ---------- Marcador salvo na conversa ----------

const MARCA_RE = /\[\[\s*PROMPT_PONTE\s*:\s*([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})\s*\]\]/gi;
export const ponteMarca = (id: string) => `[[PROMPT_PONTE:${id}]]`;

/** Id do prompt-ponte ligado a uma mensagem salva (o último, se houver mais de um). */
export function ponteDaMensagem(content: string): string | null {
  let id: string | null = null;
  for (const m of String(content ?? "").matchAll(MARCA_RE)) id = m[1].toLowerCase();
  return id;
}

export const PONTE_NOTA_HISTORICO = "(O prompt-ponte, com o título e a lista aprovados, foi entregue à aluna em um cartão com botão de copiar. O texto dele não fica na conversa.)";

/** Para o histórico enviado à IA: o marcador vira uma nota curta, e o texto do prompt nunca volta. */
export function historicoSemPonte(content: string): string {
  return String(content ?? "").replace(MARCA_RE, PONTE_NOTA_HISTORICO);
}

// ---------- Conclusão da resposta ----------

// Mensagem que o botão "Prefiro receber aqui dentro" envia em nome da aluna.
export const PONTE_MENSAGEM_DIRETA = "Prefiro receber aqui dentro. Pode escrever o material aqui na conversa, a partir do título e da lista que aprovei.";

// Frase que aparece antes do cartão. A especialista escreve a dela; esta entra quando ela não escreveu nenhuma.
const DESENHADO: Record<TipoEntrega, [string, string]> = {
  ebook: ["Seu e-book está desenhado", "o PDF"],
  planner: ["Seu planner está desenhado", "o PDF"],
  template: ["Seu material está desenhado", "o PDF"],
  planilha: ["Sua planilha está desenhada", "a planilha"],
};
export function ponteFrasePronta(b: Pick<Briefing, "tipo" | "nome">): string {
  const [inicio, o] = DESENHADO[b.tipo];
  return `${inicio}${b.nome ? `, ${b.nome}` : ""}. Agora copia o texto abaixo e cola no seu Muse. Ele monta ${o} com as suas cores e a sua estrutura. Se travar em alguma parte, volta aqui que eu te ajudo.`;
}
export const PONTE_FRASE_DIRETA = "Vamos seguir por aqui: eu escrevo o material com você nesta conversa. Posso começar?";

/** Primeiro nome da aluna, do cadastro, para o contexto da especialista (só com o prompt-ponte ligado). */
export function primeiroNome(name: unknown): string {
  const n = typeof name === "string" ? name.replace(/[^\p{L}\s'-]/gu, " ").trim().split(/\s+/)[0] ?? "" : "";
  return n.length >= 2 && n.length <= 30 ? n[0].toUpperCase() + n.slice(1) : "";
}
export function ponteContextoNome(name: unknown): string {
  const n = primeiroNome(name);
  return n ? `\n\n---\nNOME DA ALUNA: ${n}\n---\n` : "";
}

export const PONTE_PEDIDO_DE_NOVO = `O bloco do prompt-ponte da sua última resposta veio incompleto ou fora do formato e não foi mostrado à aluna. Gere agora SOMENTE o bloco, entre [PROMPT-PONTE] e [/PROMPT-PONTE], sem nenhuma frase antes ou depois, com os campos TIPO, NOME, QUEM SOU, CASO, TÍTULO, SUBTÍTULO, PARA QUEM, AJUDA A, FORMATO, TOTAL, CORES, FONTES, ESTILO, RODAPÉ, LISTA (numerada, título e uma linha curta por item, pelo menos 2), JÁ DEFINIDOS e PREFERÊNCIAS, cada um na própria linha. Termine com [/PROMPT-PONTE].`;

export type PonteConcluida = {
  /** Texto da resposta para salvar e mostrar, sem bloco. */
  visivel: string;
  /** O que falta mandar para a tela além do que já foi transmitido. */
  acrescimo: string;
  ponte: { tipo: TipoEntrega; texto: string } | null;
  tentouDeNovo: boolean;
};

/**
 * Fecha a resposta da especialista. Briefing válido vira prompt-ponte, mesmo no começo da conversa
 * (a aluna pode chegar com tudo decidido). Bloco cortado ou fora do formato: pede de novo uma vez;
 * se falhar, segue só com a entrega direta, sem erro para a aluna.
 */
export async function concluirPonte(input: {
  raw: string;
  /** Nome do cadastro: entra quando a especialista não preencheu o campo NOME. */
  nomeAluna?: unknown;
  pedirDeNovo: (visivel: string) => Promise<string>;
}): Promise<PonteConcluida> {
  const primeira = extrairPonte(input.raw);
  if (primeira.estado === "ausente") return { visivel: primeira.visivel, acrescimo: "", ponte: null, tentouDeNovo: false };
  let briefing = primeira.corpo ? lerBriefing(primeira.corpo) : null;
  let tentouDeNovo = false;
  if (!briefing) {
    tentouDeNovo = true;
    try {
      const segunda = extrairPonte(await input.pedirDeNovo(primeira.visivel));
      briefing = segunda.corpo ? lerBriefing(segunda.corpo) : null;
    } catch {
      briefing = null;
    }
  }
  if (!briefing) {
    const acrescimo = primeira.visivel ? `\n\n${PONTE_FRASE_DIRETA}` : PONTE_FRASE_DIRETA;
    return { visivel: primeira.visivel + acrescimo, acrescimo, ponte: null, tentouDeNovo };
  }
  if (!briefing.nome) briefing = { ...briefing, nome: primeiroNome(input.nomeAluna) };
  const texto = montarPromptPonte({ briefing });
  const pronta = ponteFrasePronta(briefing);
  const acrescimo = primeira.visivel ? "" : pronta;
  return { visivel: primeira.visivel || pronta, acrescimo, ponte: { tipo: briefing.tipo, texto }, tentouDeNovo };
}

// ---------- Instruções acrescentadas ao prompt da especialista (só com o prompt-ponte ligado) ----------

export const PONTE_INSTRUCOES = `

## PROMPT-PONTE (O MUSE ESCREVE O MATERIAL)

Esta seção tem prioridade sobre a ordem das etapas descrita acima.

O que muda: você NÃO escreve o material nesta conversa. Você decide com a aluna O QUE o material é, e entrega um prompt-ponte: um briefing curto que ela copia e cola no Muse dela (o assistente de IA dela). É o Muse que escreve o conteúdo e monta o material final. Você preenche os campos; o app monta o texto final em primeira pessoa, como a aluna falando com o Muse dela, e mostra num cartão com botão de copiar.

Como a conversa anda agora:

1. Feche o recorte como na ETAPA 1, uma pergunta por vez, pulando o que já está respondido no contexto do projeto ou na conversa (nome do produto, público, problema, promessa, preço, tom, cores). Não pergunte de novo o que já foi decidido.

2. Proponha TUDO JUNTO, numa resposta só, para ela aprovar ou trocar, sem virar interrogatório:
- o título e o subtítulo;
- a lista ordenada de capítulos (e-book), páginas (planner), modelos (template) ou abas (planilha): cada item com o TÍTULO E UMA LINHA CURTA dizendo o que entra ali (até 25 palavras). Páginas com o mesmo desenho podem ser agrupadas, como "5 a 11. Uma página por dia, com a missão do dia e os blocos de manhã, tarde e noite";
- o título de CADA atividade, missão, desafio, brincadeira, receita, exercício ou modelo que o material traz, com uma linha curta cada. Nunca mostre só a quantidade por grupo ("5 brincadeiras para cada faixa de idade"): escreva os nomes, um por linha, numerados. Se são 15 brincadeiras, a aluna vê os 15 nomes antes de aprovar. Você propõe os nomes a partir do que ela contou; ela troca os que quiser. O conteúdo de cada um continua sendo escrito pelo Muse;
- página de cuidados ou de segurança, quando o tema pede (crianças, saúde, alimentação, exercício, dinheiro), vem ANTES das atividades, logo depois de "como usar";
- o tamanho da página e o uso (imprimir, usar no celular ou os dois);
- o número aproximado de páginas;
- o estilo visual em poucas palavras;
- o texto do rodapé.
Você sugere cada um a partir do que ela já contou; ela só confirma ou troca. Não escreva o texto dos capítulos nem das páginas.

3. Ajuste com ela o que ela pedir e pergunte se aprova a lista. A aprovação vale para a lista inteira, com o título de cada item à vista.

4. Assim que ela APROVAR a lista, gere o prompt-ponte nessa mesma resposta. Nunca antes da aprovação. Se ela já chegar com título e lista decididos e disser que aprova, gere direto.

5. Antes do prompt-ponte você NÃO pede material da autora, NÃO escreve capítulos, páginas, modelos ou abas, NÃO faz checagem final e NÃO fala de montagem. As ETAPAS 3 a 6 ficam para o caso do item 8.

6. Na resposta em que gera o bloco, escreva ANTES dele só uma frase curta com o primeiro nome da aluna, neste modelo: "Seu planner está desenhado, Marina. Agora copia o texto abaixo e cola no seu Muse. Ele monta o PDF com as suas cores e a sua estrutura. Se travar em alguma parte, volta aqui que eu te ajudo." Troque "planner" pelo tipo do material e use o nome dela (NOME DA ALUNA, no contexto; se não souber o nome, escreva sem nome). NÃO diga que leva poucos minutos, que é rápido nem quanto tempo demora. Depois do bloco, não escreva nada.

7. Se depois do prompt ela pedir para mudar algo (título, um capítulo, a ordem, o público, as cores), ajuste, confirme em uma frase o que mudou e gere o bloco de novo, completo e atualizado.

8. Se ela disser que prefere receber aqui dentro, siga a partir da ETAPA 3 como você sempre fez: escreva o material nesta conversa, uma parte por vez, a partir do título e da lista aprovados. Não refaça o recorte, não reapresente a estrutura e não gere o bloco de novo, a não ser que ela peça o prompt atualizado.

Formato do bloco. Os dois delimitadores ficam cada um sozinho na própria linha, sem negrito e fora de bloco de código. Cada campo começa na própria linha, com o nome em maiúsculas e dois-pontos:

[PROMPT-PONTE]
TIPO: e-book, planner, template ou planilha (só um)
NOME: o primeiro nome da aluna
QUEM SOU: quem ela é, em poucas palavras, como ela diria depois de "Sou a Marina," (ex.: professora de educação infantil). Só o que ela contou.
CASO: um caso real que ela contou, em 1 ou 2 linhas, em primeira pessoa
TÍTULO: o título aprovado
SUBTÍTULO: o subtítulo aprovado
PARA QUEM: quem vai usar, com o recorte fechado
AJUDA A: o que o produto ajuda a fazer, completando a frase "Ele ajuda a", em 1 ou 2 linhas
FORMATO: tamanho da página, orientação e uso (ex.: Tamanho A5, retrato, margens confortáveis para imprimir em casa ou usar no celular)
TOTAL: número aproximado de páginas (ex.: 18 páginas)
CORES: cada cor com o nome, o código e a FUNÇÃO dela (ex.: verde sálvia #8FA998 como cor principal, creme #FAF6EF como fundo, terracota suave #C97C5D só nos detalhes, texto em marrom escuro #3E342E)
FONTES: no máximo duas, uma nos títulos e uma no texto
ESTILO: o estilo visual em poucas palavras
RODAPÉ: o texto do rodapé (ex.: "Rotina Leve, por Marina" e o número da página)
LISTA:
1. Título do primeiro item: uma linha curta dizendo o que entra ali
2. Título do segundo: uma linha curta
(todos os itens aprovados, na ordem, um por linha)
JÁ DEFINIDOS: o nome do grupo (ex.: As missões dos 7 dias, já definidas)
- Dia 1: uma linha
- Dia 2: uma linha
PREFERÊNCIAS: o que ela pediu ou proibiu
[/PROMPT-PONTE]

Regras do bloco:

1. É um briefing, não o material. Na LISTA, cada item leva o título e UMA linha curta (até 25 palavras) dizendo o que entra ali. Não coloque texto pronto, parágrafo, campos detalhados, colunas nem fórmulas: quem escreve o conteúdo é o Muse, e o sistema corta o que passar.

2. JÁ DEFINIDOS leva TODOS os itens que a aluna aprovou e que são o coração do produto (as missões de cada dia, os desafios, as brincadeiras, as receitas, as abas da planilha), um por linha, com o título e a linha curta, na ordem aprovada. A lista inteira que ela aprovou vai no bloco: não resuma, não agrupe e não troque nomes por quantidade. Se a conversa não definiu esses itens, deixe o campo vazio e não invente: o Muse cria.

3. Não invente nada sobre a aluna. Se ela não contou quem é, deixe QUEM SOU vazio. Se não contou um caso, deixe CASO vazio.

4. CORES e FONTES: copie da etapa [Alice] do contexto, dizendo a função de cada cor (principal, fundo, detalhes, texto). Se o contexto não tiver a etapa [Alice], use as cores e as fontes que a aluna disse nesta conversa. Se ela não disse nada, deixe os dois campos vazios e não invente: o sistema acrescenta uma identidade provisória. Nunca mais de duas fontes.

5. Se algo não foi decidido (FORMATO, TOTAL, ESTILO, RODAPÉ, PREFERÊNCIAS), deixe o campo vazio.

6. Não escreva regras de tom, de linguagem nem de entrega, e não escreva o pedido ao Muse. O sistema acrescenta essas partes fixas.

7. Sem promessa de faturamento, prazo ou resultado. Sem travessão. Nunca use "mãe" como vocativo para a leitora; no nome do produto ou na descrição do público a palavra pode aparecer.

8. Não use os delimitadores em nenhuma outra situação e não explique como o bloco funciona.

9. Na LISTA, a página de cuidados ou de segurança fica antes das páginas de atividades.

Na conversa inteira, fale COM a aluna ("você"). Nunca fale dela em terceira pessoa nem pelo nome como se ela não estivesse ali: escreva "um ponto que você precisa saber", nunca "um ponto que a Juliana precisa saber".`;
