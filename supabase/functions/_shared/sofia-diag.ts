// Regras puras (sem imports do Deno) do diagnóstico da Sofia nova.
// O SISTEMA decide qual é a pergunta em aberto, registra as respostas, calcula a trilha e monta
// os textos fixos. A IA só escreve a frase de reação, as perguntas do bloco 3 e os campos do
// resultado; nunca escolhe a pergunta nem a trilha.
import {
  isTrilhaSofia, ORDEM_TRILHAS, pontuarSofia, SOFIA_TRILHAS, trilhasAtivas,
  type RespostasSofia, type TrilhaSofia,
} from "./sofia-score.ts";
import { semNegritoSolto } from "./melhorias.ts";

export const SOFIA_ABERTURA =
  "Oi! Eu sou a Sofia. 🌿\n\n" +
  "Antes de qualquer coisa, eu quero te conhecer de verdade, pra te indicar um caminho que caiba na sua vida, e não um caminho bonito no papel.\n\n" +
  "São 3 partes: a sua rotina hoje, o que você já sabe fazer e, no fim, um aprofundamento no caminho que aparecer pra você. Se precisar parar, é só voltar depois que a gente continua de onde parou.\n\n" +
  "Bora começar?";
/** Trecho que identifica a abertura nova numa conversa salva. */
export const MARCA_ABERTURA = "Bora começar?";
export const TRANSICAO_BLOCO_2 = "Pronto, terminamos a primeira parte. Agora quero saber o que você já tem.";
export const RETOMADA = "Da última vez paramos aqui:";
export const PERGUNTA_RESUMO = "Entendi certo? Quer corrigir ou completar alguma coisa?";
export const PERGUNTA_RESULTADO = "Esse caminho faz sentido pra você?";

/** SOFIA_NOVA: "on" = todas; "off" = ninguém; "admin" (padrão) = só contas de administradora. */
export function sofiaNovaAtiva(setting: string | undefined | null, isAdmin: boolean): boolean {
  const s = (setting || "admin").trim().toLowerCase();
  return s === "on" || (s === "admin" && isAdmin);
}

export type TipoPergunta = "alt" | "multi" | "aberta";
export interface Pergunta {
  id: string;
  bloco: 1 | 2;
  tipo: TipoPergunta;
  texto: string;
  opcoes?: string[];
  /** Só entra quando a condição vale para as respostas já registradas. */
  se?: (r: Record<string, string>) => boolean;
  /** Aceita "não"/"nada" como resposta. */
  opcional?: boolean;
  /** Texto fixo quando ela diz "nada" ou "não sei". */
  dica?: string;
}

// Texto FIXO das perguntas e das alternativas.
export const PERGUNTAS: Pergunta[] = [
  { id: "P1", bloco: 1, tipo: "alt", texto: "Quanto tempo por semana você consegue dedicar ao seu negócio, sendo bem realista?", opcoes: ["Menos de 3 horas", "De 3 a 7 horas", "Mais de 7 horas"] },
  { id: "P2", bloco: 1, tipo: "alt", texto: "E esse tempo costuma vir como?", opcoes: ["Picadinho: 15 ou 20 minutos aqui e ali", "Em blocos: consigo parar 1 ou 2 horas seguidas", "Varia muito de semana pra semana"] },
  { id: "P3", bloco: 1, tipo: "alt", texto: "Sobre dinheiro, qual frase mais combina com o seu momento?", opcoes: ["Preciso de um dinheiro entrando logo, nos próximos meses", "Quero uma renda extra, mas posso construir com calma", "Quero construir algo grande no longo prazo, sem pressa"] },
  { id: "P4", bloco: 1, tipo: "alt", texto: "E aparecer em vídeo, como você se sente?", opcoes: ["Tranquila, apareço e falo normal", "Só se for a mão, a voz ou o produto. Rosto não.", "Não quero aparecer de jeito nenhum"] },
  { id: "P5", bloco: 1, tipo: "alt", texto: "E conversar com as pessoas pra vender, no WhatsApp ou no direct?", opcoes: ["Consigo, é só destravar a vergonha", "Prefiro uma conversa mais profissional: proposta, e-mail, orçamento", "Prefiro não falar com ninguém"] },
  { id: "P6", bloco: 1, tipo: "alt", texto: "O que te deixa mais animada?", opcoes: ["Criar algo meu, com o meu nome", "Ajudar o negócio de outras pessoas e ser paga por isso", "Indicar e mostrar produtos que eu uso e gosto", "Ainda não sei"] },
  { id: "P7", bloco: 2, tipo: "alt", texto: "Hoje você já vende alguma coisa ou trabalha com algo fora da internet?", opcoes: ["Sim, tenho um negócio meu (ex.: doces, unhas, costura, artesanato, aulas)", "Sim, tenho uma profissão (ex.: nutricionista, professora, advogada, enfermeira)", "Não, nada assim no momento"] },
  { id: "P7.1", bloco: 2, tipo: "aberta", texto: "Me conta: o que você faz, e como as pessoas te encontram hoje?", se: (r) => r.P7 === "a" || r.P7 === "b" },
  { id: "P8", bloco: 2, tipo: "aberta", texto: "Pensa nas pessoas à sua volta: amigas, família, colegas. Em que elas costumam te pedir ajuda ou conselho?", dica: 'Pode ser coisa simples, viu? Tipo: "me ajuda a organizar a festa", "como você faz aquele bolo", "me explica isso no celular", "me ajuda a escrever essa mensagem".' },
  { id: "P8.1", bloco: 2, tipo: "aberta", texto: "O que é simples pra você, mas você percebe que é difícil pros outros? Pode ser uma habilidade que você nunca achou que tivesse valor." },
  { id: "P9", bloco: 2, tipo: "multi", texto: "Quais dessas coisas você faz bem, ou faz com facilidade? Pode mandar várias letras.", opcoes: ["Escrever (textos, legendas, mensagens)", "Organizar (planilhas, agendas, casa, eventos)", "Criar artes no Canva ou mexer com imagens", "Ensinar ou explicar as coisas", "Mexer no celular e em aplicativos com facilidade", "Fazer com as mãos (cozinhar, costurar, artesanato, beleza)", "Atender pessoas com paciência", "Nenhuma dessas, ainda"] },
  { id: "P10", bloco: 2, tipo: "alt", texto: "Você já tentou ganhar dinheiro na internet antes?", opcoes: ["Nunca tentei", "Já tentei, mas parei no meio", "Já vendi alguma coisa pela internet"] },
  { id: "P10.1", bloco: 2, tipo: "aberta", texto: "E o que te fez parar? Pode ser sincera, é justamente isso que eu quero evitar dessa vez.", se: (r) => r.P10 === "b" },
  { id: "P11", bloco: 2, tipo: "aberta", opcional: true, texto: "Tem alguma coisa que você já sabe que NÃO quer fazer de jeito nenhum?" },
  { id: "P12", bloco: 2, tipo: "alt", texto: "E você já tem uma ideia do que quer vender?", opcoes: ["Ainda não sei", "Tenho uma ideia, mas ainda está vaga", "Sim, já sei o que quero"] },
  { id: "P12.1", bloco: 2, tipo: "aberta", texto: "Me conta a sua ideia com as suas palavras: o que é e pra quem.", se: (r) => r.P12 === "b" || r.P12 === "c" },
];
const POR_ID: Record<string, Pergunta> = Object.fromEntries(PERGUNTAS.map((p) => [p.id, p]));
const LETRAS = "abcdefgh";

export function perguntaTexto(id: string): string {
  const p = POR_ID[id];
  if (!p.opcoes) return `**${p.texto}**`;
  return `**${p.texto}**\n\n${p.opcoes.map((o, i) => `${LETRAS[i]}) ${o}`).join("\n")}`;
}
/** Só as alternativas, cada uma na própria linha (para pedir de novo com outras palavras). */
export function opcoesTexto(id: string): string {
  return (POR_ID[id].opcoes ?? []).map((o, i) => `${LETRAS[i]}) ${o}`).join("\n");
}
const opcao = (id: string, letra: string | undefined): string => (letra ? POR_ID[id].opcoes?.[LETRAS.indexOf(letra)] ?? "" : "");

// Banco de perguntas do bloco 3, por trilha (a IA usa com as palavras dela; o sistema conta).
export const BANCO_BLOCO_3: Record<TrilhaSofia, string[]> = {
  produto_proprio: [
    "Desse assunto que te pedem ajuda, qual problema você resolve? O que a pessoa consegue depois de falar com você?",
    "Quem mais te procura por isso? Me descreve essa pessoa.",
    "Você já ajudou alguém com isso e deu certo? Me conta um caso.",
    "Você prefere ensinar por escrito, em vídeo, ou ao vivo conversando?",
  ],
  servicos_ia: [
    "Das coisas que você faz bem, qual você faria por dinheiro pra outra pessoa sem se sentir sobrecarregada?",
    "Que tipo de negócio você conhece de perto? Ex.: salão, loja do bairro, confeitaria, consultório, a empresa de alguém da família.",
    "Já fez algum trabalho assim pra alguém, mesmo de graça?",
  ],
  meu_negocio_digital: [
    "Hoje, de onde vem a maioria dos seus clientes?",
    "O que você mais vende, e por quanto, mais ou menos?",
    "O que mais te atrapalha pra vender mais? Ex.: falta de tempo pra postar, não sei o que postar, cliente pede desconto, não tenho quem divulgue.",
  ],
  afiliacao: [
    "Que tipo de produto você usa, gosta e indicaria pra uma amiga?",
    "Você já indicou algo e a pessoa comprou por sua causa? Conta como foi.",
    "Prefere indicar produtos físicos (casa, beleza, criança) ou cursos e produtos digitais?",
  ],
  ugc: [
    "Que tipo de produto você mais usa no dia a dia? Ex.: beleza, casa, criança, cozinha, pets.",
    "Onde você gravaria? Me conta um cantinho da sua casa que tem boa luz.",
  ],
  canal_dark: [
    "Sobre qual assunto você assistiria vídeos por horas sem cansar?",
    "Esse caminho pede constância: postar com frequência, mesmo quando ainda não tem retorno. Isso combina com o seu momento?",
  ],
};
const PRIMEIRA_BLOCO_3: Record<string, string> = {
  a: "O que você faz que te faz perder a noção do tempo?",
  b: "De onde veio a vontade de trabalhar com essa ideia?",
  c: "Que transformação a sua ideia entrega? O que muda pra quem compra de você?",
};
const PROFUNDIDADE: Record<string, { min: number; max: number; guia: string }> = {
  a: { min: 4, max: 6, guia: "ela ainda não sabe o que vender: investigue a história dela (o que faz perder a noção do tempo, o que estuda por curiosidade, que desafio grande superou, o que é inegociável)" },
  b: { min: 3, max: 5, guia: "ela tem uma ideia vaga: ajude a lapidar (de onde veio a vontade, se já fez algo parecido mesmo de graça, que dor específica resolve, se sente segura pra falar disso)" },
  c: { min: 2, max: 3, guia: "ela já sabe o que quer: só confira (que transformação entrega, se alguém já pagou ou mostrou interesse). Não discuta a ideia" },
};
const DESCRICAO_TRILHA: Record<TrilhaSofia, string> = {
  produto_proprio: "criar e vender um produto dela (e-book, curso, planner, mentoria)",
  servicos_ia: "prestar serviço pra outros negócios",
  meu_negocio_digital: "levar pro digital um negócio ou profissão que ela já tem",
  afiliacao: "vender produto de outras pessoas por comissão",
  ugc: "gravar vídeos de produto pra marcas",
  canal_dark: "canal sem aparecer, com vídeos feitos por IA",
};

export type Fase = "abertura" | "perguntas" | "restricoes" | "bloco3" | "resumo" | "resultado" | "confirmada";
export interface EstadoSofia {
  v: 2;
  fase: Fase;
  /** Respostas registradas: letra, letras separadas por vírgula (P9) ou texto. A primeira vale. */
  respostas: Record<string, string>;
  /** Perguntas abertas em que o pedido de exemplo (ou a ajuda do "não sei") já foi usado. */
  ajuda: Record<string, boolean>;
  /** Primeira resposta de uma pergunta aberta, guardada enquanto se espera o exemplo. */
  parcial: Record<string, string>;
  assuntoClaro?: boolean;
  ideia?: TrilhaSofia | null;
  rejeita?: TrilhaSofia[];
  trilha?: TrilhaSofia;
  segunda?: TrilhaSofia | null;
  /** O que a pontuação indicou (não muda se ela escolher outro caminho). */
  calculada?: TrilhaSofia;
  b3?: { min: number; max: number; qa: { q: string; a: string }[]; pergunta: string; etapa?: "possibilidades"; oferta?: boolean };
  escolha?: string;
  correcao?: string;
  resultado?: { onde: string; primeiro: string; motivos: string[]; pede: string };
  segundaMostrada?: boolean;
}

export const novoEstado = (): EstadoSofia => ({ v: 2, fase: "abertura", respostas: {}, ajuda: {}, parcial: {} });
const clone = (e: EstadoSofia): EstadoSofia => JSON.parse(JSON.stringify(e));

/** A pergunta em aberto dos blocos 1 e 2: a primeira que vale para ela e ainda não tem resposta. */
export function perguntaAberta(e: EstadoSofia): Pergunta | null {
  for (const p of PERGUNTAS) {
    if (e.respostas[p.id] != null) continue;
    if (p.se && !p.se(e.respostas)) continue;
    return p;
  }
  return null;
}

// ===== Leitura das mensagens da aluna =====
const norm = (s: string) => String(s || "").trim().toLowerCase();

/** Letra de uma pergunta de alternativa: "B", "b)", "(c)", "letra a", "c, prefiro não falar". */
export function lerLetra(mensagem: string, opcoes: number): string | null {
  const t = norm(mensagem);
  if (!t) return null;
  const L = `[${LETRAS.slice(0, opcoes)}]`;
  const named = t.match(new RegExp(`^(?:(?:é|e|acho que|seria|a|na|minha resposta(?: é)?)\\s+)?(?:letra|op[cç][aã]o|alternativa|resposta)\\s*:?\\s*\\(?(${L})\\)?(?![a-zà-ú0-9])`));
  if (named) return named[1];
  const alone = t.match(new RegExp(`^\\(?(${L})\\)?[\\s.!]*$`));
  if (alone) return alone[1];
  const marked = t.match(new RegExp(`^(?:\\((${L})\\)|(${L})\\s*[).,:;–-])(?![a-zà-ú0-9])`));
  if (marked) return marked[1] || marked[2];
  // "a" e "e" no começo de frase são palavras ("a gente...", "e também..."), não letras.
  const comA = t.match(/^a\s+(.+)/);
  if (comA && !/^(?:gente|minha|sua|vida|rotina|semana)\b/.test(comA[1])) return "a";
  const semPalavra = LETRAS.slice(0, opcoes).replace(/[ae]/g, "");
  const spaced = semPalavra ? t.match(new RegExp(`^([${semPalavra}])\\s+\\S`)) : null;
  return spaced ? spaced[1] : null;
}

/** Várias letras (P9): "a, c e f", "acf", "A C F", "letras b e d", "a) Escrever d) Ensinar". */
export function lerLetras(mensagem: string, opcoes = 8): string[] | null {
  const L = LETRAS.slice(0, opcoes);
  const t = norm(mensagem).replace(/^(?:as\s+)?(?:letras?|op[cç][oõ]es|alternativas)\s*:?\s*/, "").replace(/[.!]+$/, "").trim();
  if (!t) return null;
  let letras: string[];
  if (new RegExp(`^[${L}]{2,8}$`).test(t) && new Set(t).size === t.length) {
    letras = [...t];
  } else {
    const toks = t.split(/[\s,;/+]+/).filter(Boolean).map((x) => x.replace(/^\(/, "").replace(/\)$/, ""));
    if (toks.length > 0 && toks.every((x) => x.length === 1 && L.includes(x))) {
      // "a, c e f": o "e" antes da última letra é a conjunção, não a alternativa e.
      const i = toks.length - 2;
      if (toks.length >= 3 && toks[i] === "e" && new RegExp(`\\s+e\\s+\\(?[${L}]\\)?$`).test(t) && (t.includes(",") || toks.length === 3)) toks.splice(i, 1);
      letras = toks;
    } else {
      const marcadas = [...t.matchAll(new RegExp(`(?:^|[\\s,;])\\(?([${L}])\\)`, "g"))].map((m) => m[1]);
      if (marcadas.length === 0 || !new RegExp(`^\\(?[${L}]\\)`).test(t)) return null;
      letras = marcadas;
    }
  }
  let out = [...new Set(letras)].sort();
  const nenhuma = LETRAS[opcoes - 1];
  if (out.length > 1) out = out.filter((l) => l !== nenhuma); // "nenhuma dessas" não combina com outra
  return out.length ? out : null;
}

/** Ela voltou e só cumprimentou: retoma a pergunta em aberto. */
export function ehRetorno(mensagem: string): boolean {
  const t = norm(mensagem).replace(/[\s,!.?]+$/g, "");
  return /^(?:(?:oi+e*|ol[aá]|e a[ií]|bom dia|boa tarde|boa noite|voltei|cheguei|t[oô] de volta|estou de volta|vamos continuar|continuar|continua|quero continuar|podemos continuar|pode continuar|onde (?:a gente |n[oó]s )?par(?:amos|ou))(?:[\s,!.?]+(?:sofia|tudo bem))*[\s,!.?]*)+$/.test(t);
}

/** "Não", "nada": vale como resposta numa pergunta opcional. */
export function ehNada(mensagem: string): boolean {
  return /^(?:n[aã]o|nada|nenhuma?|n[aã]o tem|n[aã]o tenho|nada n[aã]o|acho que n[aã]o|acho que nada|nada mesmo|por enquanto n[aã]o|que eu saiba,? n[aã]o|ningu[eé]m|nenhuma coisa)[\s.!]*$/.test(norm(mensagem));
}
export function ehNaoSei(mensagem: string): boolean {
  const t = norm(mensagem);
  return ehNada(t) || /^(?:n[aã]o sei|sei l[aá]|n[aã]o fa[cç]o ideia|n[aã]o tenho ideia|n[aã]o lembro|n[aã]o consigo pensar em nada)(?:[\s,.!]+.{0,25})?$/.test(t);
}

/** "Sim" claro e curto. "Sim, mas..." ou uma dúvida devolvem false e ficam com a IA. */
export function lerSim(mensagem: string): boolean {
  const t = norm(mensagem).replace(/[\s.!,]+$/g, "");
  return /^(?:sim|s|ss|isso|isso mesmo|isso a[ií]|faz|faz sim|faz sentido|faz sentido sim|faz muito sentido|sim,? faz sentido|sim,? faz|pode ser|confirmo|confirmado|quero|quero sim|quero esse|quero esse caminho|quero seguir por esse|sim,? quero|vamos|vamos nessa|bora|ok|okay|fechado|claro|com certeza|combinado|certo|t[aá] certo|est[aá] certo|entendeu|entendeu sim|sim,? entendeu|entendeu certo|sim,? entendeu certo|certinho|tudo certo|sim,? tudo certo|n[aã]o,? (?:est[aá]|t[aá]) (?:certo|[oó]timo|bom)|nada a corrigir|n[aã]o,? nada a corrigir)$/.test(t);
}

// ===== Limpeza do que a IA escreve =====
/** Marcadores [[NOME]] ou [[NOME:valor]] escritos pela IA para o sistema. */
export function lerMarcas(saida: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const m of String(saida || "").matchAll(/\[\[\s*([A-Za-z_]+)\s*(?::\s*([^\]]*))?\]\]/g)) out[m[1].toUpperCase()] ??= (m[2] ?? "").trim().toLowerCase();
  return out;
}

/** Texto da IA pronto para a tela: sem marcadores, sem travessão, sem alternativas inventadas. */
export function limparFala(saida: string): string {
  return String(saida || "")
    .replace(/\[\[[^\]]*\]\]/g, "")
    .replace(/\[\[[^\]]*$/, "")
    .replace(/\s+[—–]\s+/g, ", ")
    .replace(/—/g, ", ")
    .split("\n")
    .filter((l) => !/^\s*(?:\*\*)?[a-h]\)\s/i.test(l))
    .join("\n")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim()
    .split("\n").map((l) => semNegritoSolto(l)).join("\n");
}

/** Texto sem nenhuma pergunta: usado quando a pergunta da mensagem é a do sistema. */
export function semPerguntas(texto: string): string {
  return texto.split("\n").map((linha) => {
    if (!linha.includes("?")) return linha;
    const frases = linha.match(/[^.!?]+[.!?]+|[^.!?]+$/g) ?? [];
    return frases.filter((f) => !f.trim().endsWith("?")).join("").replace(/\*\*\s*\*\*/g, "").trimEnd() || "\u0000";
  }).filter((l) => l !== "\u0000").join("\n").replace(/\n{3,}/g, "\n\n").trim();
}

/** Alternativa que a IA entendeu numa resposta por extenso: só vale letra que existe na pergunta. */
export function lerOpcaoDaIA(valor: string | undefined, opcoes: number, varias: boolean): string | null {
  const validas = LETRAS.slice(0, opcoes);
  let letras = [...new Set(String(valor ?? "").toLowerCase().split(/[^a-z]+/).filter(Boolean))];
  if (!letras.length || letras.some((l) => l.length !== 1 || !validas.includes(l))) return null;
  if (!varias) return letras.length === 1 ? letras[0] : null;
  const nenhuma = LETRAS[opcoes - 1];
  if (letras.length > 1) letras = letras.filter((l) => l !== nenhuma);
  return letras.sort().join(",");
}

/** Uma pergunta por mensagem: conserva a primeira pergunta da IA, descarta perguntas seguintes. */
export function umaPergunta(texto: string): string {
  const linhas = texto.split(/\n/);
  let viu = false;
  return linhas.map((linha) => {
    if (!linha.includes("?")) return linha;
    if (viu) return "";
    viu = true;
    const i = linha.indexOf("?");
    return linha.slice(0, i + 1);
  }).filter(Boolean).join("\n").trim();
}

const ELOGIO = /^(?:excelente|perfeit[oa]|adorei|amei|que legal|que lind[oa]|que incr[ií]vel|que maravilha|maravilh[oa]s?[oa]?|[oó]tim[oa]|incr[ií]vel|que bom|que [oó]timo|show|sensacional)\s*[!.,:]+\s*/i;

/** A frase de reação: um parágrafo, sem elogio de abertura e sem pergunta (a pergunta é do sistema). */
export function reacao(saida: string): string {
  let t = limparFala(saida).split(/\n\s*\n/)[0].trim();
  while (ELOGIO.test(t)) t = t.replace(ELOGIO, "");
  const frases = t.match(/[^.!?]+[.!?]+|[^.!?]+$/g) ?? [];
  t = frases.filter((f) => !f.trim().endsWith("?") && !/\b(?:caminho|trilha)\b/i.test(f)).join("").trim();
  if (t.length > 320) t = t.slice(0, 320).replace(/\s+\S*$/, "").replace(/[,;:]$/, "") + ".";
  if (!t || temPalavraProibida(t) || /\b(?:minutos?|perguntas? faltam|falta pouco|em \d+ (?:dias|meses))\b/i.test(t)) return "Anotado.";
  return t.charAt(0).toUpperCase() + t.slice(1);
}

const PROIBIDAS = /\b(?:r[aá]pid[oa]s?|rapidamente|f[aá]cil|f[aá]ceis|facilmente|sem esfor[cç]o|garantid[oa]s?)\b/i;
export const temPalavraProibida = (t: string) => PROIBIDAS.test(t);

const curto = (s: string | undefined, max = 600) => String(s ?? "").replace(/\s+/g, " ").trim().slice(0, max);

// ===== Pontuação a partir do estado =====
export function respostasParaPontuar(e: EstadoSofia): RespostasSofia {
  const r = e.respostas;
  const p8 = curto(r.P8);
  const assuntoHeuristica = p8.length >= 12 && !ehNaoSei(p8);
  return {
    P1: r.P1 as any, P2: r.P2 as any, P3: r.P3 as any, P4: r.P4 as any, P5: r.P5 as any, P6: r.P6 as any,
    P7: r.P7 as any, P9: r.P9 ? r.P9.split(",") : [], P10: r.P10 as any, P12: r.P12 as any,
    assuntoClaro: e.assuntoClaro ?? assuntoHeuristica,
    ideia: e.ideia ?? null,
    rejeita: e.rejeita ?? [],
  };
}

const nomeDe = (t: TrilhaSofia) => SOFIA_TRILHAS[t].nome;
const lista = (ts: TrilhaSofia[]) => ts.map((t) => `${t} = ${DESCRICAO_TRILHA[t]}`).join("; ");
const lerTrilhas = (v: string | undefined): TrilhaSofia[] => String(v ?? "").split(/[,\s]+/).filter(isTrilhaSofia);

// ===== Textos montados pelo sistema =====
export function textoResultado(e: EstadoSofia): string {
  const t = SOFIA_TRILHAS[e.trilha!];
  const r = e.resultado!;
  return [
    "Pronto, agora eu te conheço bem! 🌿",
    `**Seu caminho é: ${t.nome}**`,
    `**Onde você quer chegar:** ${r.onde}`,
    `**Seu primeiro produto ou serviço:** ${r.primeiro}`,
    `**Por que esse caminho:**\n${r.motivos.map((m) => `- ${m}`).join("\n")}`,
    `**O que esse caminho pede de você:** ${r.pede}`,
    `**Seu primeiro passo:** conversar com ${t.artigo} ${t.especialista}, que vai ${t.faz}.`,
    PERGUNTA_RESULTADO,
  ].join("\n\n");
}

export function textoConfirmacao(trilha: TrilhaSofia): string {
  const t = SOFIA_TRILHAS[trilha];
  return `Fechado! Agora você segue com ${t.artigo} **${t.especialista}**, que vai ${t.faz}. Tudo o que você me contou já vai junto com você.`;
}

/** Resumo salvo: entra no contexto de todas as especialistas seguintes. */
export function resumoSalvo(e: EstadoSofia): string {
  const r = e.respostas;
  const junta = (...p: (string | undefined)[]) => p.map((x) => curto(x)).filter(Boolean).join(". ") || "não informado";
  const habilidades = (r.P9 ? r.P9.split(",") : []).map((l) => opcao("P9", l)).filter(Boolean).join("; ");
  const trilha = e.trilha ? nomeDe(e.trilha) : "não definida";
  const escolhida = e.trilha && e.calculada && e.trilha !== e.calculada ? ` (escolhida por ela; a pontuação indicava ${nomeDe(e.calculada)})` : "";
  const fundo = [
    ...(e.b3?.qa ?? []).map((x) => `- ${curto(x.q, 200)} → ${curto(x.a, 500)}`),
    e.escolha ? `- Possibilidade que ela escolheu → ${curto(e.escolha, 500)}` : "",
    e.correcao ? `- Correção dela ao resumo → ${curto(e.correcao, 500)}` : "",
  ].filter(Boolean);
  return [
    `Trilha: ${trilha}${escolhida}`,
    `Segunda opção: ${e.segunda ? nomeDe(e.segunda) : "nenhuma"}`,
    `Onde quer chegar: ${junta(e.resultado?.onde)}`,
    `Primeiro produto ou serviço: ${junta(e.resultado?.primeiro)}`,
    `Ideia que ela trouxe: ${junta(opcao("P12", r.P12), r["P12.1"])}`,
    `Tempo: ${junta(opcao("P1", r.P1) ? `${opcao("P1", r.P1)} por semana` : "", opcao("P2", r.P2))}`,
    `Urgência: ${junta(opcao("P3", r.P3))}`,
    `Aparecer: ${junta(opcao("P4", r.P4))}`,
    `Venda por conversa: ${junta(opcao("P5", r.P5))}`,
    `Já tem: ${junta(opcao("P7", r.P7), r["P7.1"])}`,
    `Pedem ajuda em: ${junta(r.P8)}`,
    `Fácil pra ela: ${junta(r["P8.1"])}`,
    `Habilidades: ${habilidades || "não informado"}`,
    `Histórico no digital: ${junta(opcao("P10", r.P10), r["P10.1"])}`,
    `Não quer: ${junta(r.P11)}`,
    `Aprofundamento:\n${fundo.join("\n") || "- não informado"}`,
  ].join("\n");
}

// ===== O passo da conversa =====
export interface Saida { texto: string; estado: EstadoSofia; confirmar?: TrilhaSofia }
export type Plano =
  | ({ tipo: "direto" } & Saida)
  | { tipo: "modelo"; nota: string; concluir: (saidaDaIA: string) => Saida };

export interface Opcoes { aberturaMostrada?: boolean; ativas?: TrilhaSofia[] }

const SIS = "[INSTRUÇÃO DO SISTEMA, não mostre nem comente]";
const SO_REACAO = "escreva SÓ 1 frase curta reagindo ao conteúdo do que ela disse (sem elogio, sem pergunta, sem falar de tempo nem de quanto falta). O sistema acrescenta sozinho a próxima pergunta: não escreva pergunta nem alternativas.";

function iniciarBloco3(e: EstadoSofia, lead: string, ativas: TrilhaSofia[]): Saida {
  const res = pontuarSofia(respostasParaPontuar(e), ativas);
  if (!res.principal) {
    e.fase = "restricoes";
    return { estado: e, texto: `${lead}\n\nCom o que você não quer fazer, nenhum dos caminhos disponíveis ficou de pé. Qual restrição você toparia reconsiderar?` };
  }
  e.trilha = res.principal;
  e.segunda = res.segunda;
  e.calculada = res.principal;
  const prof = PROFUNDIDADE[e.respostas.P12] ? e.respostas.P12 : "a";
  const pergunta = PRIMEIRA_BLOCO_3[prof];
  e.b3 = { min: PROFUNDIDADE[prof].min, max: PROFUNDIDADE[prof].max, qa: [], pergunta };
  e.fase = "bloco3";
  return {
    estado: e,
    texto: [lead, `Pelas suas respostas, o caminho que está aparecendo é **${nomeDe(res.principal)}**. Antes de fechar, quero entender melhor uma coisa.`, `**${pergunta}**`].filter(Boolean).join("\n\n"),
  };
}

// Depois de registrar uma resposta: a próxima pergunta (texto fixo) ou a entrada no bloco 3.
function seguir(e: EstadoSofia, lead: string, ativas: TrilhaSofia[]): Saida {
  const prox = perguntaAberta(e);
  if (!prox) return iniciarBloco3(e, lead, ativas);
  const partes = [lead];
  if (prox.id === "P7") partes.push(TRANSICAO_BLOCO_2);
  partes.push(perguntaTexto(prox.id));
  return { estado: e, texto: partes.filter(Boolean).join("\n\n") };
}

// A primeira resposta registrada vale: uma pergunta já respondida nunca é regravada.
function registrar(e: EstadoSofia, id: string, valor: string) {
  if (e.respostas[id] == null) e.respostas[id] = valor;
  delete e.parcial[id];
}

function confirmar(e: EstadoSofia, trilha: TrilhaSofia): Saida {
  if (e.trilha && trilha !== e.trilha) e.segunda = e.trilha;
  e.trilha = trilha;
  e.fase = "confirmada";
  return { estado: e, texto: textoConfirmacao(trilha), confirmar: trilha };
}

function planoPergunta(e: EstadoSofia, mensagem: string, ativas: TrilhaSofia[]): Plano {
  const p = perguntaAberta(e)!;
  if (ehRetorno(mensagem)) return { tipo: "direto", estado: e, texto: `${RETOMADA}\n\n${perguntaTexto(p.id)}` };

  if (p.tipo === "alt" || p.tipo === "multi") {
    const n = p.opcoes!.length;
    const lido = p.tipo === "alt" ? lerLetra(mensagem, n) : lerLetras(mensagem, n)?.join(",") ?? null;
    const alternativas = p.opcoes!.map((o, i) => `${LETRAS[i]}) ${o}`).join(" | ");
    if (lido) {
      registrar(e, p.id, lido);
      const escolhida = lido.split(",").map((l) => opcao(p.id, l)).join("; ");
      return {
        tipo: "modelo",
        nota: `${SIS} Pergunta respondida: "${p.texto}". Ela escolheu: "${escolhida}". O sistema já registrou. Agora ${SO_REACAO}`,
        concluir: (saida) => seguir(e, reacao(saida), ativas),
      };
    }
    // Resposta por extenso: se der para entender a alternativa, registra e segue. Só pergunta de novo
    // quando é mesmo ambíguo, e com outras palavras. A letra que a IA devolve só vale se existir na pergunta.
    const varias = p.tipo === "multi";
    return {
      tipo: "modelo",
      nota:
        `${SIS} Pergunta em aberto: "${p.texto}" Alternativas: ${alternativas}. Ela respondeu por extenso, sem a letra. ` +
        `Se der para entender qual alternativa ela quis dizer${varias ? " (podem ser várias)" : ""}, aceite: escreva SÓ 1 frase curta reagindo ao que ela disse (sem elogio, sem pergunta) e termine com [[OPCAO:${varias ? "letras separadas por vírgula" : "letra"}]]. Escolha a alternativa mais próxima do que ela escreveu, mesmo que as palavras não sejam as mesmas. ` +
        `Só se a resposta ficar mesmo entre duas alternativas, ou não tiver relação com a pergunta, não escolha por ela: em até 2 frases, pergunte de novo com OUTRAS palavras, sem repetir o texto da pergunta, dizendo entre o que você ficou em dúvida, e termine com [[AMBIGUA]]. Se ela disse que não sabe, dê 2 ou 3 exemplos sem pressionar e termine com [[AMBIGUA]]. ` +
        `Não escreva a lista de alternativas: o sistema acrescenta.`,
      concluir: (saida) => {
        const m = lerMarcas(saida);
        const entendida = "AMBIGUA" in m ? null : lerOpcaoDaIA(m.OPCAO, n, varias);
        if (entendida) {
          registrar(e, p.id, entendida);
          return seguir(e, reacao(saida), ativas);
        }
        // Com a pergunta refeita pela IA, entram só as alternativas; sem ela, a pergunta fixa inteira.
        const fala = umaPergunta(limparFala(saida));
        if (fala && fala.includes("?") && !temPalavraProibida(fala)) return { estado: e, texto: `${fala}\n\n${opcoesTexto(p.id)}` };
        return { estado: e, texto: `${reacao(saida) || "Não consegui entender qual opção combina mais com você. Qual destas chega mais perto?"}\n\n${perguntaTexto(p.id)}` };
      },
    };
  }

  // Pergunta aberta
  const anterior = e.parcial[p.id];
  const valor = curto([anterior, mensagem].filter(Boolean).join(" | "), 1500);
  if (p.opcional && ehNaoSei(mensagem)) {
    registrar(e, p.id, "Nada");
    e.rejeita = e.rejeita ?? [];
    return { tipo: "direto", ...seguir(e, "Tudo bem, sem restrição então.", ativas) };
  }
  if (ehNaoSei(mensagem) && !e.ajuda[p.id]) {
    e.ajuda[p.id] = true;
    if (p.dica) return { tipo: "direto", estado: e, texto: p.dica };
    return {
      tipo: "modelo",
      nota: `${SIS} Pergunta aberta em aberto: "${p.texto}" Ela disse que não sabe. Ofereça 2 ou 3 exemplos curtos e variados do que poderia ser, sem pressionar, e convide ela a responder com o que vier. Não mude de pergunta.`,
      concluir: (saida) => ({ estado: e, texto: limparFala(saida) || "Pode ser algo bem simples do seu dia a dia. Me conta o que vier à cabeça." }),
    };
  }
  const podeExemplo = !e.ajuda[p.id] && !ehNaoSei(mensagem);
  const extras: string[] = [];
  if (p.id === "P8.1") extras.push("Termine também com [[ASSUNTO:sim]] se, juntando esta resposta com a anterior (em que pedem ajuda a ela), existe um assunto claro em que ela é procurada ou tem facilidade; senão [[ASSUNTO:nao]].");
  if (p.id === "P11") extras.push(`Termine também com [[REJEITA:códigos]]: os códigos, separados por vírgula, dos caminhos que o que ela NÃO quer inviabiliza de forma clara, ou [[REJEITA:nenhuma]]. Caminhos: ${lista(ORDEM_TRILHAS)}.`);
  if (p.id === "P12.1") extras.push(`Se ela não disse pra quem é, ou o público veio vago (ex.: "mulheres", "todo mundo"), o exemplo que você pede é o recorte: quem é, em que momento de vida, com qual problema. Ao registrar, termine também com [[IDEIA:código]]: o caminho em que a ideia dela se encaixa, ou [[IDEIA:nenhuma]]. Caminhos: ${lista(ORDEM_TRILHAS)}.`);
  return {
    tipo: "modelo",
    nota:
      `${SIS} Pergunta aberta em aberto: "${p.texto}" ` +
      (podeExemplo
        ? "Se a resposta estiver curta ou vaga demais pra ser útil, peça UM exemplo concreto, em 1 pergunta curta, e termine com [[PEDIR_EXEMPLO]]. Caso contrário, "
        : "Aceite a resposta como veio (o pedido de exemplo desta pergunta já foi usado): ") +
      `${SO_REACAO} Nesse caso termine com [[OK]]. ${extras.join(" ")}`,
    concluir: (saida) => {
      const m = lerMarcas(saida);
      if (podeExemplo && "PEDIR_EXEMPLO" in m) {
        e.ajuda[p.id] = true;
        e.parcial[p.id] = curto(mensagem, 700);
        return { estado: e, texto: umaPergunta(limparFala(saida)) || "Me dá um exemplo concreto disso?" };
      }
      registrar(e, p.id, valor);
      if (p.id === "P8.1" && m.ASSUNTO) e.assuntoClaro = m.ASSUNTO.startsWith("s");
      if (p.id === "P11") e.rejeita = lerTrilhas(m.REJEITA);
      if (p.id === "P12.1") e.ideia = lerTrilhas(m.IDEIA)[0] ?? null;
      return seguir(e, reacao(saida), ativas);
    },
  };
}

function resumoReserva(e: EstadoSofia): string {
  const r = e.respostas;
  return [
    "Pelo que você me contou:",
    `- Tempo: ${opcao("P1", r.P1).toLowerCase()} por semana.`,
    r.P8 ? `- Te pedem ajuda em: ${curto(r.P8, 200)}.` : "",
    r["P12.1"] ? `- Sua ideia: ${curto(r["P12.1"], 200)}.` : "",
    ...(e.b3?.qa ?? []).slice(-3).map((x) => `- ${curto(x.a, 200)}`),
  ].filter(Boolean).join("\n");
}

function planoBloco3(e: EstadoSofia, mensagem: string): Plano {
  const b = e.b3!;
  const trilha = e.trilha!;
  if (ehRetorno(mensagem)) return { tipo: "direto", estado: e, texto: `${RETOMADA}\n\n${b.pergunta}` };

  const paraResumo = (saida: string): Saida => {
    e.fase = "resumo";
    return { estado: e, texto: `${semPerguntas(limparFala(saida)) || resumoReserva(e)}\n\n${PERGUNTA_RESUMO}` };
  };
  const pedeResumo = "escreva um resumo curto do que você entendeu dela (de 4 a 6 linhas, com as palavras dela, sem elogio, sem perguntas e sem anunciar o resultado). O sistema acrescenta a pergunta de conferência.";

  if (b.etapa === "possibilidades") {
    e.escolha = curto(mensagem, 700);
    delete b.etapa;
    return { tipo: "modelo", nota: `${SIS} Ela respondeu às possibilidades que você apresentou. Agora ${pedeResumo}`, concluir: paraResumo };
  }

  const eraOferta = !!b.oferta;
  b.oferta = false;
  if (!eraOferta) b.qa.push({ q: curto(b.pergunta, 300), a: curto(mensagem, 700) });
  const n = b.qa.length;
  const prof = PROFUNDIDADE[e.respostas.P12] ? e.respostas.P12 : "a";
  const forcado = n >= b.max;
  const possibilidades = prof === "a";
  const fim = possibilidades
    ? "apresente de 3 a 5 possibilidades de primeiro produto ou serviço dentro do caminho, cada uma com público e formato, diga qual você acha mais sólida e por quê, e pergunte qual ela escolhe"
    : pedeResumo;
  const banco = BANCO_BLOCO_3[trilha].map((q) => `"${q}"`).join(" / ");
  const troca = e.segunda && !eraOferta && trilha === "canal_dark"
    ? ` Se ela disser que a constância desse caminho NÃO combina com o momento dela, diga em 1 frase que então o outro caminho que combina com ela é ${nomeDe(e.segunda)}, pergunte se ela prefere seguir por ele e termine com [[OFERTA_SEGUNDA]].`
    : "";
  const nota =
    `${SIS} BLOCO 3 (aprofundamento). Caminho definido pelo sistema: ${nomeDe(trilha)} (não mude). Ela acabou de responder a: "${curto(b.pergunta, 300)}". ` +
    `Profundidade: ${PROFUNDIDADE[prof].guia}. Perguntas deste caminho que você pode usar, uma por vez, com as suas palavras e sem repetir o que ela já respondeu: ${banco}. ` +
    (eraOferta && e.segunda ? `Você ofereceu trocar para ${nomeDe(e.segunda)}. Se ela aceitou a troca, escreva só 1 frase e termine com [[TROCAR]]. ` : "") +
    (forcado
      ? `O bloco terminou (o sistema contou ${n} perguntas): não faça outra pergunta de aprofundamento. Em 1 frase reaja ao que ela disse e ${fim}.`
      : `Escreva 1 frase de reação ao conteúdo (sem elogio) e UMA pergunta só. Se uma resposta sobre público vier vaga, a sua pergunta é o recorte: quem é, em que momento de vida, com qual problema.` +
        (n >= b.min ? ` Se você já tem o suficiente, em vez de perguntar ${fim}, e termine com [[FIM]].` : "") +
        troca);
  return {
    tipo: "modelo",
    nota,
    concluir: (saida) => {
      const m = lerMarcas(saida);
      const fala = umaPergunta(limparFala(saida));
      if (eraOferta && e.segunda && ("TROCAR" in m || lerSim(mensagem))) {
        const nova = e.segunda;
        e.segunda = trilha;
        e.trilha = nova;
        b.min = n + 1;
        b.max = n + 2;
        b.pergunta = BANCO_BLOCO_3[nova][0];
        return { estado: e, texto: `Combinado, então seguimos por **${nomeDe(nova)}**.\n\n**${b.pergunta}**` };
      }
      if (!forcado && troca && "OFERTA_SEGUNDA" in m && fala) {
        b.oferta = true;
        b.pergunta = fala;
        return { estado: e, texto: fala };
      }
      if (forcado || ("FIM" in m && n >= b.min)) {
        if (possibilidades && fala) {
          b.etapa = "possibilidades";
          b.pergunta = fala;
          return { estado: e, texto: fala };
        }
        return paraResumo(saida);
      }
      // A IA falhou ou não perguntou nada: entra a próxima pergunta do banco.
      const chave = (t: string) => t.toLowerCase().replace(/[^a-zà-ú0-9]+/g, " ").trim();
      const feitas = b.qa.map((x) => chave(x.q));
      const reserva = BANCO_BLOCO_3[trilha].find((q) => !feitas.includes(chave(q)))
        ?? ["Que desafio você superou que tem a ver com esse assunto?", "O que você estuda por curiosidade?", "O que é inegociável pra você nesse negócio?"]
          .find((q) => !feitas.includes(chave(q)))
        ?? "O que você quer que esse negócio represente na sua vida?";
      const perguntou = !!fala && fala.includes("?") && !feitas.includes(chave(fala));
      b.pergunta = perguntou ? fala : reserva;
      return { estado: e, texto: perguntou ? fala : [reacao(fala), `**${reserva}**`].filter(Boolean).join("\n\n") };
    },
  };
}

function campo(saida: string, nome: string): string {
  const m = String(saida || "").match(new RegExp(`^[ \\t>*_-]*${nome}[ \\t*_]*:[ \\t*_]*(.+)$`, "im"));
  return m ? limparFala(m[1]).replace(/^\(|\)$/g, "").trim() : "";
}

function planoResumo(e: EstadoSofia, mensagem: string, ativas: TrilhaSofia[]): Plano {
  if (!lerSim(mensagem)) e.correcao = curto(mensagem, 700);
  const t = SOFIA_TRILHAS[e.trilha!];
  return {
    tipo: "modelo",
    nota:
      `${SIS} Agora preencha os campos do RESULTADO. O sistema monta a mensagem: escreva SOMENTE estas 6 linhas, nesta ordem, sem saudação e sem mais nada:\n` +
      `ONDE: onde ela quer chegar, o negócio maior, em 1 frase\n` +
      `PRIMEIRO: o primeiro produto ou serviço dela, em 1 frase concreta. É o menor e mais direto que faz sentido dentro do caminho ${t.nome} e que cabe na rotina que ela contou. Se o que ela quer é grande demais, escolha o pedaço menor e diga em poucas palavras por que começar por ele. Fale de tamanho, nunca de velocidade nem de minutos. Exemplos de degrau: de mentoria de organização para planner de rotina semanal; de curso de amamentação para guia curto sobre a pega nos primeiros dias; de consultoria de finanças para planilha de controle mensal.\n` +
      `MOTIVO1: 1 frase, ligada a uma resposta dela\nMOTIVO2: idem, outra resposta\nMOTIVO3: idem, outra resposta\n` +
      `PEDE: 1 frase sobre o esforço que esse caminho pede dela, sem prazo e sem promessa\n` +
      `Caminho definido pelo sistema: ${t.nome} (não troque).` +
      (e.correcao ? ` Ela corrigiu ou completou o seu resumo agora: leve isso em conta.` : "") +
      `\nO que ela respondeu:\n${resumoSalvo(e)}`,
    concluir: (saida) => {
      const reserva = pontuarSofia(respostasParaPontuar(e), ativas).motivos[e.trilha!].map((m) => m.texto);
      const motivos = [campo(saida, "MOTIVO ?1"), campo(saida, "MOTIVO ?2"), campo(saida, "MOTIVO ?3")].filter(Boolean);
      for (const m of reserva) if (motivos.length < 3 && !motivos.includes(m)) motivos.push(m);
      const pede = campo(saida, "PEDE");
      for (const id of ["P1", "P4", "P5", "P3", "P6"]) {
        if (motivos.length < 3 && e.respostas[id]) motivos.push(`Na sua rotina, você contou: ${opcao(id, e.respostas[id]).toLowerCase()}. Isso foi levado em conta pra indicar esse caminho.`);
      }
      e.resultado = {
        onde: campo(saida, "ONDE") || `Um negócio seu em ${t.nome}, do tamanho que a sua rotina permite.`,
        primeiro: campo(saida, "PRIMEIRO") || `O menor passo dentro de ${t.nome}: ${t.artigo} ${t.especialista} fecha isso com você na primeira conversa.`,
        motivos: motivos.slice(0, 3),
        pede: pede && !temPalavraProibida(pede) ? pede : t.pede,
      };
      e.fase = "resultado";
      return { estado: e, texto: textoResultado(e) };
    },
  };
}

function planoResultado(e: EstadoSofia, mensagem: string, ativas: TrilhaSofia[]): Plano {
  const atual = e.trilha!;
  const segunda = e.segunda && ativas.includes(e.segunda) && e.segunda !== atual ? e.segunda : null;
  if (lerSim(mensagem)) return { tipo: "direto", ...confirmar(e, e.segundaMostrada && segunda ? segunda : atual) };

  const pergunta = e.segundaMostrada && segunda ? `Quer seguir por **${nomeDe(segunda)}**?` : PERGUNTA_RESULTADO;
  return {
    tipo: "modelo",
    nota:
      `${SIS} O resultado já foi mostrado. Caminho indicado: ${atual} (${nomeDe(atual)}).` +
      (segunda ? ` Outro caminho que combina: ${segunda} (${nomeDe(segunda)})${e.segundaMostrada ? ", já apresentado a ela" : ", ainda NÃO apresentado"}.` : "") +
      ` Caminhos que ela pode escolher: ${ativas.map((t) => `${t} (${nomeDe(t)})`).join(", ")}. Ela não respondeu com um sim simples. Escolha UMA saída:\n` +
      `1) Ela escolheu claramente um caminho (o indicado, o outro, ou qualquer um da lista): aceite sem insistir. Escreva só as linhas "ONDE: ..." e "PRIMEIRO: ..." ajustadas a esse caminho e termine com [[ESCOLHA:código]].\n` +
      (segunda && !e.segundaMostrada ? `2) Ela não gostou do caminho indicado ou ficou em dúvida: termine com [[SEGUNDA]] e não escreva mais nada (o sistema apresenta o outro caminho).\n` : "") +
      `3) Outra coisa (pergunta, comentário): responda em até 3 frases, sem prometer nada, e termine com [[DUVIDA]]. Se ela insistir em algo que você acha fraco, respeite e diga em 1 frase que discorda e por quê.`,
    concluir: (saida) => {
      const m = lerMarcas(saida);
      const escolhida = lerTrilhas(m.ESCOLHA).find((t) => ativas.includes(t));
      if (escolhida) {
        if (escolhida !== atual && e.resultado) {
          e.resultado.onde = campo(saida, "ONDE") || e.resultado.onde;
          e.resultado.primeiro = campo(saida, "PRIMEIRO") || `A definir com ${SOFIA_TRILHAS[escolhida].artigo} ${SOFIA_TRILHAS[escolhida].especialista}, dentro de ${nomeDe(escolhida)}.`;
        }
        return confirmar(e, escolhida);
      }
      if ("SEGUNDA" in m && segunda && !e.segundaMostrada) {
        e.segundaMostrada = true;
        const motivo = pontuarSofia(respostasParaPontuar(e), ativas).motivos[segunda][0]?.texto ?? "Ele também combina com o que você me contou.";
        const porque = (motivo.charAt(0).toLowerCase() + motivo.slice(1)).replace(/\.$/, "");
        return { estado: e, texto: `Entendi. O outro caminho que combina com você é **${nomeDe(segunda)}**, porque ${porque}.\n\nQuer seguir por **${nomeDe(segunda)}**?` };
      }
      const fala = limparFala(saida.replace(/^[ \t>*_-]*(?:ONDE|PRIMEIRO)[ \t*_]*:.*$/gim, "")) || "Me conta o que te deixou em dúvida.";
      // Uma pergunta por mensagem: a do sistema.
      const semOutra = semPerguntas(fala.replace(pergunta, "")) || "Entendi a sua dúvida.";
      return { estado: e, texto: `${semOutra}\n\n${pergunta}` };
    },
  };
}

/**
 * O que acontece com a mensagem da aluna, a partir do estado salvo.
 * "direto": o sistema responde sozinho. "modelo": a IA escreve o que a nota pede e `concluir`
 * devolve o texto final e o novo estado (com a IA em silêncio, a conversa segue do mesmo jeito).
 */
export function planejar(estadoSalvo: EstadoSofia | null | undefined, mensagem: string, opcoes: Opcoes = {}): Plano {
  const e = estadoSalvo && estadoSalvo.v === 2 ? clone(estadoSalvo) : novoEstado();
  const ativas = opcoes.ativas ?? trilhasAtivas();

  if (e.fase === "abertura") {
    if (opcoes.aberturaMostrada === false) return { tipo: "direto", estado: e, texto: SOFIA_ABERTURA };
    if (/^(?:n[aã]o|agora n[aã]o|depois|mais tarde|hoje n[aã]o)\b/.test(norm(mensagem)) && norm(mensagem).length < 40) {
      return { tipo: "direto", estado: e, texto: "Tudo bem. Quando quiser, é só voltar e me chamar que a gente começa." };
    }
    e.fase = "perguntas";
    return { tipo: "direto", estado: e, texto: `Então vamos. 🌿\n\n${perguntaTexto("P1")}` };
  }
  if (e.fase === "perguntas") {
    if (!perguntaAberta(e)) return { tipo: "direto", ...iniciarBloco3(e, "", ativas) };
    return planoPergunta(e, mensagem, ativas);
  }
  if (e.fase === "restricoes") return {
    tipo: "modelo",
    nota: `${SIS} Nenhum caminho disponível restou por causa das restrições da P11. A aluna está reconsiderando uma restrição. Não mude respostas registradas. Se ela liberou claramente um caminho, escreva só 1 frase de reação e [[LIBERAR:código]]. Códigos disponíveis: ${lista(ativas)}. Caso contrário explique em até 2 frases e convide a reconsiderar, sem pressão.`,
    concluir: (saida) => {
      const libera = lerTrilhas(lerMarcas(saida).LIBERAR).filter((t) => ativas.includes(t));
      if (libera.length) {
        e.rejeita = (e.rejeita ?? []).filter((t) => !libera.includes(t));
        return iniciarBloco3(e, reacao(saida), ativas);
      }
      return { estado: e, texto: limparFala(saida) || "Sem reconsiderar uma restrição, eu não tenho um caminho disponível pra indicar. Você pode pensar e voltar depois." };
    },
  };
  if (e.fase === "bloco3" && e.b3 && e.trilha) return planoBloco3(e, mensagem);
  if (e.fase === "resumo" && e.trilha) return planoResumo(e, mensagem, ativas);
  if (e.fase === "resultado" && e.trilha && e.resultado) return planoResultado(e, mensagem, ativas);
  if (e.fase === "confirmada" && e.trilha) {
    const t = SOFIA_TRILHAS[e.trilha];
    return {
      tipo: "modelo",
      nota: `${SIS} O diagnóstico terminou e o caminho (${t.nome}) está confirmado. Não refaça perguntas do diagnóstico e não mude o caminho. Responda em até 3 frases e lembre que o próximo passo é com ${t.artigo} ${t.especialista}.`,
      concluir: (saida) => ({ estado: e, texto: limparFala(saida) || `O seu próximo passo é com ${t.artigo} ${t.especialista}.` }),
    };
  }
  // Estado incoerente: recomeça da pergunta em aberto, sem perder o que já foi registrado.
  e.fase = "perguntas";
  const p = perguntaAberta(e);
  return p ? { tipo: "direto", estado: e, texto: `${RETOMADA}\n\n${perguntaTexto(p.id)}` } : { tipo: "direto", ...iniciarBloco3(e, "", ativas) };
}

/** Texto para retomar: só a pergunta em aberto. */
export function perguntaEmAberto(e: EstadoSofia): string | null {
  if (e.fase === "perguntas") { const p = perguntaAberta(e); return p ? perguntaTexto(p.id) : null; }
  if (e.fase === "bloco3") return e.b3?.pergunta ?? null;
  return null;
}
