// Prompt-ponte: texto que a aluna copia e cola no Muse dela, que monta o material final.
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

// Chave do servidor PROMPT_PONTE: "off", "teste" (só administradora, padrão) ou "todas".
// Valor que não é reconhecido desliga, para nunca liberar por engano.
export function ponteModo(setting: string | null | undefined): PonteModo {
  const s = (setting ?? "").trim().toLowerCase();
  if (!s) return "teste";
  return s === "teste" || s === "todas" ? s : "off";
}

export function ponteAtiva(setting: string | null | undefined, isAdmin: boolean, agentId: string): boolean {
  const modo = ponteModo(setting);
  const liberada = modo === "todas" || (modo === "teste" && isAdmin);
  return liberada && Object.prototype.hasOwnProperty.call(PONTE_ESPECIALISTAS, agentId) && PONTE_ESPECIALISTAS[agentId].ativa;
}

export function ponteAgentes(setting: string | null | undefined, isAdmin: boolean): string[] {
  return Object.keys(PONTE_ESPECIALISTAS).filter((id) => ponteAtiva(setting, isAdmin, id));
}

// ---------- Delimitadores na resposta da especialista ----------

export const PONTE_ABRE = "[PROMPT-PONTE]";
export const PONTE_FECHA = "[/PROMPT-PONTE]";
const ABRE_RE = /\[\s*PROMPT-PONTE\s*\]/i;
const FECHA_RE = /\[\s*\/\s*PROMPT-PONTE\s*\]/i;

// Tamanho mínimo para o bloco valer como prompt (menos que isso é bloco quebrado).
export const PONTE_MIN_CHARS = 300;
export const PONTE_MAX_CHARS = 60000;
// A especialista só conclui depois de algumas respostas: bloco antes disso é descartado.
export const PONTE_MIN_RESPOSTAS = 3;
// Limite de tokens da resposta quando o prompt-ponte está ligado (o padrão, 4096, não comporta o bloco).
export const PONTE_MAX_TOKENS = 8000;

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
 * Lê a resposta inteira. "completo": bloco aberto, fechado e com tamanho de prompt.
 * "cortado": abriu e não fechou, ou veio curto demais. "ausente": sem bloco.
 * `visivel` nunca traz delimitador nem texto do bloco.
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
  if (corpo.length < PONTE_MIN_CHARS) return { estado: "cortado", visivel, corpo: null };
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

// ---------- Texto final do prompt ----------

export function semTravessao(text: string): string {
  return text.replace(/\s+—\s+/g, ", ").replace(/—/g, "-").replace(/–/g, "-");
}

/** Tipo de entrega: a linha "TIPO:" do bloco; sem ela, pelas palavras do texto. */
export function tipoEntrega(corpo: string): { tipo: TipoEntrega; corpo: string } {
  const nome = (s: string): TipoEntrega | null => {
    const n = s.toLowerCase();
    if (/planilha/.test(n)) return "planilha";
    if (/planner/.test(n)) return "planner";
    if (/template|modelo/.test(n)) return "template";
    if (/e-?book|guia/.test(n)) return "ebook";
    return null;
  };
  const m = /^[ \t>*#-]*TIPO[ \t]*:[ \t]*(.+)$/im.exec(corpo);
  if (m) {
    const semLinha = (corpo.slice(0, m.index) + corpo.slice(m.index + m[0].length)).replace(/^\s+/, "");
    const t = nome(m[1]);
    if (t) return { tipo: t, corpo: semLinha };
    return { tipo: nome(semLinha) ?? "ebook", corpo: semLinha };
  }
  return { tipo: nome(corpo.slice(0, 1500)) ?? "ebook", corpo };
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

const PARTES_FIXAS = `TOM E LINGUAGEM
- Português brasileiro.
- Tom de amiga acolhedora, com frases curtas.
- Trate a leitora por "você", no feminino.
- Nunca chame a leitora de "mãe" como vocativo. Fale pelo problema dela ou direto com "você".
- Sem promessa de faturamento, de prazo ou de resultado garantido.
- Não use travessão longo. Use vírgula, ponto ou dois-pontos.

SE FALTAR ALGUM DADO
Pergunte para mim antes de inventar. Não invente nome, número, caso, depoimento nem resultado. Mantenha visíveis as marcações entre colchetes que ainda estiverem no texto, para eu preencher.`;

const ENTREGA: Record<TipoEntrega, string> = {
  ebook: "o e-book em PDF",
  planner: "o planner em PDF, pronto para imprimir ou preencher",
  template: "os templates em PDF",
  planilha: "a planilha",
};

function entrega(tipo: TipoEntrega): string {
  const linhas = [
    "ENTREGA FINAL",
    tipo === "planilha"
      ? "- Entregue o arquivo de planilha, com as fórmulas funcionando, e também um guia de uso em PDF."
      : `- Entregue ${ENTREGA[tipo]}.`,
    "- Antes de me entregar, faça uma conferência visual de todas as páginas do PDF: nenhum texto pode encostar no rodapé nem sair da margem. Corrija o que encontrar e confira de novo.",
    "- Entregue a capa separada, em imagem.",
  ];
  return linhas.join("\n");
}

/** Junta o texto escrito pela especialista com as partes fixas, que o sistema garante em todo prompt. */
export function montarPromptPonte(input: { corpo: string; tipo: TipoEntrega; temIdentidade: boolean }): string {
  const corpo = semTravessao(input.corpo).replace(/\n{3,}/g, "\n\n").trim();
  // Sem identidade definida no projeto (ou sem cor em hexadecimal no texto), entra o padrão provisório.
  const usarPadrao = !input.temIdentidade || !/#[0-9a-f]{6}\b/i.test(corpo);
  return [corpo, usarPadrao ? IDENTIDADE_PADRAO : "", PARTES_FIXAS, entrega(input.tipo)].filter(Boolean).join("\n\n").slice(0, PONTE_MAX_CHARS);
}

// ---------- Marcador salvo na conversa ----------

const MARCA_RE = /\[\[\s*PROMPT_PONTE\s*:\s*([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})\s*\]\]/gi;
export const ponteMarca = (id: string) => `[[PROMPT_PONTE:${id}]]`;

/** Id do prompt-ponte ligado a uma mensagem salva (o último, se houver mais de um). */
export function ponteDaMensagem(content: string): string | null {
  let id: string | null = null;
  for (const m of String(content ?? "").matchAll(MARCA_RE)) id = m[1].toLowerCase();
  return id;
}

export const PONTE_NOTA_HISTORICO = "(O prompt-ponte foi entregue à aluna em um cartão com botão de copiar. O texto dele não fica na conversa.)";

/** Para o histórico enviado à IA: o marcador vira uma nota curta, e o texto do prompt nunca volta. */
export function historicoSemPonte(content: string): string {
  return String(content ?? "").replace(MARCA_RE, PONTE_NOTA_HISTORICO);
}

// ---------- Conclusão da resposta ----------

export const PONTE_FRASE_PRONTA = "Seu material está desenhado. O texto para colar no seu Muse está logo abaixo.";
export const PONTE_FRASE_DIRETA = "Seu material completo está aqui na conversa.";

export const PONTE_PEDIDO_DE_NOVO = `O bloco do prompt-ponte da sua última resposta veio incompleto e não foi mostrado à aluna. Gere agora SOMENTE o bloco, completo, entre [PROMPT-PONTE] e [/PROMPT-PONTE], sem nenhuma frase antes ou depois. Mantenha todas as partes, na ordem aprovada. Se o texto integral não couber, enxugue a redação corrida de cada parte, sem tirar nenhuma parte, lista, tabela, campo ou fórmula. Termine com [/PROMPT-PONTE].`;

export type PonteConcluida = {
  /** Texto da resposta para salvar e mostrar, sem bloco. */
  visivel: string;
  /** O que falta mandar para a tela além do que já foi transmitido. */
  acrescimo: string;
  ponte: { tipo: TipoEntrega; texto: string } | null;
  tentouDeNovo: boolean;
};

/**
 * Fecha a resposta da especialista. Bloco completo vira prompt-ponte. Bloco cortado: pede de novo uma vez;
 * se falhar, segue só com a entrega direta, sem erro para a aluna. Bloco antes da hora é descartado.
 */
export async function concluirPonte(input: {
  raw: string;
  respostasAnteriores: number;
  temIdentidade: boolean;
  pedirDeNovo: (visivel: string) => Promise<string>;
}): Promise<PonteConcluida> {
  const primeira = extrairPonte(input.raw);
  let corpo = primeira.corpo;
  let tentouDeNovo = false;
  const cedo = input.respostasAnteriores < PONTE_MIN_RESPOSTAS;
  if (primeira.estado === "ausente") return { visivel: primeira.visivel, acrescimo: "", ponte: null, tentouDeNovo };
  if (cedo) corpo = null;
  else if (primeira.estado === "cortado") {
    tentouDeNovo = true;
    try {
      const segunda = extrairPonte(await input.pedirDeNovo(primeira.visivel));
      corpo = segunda.estado === "completo" ? segunda.corpo : null;
    } catch {
      corpo = null;
    }
  }
  if (!corpo) {
    // Só a entrega direta: quem não escreveu nada visível recebe uma frase, e quem ia receber o cartão é avisada.
    const frase = cedo && primeira.visivel ? "" : PONTE_FRASE_DIRETA;
    const acrescimo = frase ? (primeira.visivel ? `\n\n${frase}` : frase) : "";
    return { visivel: primeira.visivel + acrescimo, acrescimo, ponte: null, tentouDeNovo };
  }
  const t = tipoEntrega(corpo);
  const texto = montarPromptPonte({ corpo: t.corpo, tipo: t.tipo, temIdentidade: input.temIdentidade });
  const acrescimo = primeira.visivel ? "" : PONTE_FRASE_PRONTA;
  return { visivel: primeira.visivel || PONTE_FRASE_PRONTA, acrescimo, ponte: { tipo: t.tipo, texto }, tentouDeNovo };
}

// ---------- Instruções acrescentadas ao prompt da especialista (só com o prompt-ponte ligado) ----------

export const PONTE_INSTRUCOES = `

## PROMPT-PONTE (ENTREGA PELO MUSE)

Esta seção vale junto com as demais e muda só o fim da conversa.

O que é: depois que o produto está escrito e a checagem final terminou, você entrega um prompt-ponte. É um texto completo que a aluna copia e cola no Muse dela (o assistente de IA dela), e o Muse monta o material final em PDF. O app mostra esse texto num cartão com botão de copiar. A montagem manual (Canva, Google Sheets) vira o plano B: só explique se ela disser que prefere receber aqui dentro ou pedir o passo a passo.

Quando gerar:

1. Só ao CONCLUIR a entrega: estrutura aprovada, todas as partes escritas e aprovadas por ela, checagem final feita. Nunca antes, nunca no meio da conversa, nunca como rascunho.

2. Se ela pedir o prompt antes disso, diga em uma frase o que falta e siga de onde parou.

3. Se depois de gerar ela pedir uma mudança no material, aplique a mudança e gere o bloco de novo, completo.

Como gerar:

1. Antes do bloco, escreva no máximo 2 frases, sem repetir o conteúdo do bloco. Depois do bloco, só a sua frase de encerramento.

2. O bloco vem exatamente entre estes dois delimitadores, cada um sozinho na própria linha, sem negrito e fora de bloco de código:

[PROMPT-PONTE]
TIPO: e-book, planner, template ou planilha (escreva só um)
texto completo do prompt
[/PROMPT-PONTE]

3. O limite de 3500 caracteres por mensagem NÃO vale para o bloco. Não divida o bloco em várias mensagens e não peça para continuar no meio dele. Sempre termine com [/PROMPT-PONTE].

4. Use o que já está decidido no projeto e na conversa: nome do produto, público, problema, promessa, preço, tom da marca, cores. Não pergunte de novo o que já foi respondido.

5. Não use os delimitadores em nenhuma outra situação e não explique como o bloco funciona.

O que o texto do bloco contém, nesta ordem, escrito para o Muse e tratando o Muse por "você":

1. PEDIDO: uma frase dizendo que ele vai montar o material final, pronto para vender, a partir do que vem abaixo.

2. QUEM É A AUTORA: nome ou marca, o que ela faz e a experiência dela, só com o que ela contou.

3. O MATERIAL: nome do produto, o que é, para quem é, qual problema resolve e o que a compradora consegue depois de usar.

4. ESTRUTURA COMPLETA: parte por parte, na ordem aprovada, com o conteúdo decidido na conversa. E-book: cada capítulo com título, promessa e o texto aprovado, com as listas e tabelas. Planner: cada página, com os campos e o que se preenche em cada um. Template: cada modelo, com o que já vem pronto e o que a pessoa troca. Planilha: cada aba, com colunas, células que ela preenche, fórmulas por extenso dizendo em qual célula vão, e o exemplo preenchido. Mantenha as marcações [ESPAÇO PARA O SEU CASO: ...] e [REVISÃO DA AUTORA: ...] que ainda estiverem abertas.

5. IDENTIDADE VISUAL: se o contexto tiver a etapa [Alice], copie de lá as cores em hexadecimal, as fontes e o estilo. Se não tiver, não escreva esta parte e não invente cores: o sistema acrescenta uma identidade provisória.

Regras do bloco:

1. Não escreva no bloco as regras de tom, de linguagem e de entrega em PDF. O sistema acrescenta essas partes fixas no fim do texto.

2. Não invente dado, caso, número ou depoimento. O que faltar, escreva "A CONFIRMAR COM A AUTORA: ..." para o Muse perguntar a ela.

3. Sem promessa de faturamento, prazo ou resultado. Sem travessão. Nunca trate a leitora por "mãe".

4. O bloco inteiro precisa caber em uma resposta. Se o texto integral de um e-book não couber, mantenha todos os capítulos, com título, promessa, todos os pontos, listas e tabelas, e enxugue só a redação corrida. Nunca corte uma parte.`;
