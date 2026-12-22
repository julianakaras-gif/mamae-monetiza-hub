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
  titulo: string;
  subtitulo: string;
  tema: string;
  paraQuem: string;
  problema: string;
  resultado: string;
  autora: string;
  /** Só os títulos dos capítulos, páginas, modelos ou abas, na ordem. */
  itens: string[];
  tamanho: string;
  preferencias: string;
  identidade: string;
};

type Campo = Exclude<keyof Briefing, "itens"> | "lista";
const CAMPOS: [Campo, RegExp][] = [
  ["tipo", /^TIPO( DE MATERIAL)?$/],
  ["subtitulo", /^SUBTITULO$/],
  ["titulo", /^TITULO$/],
  ["tema", /^TEMA$/],
  ["paraQuem", /^PARA QUEM( E)?$/],
  ["problema", /^PROBLEMA( QUE RESOLVE)?$/],
  ["resultado", /^(RESULTADO|O QUE A LEITORA CONSEGUE)$/],
  ["autora", /^(AUTORA|QUEM E A AUTORA)$/],
  ["lista", /^(LISTA|CAPITULOS|PAGINAS|MODELOS|ABAS)( NA ORDEM)?$/],
  ["tamanho", /^TAMANHO( APROXIMADO)?$/],
  ["preferencias", /^PREFERENCIAS( E RESTRICOES)?$/],
  ["identidade", /^IDENTIDADE( VISUAL)?$/],
];
const LIMITE: Record<Campo, number> = {
  tipo: 60, titulo: 160, subtitulo: 200, tema: 400, paraQuem: 400, problema: 400, resultado: 400,
  autora: 900, lista: 20000, tamanho: 200, preferencias: 600, identidade: 700,
};
export const PONTE_MAX_ITENS = 40;
export const PONTE_MAX_TITULO = 110;

const semAcento = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "");
const limpo = (s: string) => semTravessao(s.replace(/\*\*|__|`/g, "")).replace(/[ \t]+/g, " ").trim();
const vazio = (s: string) => !s || /^(n[aã]o (foi )?(definid|decidid|informad|h[aá])|nenhum|sem (prefer|restri)|n\/a|-+$)/i.test(s);

function campoDaLinha(line: string): { campo: Campo; resto: string } | null {
  const m = /^[\s>*#_-]*([A-Za-zÀ-ú ]{3,32}?)[\s*_]*:[\s*_]*(.*)$/.exec(line);
  if (!m) return null;
  const nome = semAcento(m[1]).toUpperCase().replace(/\s+/g, " ").trim();
  const achado = CAMPOS.find(([, re]) => re.test(nome));
  return achado ? { campo: achado[0], resto: m[2] } : null;
}

// De cada linha da lista fica só o título: uma descrição depois dele é descartada.
function soTitulo(s: string): string {
  const t = limpo(s);
  if (t.length <= PONTE_MAX_TITULO) return t;
  const corte = t.slice(15, PONTE_MAX_TITULO).search(/[.:;!?](\s|$)/);
  return (corte >= 0 ? t.slice(0, 15 + corte) : t.slice(0, PONTE_MAX_TITULO)).trim();
}

function tipoDoTexto(s: string): TipoEntrega | null {
  const n = semAcento(s).toLowerCase();
  if (/planilha/.test(n)) return "planilha";
  if (/planner/.test(n)) return "planner";
  if (/template|modelo/.test(n)) return "template";
  if (/e-?book|guia/.test(n)) return "ebook";
  return null;
}

/**
 * Lê os campos do bloco. Devolve null quando não é um briefing válido (sem título ou com menos de
 * dois itens na lista). Da lista entram SOMENTE os títulos: texto de capítulo e campos detalhados não passam.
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
  const texto = (c: Campo) => {
    const v = limpo((bruto[c] ?? []).map((l) => l.trim()).filter(Boolean).join(c === "lista" || c === "identidade" || c === "autora" ? "\n" : " ")).slice(0, LIMITE[c]).trim();
    return vazio(v) ? "" : v;
  };
  const itens: string[] = [];
  for (const line of bruto.lista ?? []) {
    const m = /^\s*(?:\d{1,2}\s*[.)\-:]|[-•*])\s*(.+)$/.exec(line) ?? /^\s*((?:cap[ií]tulo|p[aá]ginas?|modelo|aba)\s+\d.*)$/i.exec(line);
    const t = m ? soTitulo(m[1]) : "";
    if (t && itens.length < PONTE_MAX_ITENS) itens.push(t);
  }
  const titulo = texto("titulo");
  if (!titulo || itens.length < 2) return null;
  return {
    tipo: tipoDoTexto(texto("tipo")) ?? tipoDoTexto(`${titulo} ${texto("subtitulo")} ${texto("tema")}`) ?? "ebook",
    titulo, subtitulo: texto("subtitulo"), tema: texto("tema"), paraQuem: texto("paraQuem"), problema: texto("problema"),
    resultado: texto("resultado"), autora: texto("autora"), itens, tamanho: texto("tamanho"),
    preferencias: texto("preferencias"), identidade: texto("identidade"),
  };
}

export const IDENTIDADE_PADRAO = `IDENTIDADE VISUAL (PROVISÓRIA)
A autora ainda não definiu a identidade visual dela. Use este padrão provisório e avise, na sua resposta, que as cores e as fontes são provisórias e podem ser trocadas depois:
- Vinho: #7A2E43
- Vinho profundo: #4F1D2C
- Marfim (fundo): #FBF6F3
- Rosé: #C98B86
- Dourado (detalhes): #B8925A
- Texto: #3D2A2E
- Fonte dos títulos: Cormorant Garamond
- Fonte do texto: Montserrat`;

// Pedido ao Muse, fixo do sistema: é ele quem escreve o conteúdo.
const PEDIDO: Record<TipoEntrega, string> = {
  ebook: "Você vai escrever e montar um e-book completo, pronto para vender, a partir deste briefing. O conteúdo ainda não está escrito: escreva o texto completo de cada capítulo, seguindo os títulos abaixo, na ordem, com explicações práticas, exemplos e exercícios quando fizer sentido. Depois monte o material final.",
  planner: "Você vai criar e montar um planner completo, pronto para vender, a partir deste briefing. O conteúdo ainda não está escrito: crie cada página, seguindo os títulos abaixo, na ordem, com os campos que a pessoa preenche e as instruções de uso, e com explicações práticas, exemplos e exercícios quando fizer sentido. Depois monte o material final.",
  template: "Você vai criar e montar um conjunto de templates completo, pronto para vender, a partir deste briefing. O conteúdo ainda não está escrito: crie cada modelo, seguindo os títulos abaixo, na ordem, com o texto pronto, os campos que a pessoa troca e as instruções de uso, e com explicações práticas e exemplos quando fizer sentido. Depois monte o material final.",
  planilha: "Você vai criar e montar uma planilha completa, pronta para vender, a partir deste briefing. O conteúdo ainda não está escrito: crie cada aba, seguindo os títulos abaixo, na ordem, com as colunas, as células que a pessoa preenche e as fórmulas funcionando, e escreva as instruções de uso com explicações práticas e exemplos. Depois monte o material final.",
};

const LISTA_TITULO: Record<TipoEntrega, string> = {
  ebook: "CAPÍTULOS, NESTA ORDEM",
  planner: "PÁGINAS, NESTA ORDEM",
  template: "MODELOS, NESTA ORDEM",
  planilha: "ABAS, NESTA ORDEM",
};

const PARTES_FIXAS = `TOM E LINGUAGEM
- Português brasileiro.
- Tom de amiga acolhedora, com frases curtas.
- Trate a leitora por "você", no feminino.
- Nunca chame a leitora de "mãe" como vocativo. Fale pelo problema dela ou direto com "você".
- Sem promessa de faturamento, de prazo ou de resultado garantido.
- Não use travessão longo. Use vírgula, ponto ou dois-pontos.

O QUE VOCÊ CRIA E O QUE VOCÊ PERGUNTA
- Você tem liberdade para escrever o conteúdo sobre o tema.
- Não invente fatos sobre a autora, casos, depoimentos, números, estatísticas nem resultados. Se faltar um dado desses, pergunte para mim antes de escrever.
- Em tema de saúde, dinheiro ou lei, evite afirmação sem fonte e sinalize, no próprio texto, o que a autora precisa revisar.`;

const ENTREGA: Record<TipoEntrega, string> = {
  ebook: "- Entregue o e-book em PDF.",
  planner: "- Entregue o planner em PDF, pronto para imprimir ou preencher.",
  template: "- Entregue os templates em PDF.",
  planilha: "- Entregue o arquivo de planilha, com as fórmulas funcionando, e também um guia de uso em PDF.",
};

/** Monta o texto que a aluna copia: campos do briefing mais as partes fixas, que o sistema garante. */
export function montarPromptPonte(input: { briefing: Briefing; temIdentidade: boolean }): string {
  const b = input.briefing;
  const linha = (rotulo: string, valor: string) => (valor ? `${rotulo}: ${valor}` : "");
  const material = [
    "O MATERIAL",
    `Tipo: ${TIPO_LABEL[b.tipo]}`,
    linha("Título", b.titulo),
    linha("Subtítulo", b.subtitulo),
    linha("Tema", b.tema),
    linha("Para quem é", b.paraQuem),
    linha("Problema que resolve", b.problema),
    linha("O que a leitora consegue com ele", b.resultado),
  ].filter(Boolean).join("\n");
  const extras = [linha("Tamanho aproximado", b.tamanho), linha("Preferências e restrições da autora", b.preferencias)].filter(Boolean).join("\n");
  // Identidade só vale quando a etapa da Alice existe e o campo traz cor em hexadecimal; senão, padrão provisório.
  const identidade = input.temIdentidade && /#[0-9a-f]{6}\b/i.test(b.identidade) ? `IDENTIDADE VISUAL\n${b.identidade}` : IDENTIDADE_PADRAO;
  return [
    `PEDIDO\n${PEDIDO[b.tipo]}`,
    material,
    b.autora ? `QUEM É A AUTORA\n${b.autora}` : "QUEM É A AUTORA\nPergunte para mim quem é a autora antes de escrever sobre ela.",
    `${LISTA_TITULO[b.tipo]}\n${b.itens.map((t, i) => `${i + 1}. ${t}`).join("\n")}`,
    extras ? `TAMANHO E PREFERÊNCIAS\n${extras}` : "",
    identidade,
    PARTES_FIXAS,
    [
      "ENTREGA FINAL",
      ENTREGA[b.tipo],
      "- Antes de me entregar, faça uma conferência visual de todas as páginas do PDF: nenhum texto pode encostar no rodapé nem sair da margem. Corrija o que encontrar e confira de novo.",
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

export const PONTE_FRASE_PRONTA = "Seu material está desenhado. O texto para colar no seu Muse está logo abaixo.";
export const PONTE_FRASE_DIRETA = "Vamos seguir por aqui: eu escrevo o material com você nesta conversa. Posso começar?";

export const PONTE_PEDIDO_DE_NOVO = `O bloco do prompt-ponte da sua última resposta veio incompleto ou fora do formato e não foi mostrado à aluna. Gere agora SOMENTE o bloco, entre [PROMPT-PONTE] e [/PROMPT-PONTE], sem nenhuma frase antes ou depois, com os campos TIPO, TÍTULO, SUBTÍTULO, TEMA, PARA QUEM, PROBLEMA, RESULTADO, AUTORA, LISTA (numerada, só os títulos, pelo menos 2), TAMANHO, PREFERÊNCIAS e IDENTIDADE VISUAL, cada um na própria linha. Termine com [/PROMPT-PONTE].`;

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
  temIdentidade: boolean;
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
  const texto = montarPromptPonte({ briefing, temIdentidade: input.temIdentidade });
  const acrescimo = primeira.visivel ? "" : PONTE_FRASE_PRONTA;
  return { visivel: primeira.visivel || PONTE_FRASE_PRONTA, acrescimo, ponte: { tipo: briefing.tipo, texto }, tentouDeNovo };
}

// ---------- Instruções acrescentadas ao prompt da especialista (só com o prompt-ponte ligado) ----------

export const PONTE_INSTRUCOES = `

## PROMPT-PONTE (O MUSE ESCREVE O MATERIAL)

Esta seção tem prioridade sobre a ordem das etapas descrita acima.

O que muda: você NÃO escreve o material nesta conversa. Você decide com a aluna O QUE o material é, e entrega um prompt-ponte: um briefing curto que ela copia e cola no Muse dela (o assistente de IA dela). É o Muse que escreve o conteúdo e monta o material final. O app mostra o briefing num cartão com botão de copiar.

Como a conversa anda agora:

1. Feche o recorte como na ETAPA 1, uma pergunta por vez, pulando o que já está respondido no contexto do projeto ou na conversa (nome do produto, público, problema, promessa, preço, tom, cores). Não pergunte de novo o que já foi decidido.

2. Proponha o título, o subtítulo e a lista ordenada de capítulos (e-book), páginas (planner), modelos (template) ou abas (planilha). SOMENTE OS TÍTULOS, um por linha, com o tamanho aproximado do material. Não escreva promessa, pontos, campos nem texto de cada item.

3. Ajuste com ela o que ela pedir e pergunte se aprova a lista.

4. Assim que ela APROVAR a lista, gere o prompt-ponte nessa mesma resposta. Nunca antes da aprovação. Se ela já chegar com título e lista decididos e disser que aprova, gere direto.

5. Antes do prompt-ponte você NÃO pede material da autora, NÃO escreve capítulos, páginas, modelos ou abas, NÃO faz checagem final e NÃO fala de montagem. As ETAPAS 3 a 6 ficam para o caso do item 8.

6. Depois do bloco, escreva só isto: "Se preferir que eu escreva o material aqui dentro, toque em Prefiro receber aqui dentro. Quando terminar, você pode clicar em Concluir esta etapa."

7. Se depois do prompt ela pedir para mudar algo (título, um capítulo, a ordem, o público), ajuste, confirme em uma frase o que mudou e gere o bloco de novo, completo e atualizado.

8. Se ela disser que prefere receber aqui dentro, siga a partir da ETAPA 3 como você sempre fez: escreva o material nesta conversa, uma parte por vez, a partir do título e da lista aprovados. Não refaça o recorte, não reapresente a estrutura e não gere o bloco de novo, a não ser que ela peça o prompt atualizado.

Formato do bloco. Os dois delimitadores ficam cada um sozinho na própria linha, sem negrito e fora de bloco de código. Antes do bloco, no máximo 1 frase. Cada campo começa na própria linha, com o nome em maiúsculas e dois-pontos:

[PROMPT-PONTE]
TIPO: e-book, planner, template ou planilha (só um)
TÍTULO: o título aprovado
SUBTÍTULO: o subtítulo aprovado
TEMA: o assunto do material, em uma frase
PARA QUEM: quem vai usar, com o recorte fechado
PROBLEMA: o problema único que o material resolve
RESULTADO: o que a leitora consegue com ele
AUTORA: quem é a autora, em até 4 linhas, só com o que ela contou. Se ela contou um caso real dela, inclua em 1 ou 2 linhas.
LISTA:
1. título do primeiro capítulo, página, modelo ou aba
2. título do segundo
(todos os títulos aprovados, na ordem, um por linha, só o título)
TAMANHO: o tamanho aproximado, se foi decidido
PREFERÊNCIAS: o que ela pediu ou proibiu
IDENTIDADE VISUAL: cores em hexadecimal, fontes e estilo, copiados da etapa [Alice] do contexto
[/PROMPT-PONTE]

Regras do bloco:

1. É um briefing, não o material. Não coloque texto de capítulo, parágrafo pronto, campos detalhados, colunas nem fórmulas. Na LISTA, só os títulos.

2. Não invente nada sobre a autora. Se ela não contou, deixe AUTORA só com o nome ou a marca.

3. Se algo não foi decidido (TAMANHO, PREFERÊNCIAS), deixe o campo vazio. Se o contexto não tiver a etapa [Alice], deixe IDENTIDADE VISUAL vazio e não invente cores: o sistema acrescenta uma identidade provisória.

4. Não escreva regras de tom, de linguagem nem de entrega em PDF, e não escreva o pedido ao Muse. O sistema acrescenta essas partes fixas.

5. Sem promessa de faturamento, prazo ou resultado. Sem travessão. Nunca trate a leitora por "mãe".

6. Não use os delimitadores em nenhuma outra situação e não explique como o bloco funciona.`;
