// Regras puras (sem imports do Deno) dos marcadores internos da Sofia.

export type SofiaAnswer = "a" | "b" | "c";

// Lê as respostas registradas nos marcadores [[Q1:a]] ... [[Q6:c]]. Vale o primeiro registro de
// cada pergunta: um marcador repetido mais adiante não troca uma resposta já dada.
export function parseSofiaAnswers(text: string): Record<number, SofiaAnswer> {
  const out: Record<number, SofiaAnswer> = {};
  const re = /\[\[\s*Q([1-6])\s*:\s*([abc])\s*\]\]/gi;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text)) !== null) out[Number(m[1])] ??= m[2].toLowerCase() as SofiaAnswer;
  return out;
}

export function sofiaAnswersComplete(r: Record<number, SofiaAnswer>): boolean {
  return [1, 2, 3, 4, 5, 6].every((q) => !!r[q]);
}

// Só os marcadores de resposta de um texto, para guardar no histórico sem o resto.
export function sofiaAnswerTags(text: string): string {
  return (text.match(/\[\[\s*Q[1-6]\s*:\s*[abc]\s*\]\]/gi) || []).join("\n");
}

// Tira os marcadores [[...]] do texto transmitido à tela, mesmo quando "[[" ou "]]"
// chegam partidos entre dois trechos. A resposta bruta, com marcadores, segue para o banco.
export class TagStreamFilter {
  private pending = "";
  private inTag = false;

  push(chunk: string): string {
    let text = this.pending + chunk;
    this.pending = "";
    let output = "";
    while (text.length > 0) {
      if (this.inTag) {
        const closeIdx = text.indexOf("]]");
        if (closeIdx !== -1) {
          text = text.slice(closeIdx + 2);
          this.inTag = false;
        } else {
          // guarda só o último "]" possível; o resto do marcador é descartado
          this.pending = text.endsWith("]") ? "]" : "";
          return output;
        }
      } else {
        const openIdx = text.indexOf("[[");
        if (openIdx !== -1) {
          output += text.slice(0, openIdx);
          text = text.slice(openIdx + 2);
          this.inTag = true;
        } else if (text.endsWith("[")) {
          // pode ser o começo de "[[": segura até chegar o próximo trecho
          output += text.slice(0, -1);
          this.pending = "[";
          return output;
        } else {
          output += text;
          return output;
        }
      }
    }
    return output;
  }

  flush(): string {
    const text = this.inTag ? "" : this.pending;
    this.pending = "";
    this.inTag = false;
    return text;
  }
}

// ===== Em qual pergunta a Sofia está =====
// A posição no diagnóstico é decidida aqui, pelos marcadores já salvos, e não pela leitura
// que o modelo faz da conversa: duas respostas seguidas com a mesma letra o confundiam.

// A pergunta em aberto: a primeira das seis que ainda não tem resposta registrada.
export function sofiaOpenQuestion(answers: Record<number, SofiaAnswer>): number | null {
  for (let q = 1; q <= 6; q++) if (!answers[q]) return q;
  return null;
}

// Lê a alternativa quando a aluna responde com a letra: "A", "a", "b)", "(c)", "A, tenho sim",
// "letra b", "opção C". Um "a" solto no começo de uma frase ("a gente não tem tempo") é artigo,
// não resposta, e devolve null para o modelo interpretar o texto.
export function readSofiaLetter(message: string): SofiaAnswer | null {
  const t = String(message || "").trim().toLowerCase();
  if (!t) return null;
  const named = t.match(/^(?:(?:é|e|acho que|seria|a|na|minha resposta(?: é)?)\s+)?(?:letra|op[cç][aã]o|alternativa|resposta)\s*:?\s*\(?([abc])\)?(?![a-zà-ú0-9])/);
  if (named) return named[1] as SofiaAnswer;
  const alone = t.match(/^\(?([abc])\)?[\s.!]*$/);
  if (alone) return alone[1] as SofiaAnswer;
  const marked = t.match(/^(?:\(([abc])\)|([abc])\s*[).,:;–-])(?![a-zà-ú0-9])/);
  if (marked) return (marked[1] || marked[2]) as SofiaAnswer;
  const spaced = t.match(/^([bc])\s+\S/);
  if (spaced) return spaced[1] as SofiaAnswer;
  return null;
}

export type SofiaTurn = { question: number; letter: SofiaAnswer | null; note: string };

// O estado desta rodada, entregue ao modelo junto com a mensagem da aluna.
export function sofiaTurn(answers: Record<number, SofiaAnswer>, message: string): SofiaTurn | null {
  const question = sofiaOpenQuestion(answers);
  if (!question) return null;
  const letter = readSofiaLetter(message);
  const done = [1, 2, 3, 4, 5, 6].filter((q) => answers[q]).map((q) => `${q}:${answers[q]}`).join(", ") || "nenhuma";
  const next = question < 6 ? question + 1 : null;
  const head = `ESTADO DO DIAGNÓSTICO (calculado pelo sistema, vale acima da sua leitura da conversa): respostas já registradas: ${done}. A pergunta em aberto é a ${question}.`;
  const never = " Nunca refaça uma pergunta já registrada.";
  if (letter) {
    return {
      question,
      letter,
      note:
        `${head} A mensagem da aluna é a alternativa "${letter}" da pergunta ${question}, e o sistema já registrou essa resposta. ` +
        `Reaja em uma frase ao conteúdo dessa alternativa da pergunta ${question}` +
        (next ? ` e faça agora a pergunta ${next}, com as três alternativas. Não repita a pergunta ${question}.` : ". Não faça outra pergunta.") +
        never +
        ` Termine com [[Q${question}:${letter}]].`,
    };
  }
  return {
    question,
    letter: null,
    note:
      `${head} Se a mensagem da aluna responde à pergunta ${question}, escolha a alternativa mais próxima, termine com [[Q${question}:letra]] ` +
      (next ? `e faça a pergunta ${next}, com as três alternativas.` : "e não faça outra pergunta.") +
      ` Se não responde, responda em uma frase e refaça só a pergunta ${question}, sem marcador.` +
      never,
  };
}

// Acerta os marcadores de resposta do texto que vai para o banco: sobra só o da pergunta em
// aberto. Com a letra lida da mensagem, vale ela; sem letra, vale o que o modelo marcou para
// essa pergunta. Marcadores de outras perguntas (repetidos ou adiantados) saem.
export function fixSofiaTags(text: string, question: number, letter: SofiaAnswer | null): string {
  const chosen = letter ?? parseSofiaAnswers(text)[question] ?? null;
  const body = text.replace(/[ \t]*\[\[\s*Q[1-6]\s*:\s*[abc]\s*\]\][ \t]*/gi, "").replace(/\n{3,}/g, "\n\n").trimEnd();
  return chosen ? `${body}\n\n[[Q${question}:${chosen}]]` : body;
}

// Tira todos os marcadores de resposta de um texto: depois das seis respostas registradas,
// nada que o modelo escreva pode registrar ou trocar uma resposta.
export function stripSofiaAnswerTags(text: string): string {
  return text.replace(/[ \t]*\[\[\s*Q[1-6]\s*:\s*[abc]\s*\]\][ \t]*/gi, "").replace(/\n{3,}/g, "\n\n").trimEnd();
}

// ===== A pergunta que aparece na tela é a que o sistema espera =====
// Texto das seis perguntas, igual ao das instruções da Sofia. Serve para conferir a resposta do
// modelo e, se ele repetir, pular ou trocar a pergunta, mostrar a pergunta certa no lugar.
// `extra` são outras redações das alternativas (a abertura mostra a pergunta 1 com outras palavras).
export const SOFIA_QUESTIONS: { stem: string; options: [string, string, string]; extra?: string[] }[] = [
  {
    stem: "Existe alguma coisa que as pessoas já procuram você pra pedir ajuda?",
    options: ["Sim, tem um assunto que sempre me perguntam", "Mais ou menos, mas não sei se vira produto", "Não, hoje eu não tenho nada pra ensinar"],
    extra: ["Sim, tenho um assunto claro", "Mais ou menos, tenho alguma bagagem", "Não, não tenho nada assim ainda"],
  },
  {
    stem: "E aparecer em vídeo, como você se sente?",
    options: ["Tranquila, apareço de rosto e falo normal", "Só se for a mão, a voz ou o produto. Rosto não.", "Não quero aparecer de jeito nenhum"],
  },
  {
    stem: "Sendo honesta: quanto tempo por dia você tem de verdade?",
    options: ["Menos de 30 minutos, e é picado", "Entre 30 minutos e 1 hora", "Mais de 1 hora, consigo um bloco"],
  },
  {
    stem: "Você prefere criar uma coisa sua do zero ou trabalhar com algo que já existe?",
    options: ["Criar uma coisa minha", "Trabalhar com o que já existe e está pronto", "Fazer trabalho pra outras pessoas, com prazo e entrega"],
  },
  {
    stem: "Como você é com coisa que demora pra dar resultado?",
    options: ["Sou constante, faço mesmo sem ver retorno ainda", "Depende do dia", "Preciso ver resposta rápido ou eu desanimo"],
  },
  {
    stem: "E conversar com gente pra vender, no WhatsApp ou no direct?",
    options: ["Consigo, é só destravar a vergonha", "Prefiro conversa profissional: proposta, e-mail, orçamento", "Prefiro não falar com ninguém"],
  },
];

const plain = (s: string) =>
  s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

export function sofiaQuestionText(n: number): string {
  const q = SOFIA_QUESTIONS[n - 1];
  return `**${q.stem}**\n\na) ${q.options[0]}\nb) ${q.options[1]}\nc) ${q.options[2]}`;
}

// Quais das seis perguntas um texto faz: conta a pergunta quando aparecem pelo menos duas das
// suas alternativas.
export function sofiaAskedQuestions(text: string): number[] {
  const hay = ` ${plain(text)} `;
  const out: number[] = [];
  SOFIA_QUESTIONS.forEach((q, i) => {
    const hits = (list: string[]) => list.filter((o) => hay.includes(` ${plain(o)} `)).length;
    if (hits(q.options) >= 2 || hits(q.extra ?? []) >= 2) out.push(i + 1);
  });
  return out;
}

// Confere a resposta do modelo durante as perguntas (texto já com os marcadores acertados por
// fixSofiaTags). Resposta registrada: a mensagem tem de fazer a pergunta seguinte. Não
// registrada: tem de refazer a mesma. Se o modelo repetiu, pulou ou trocou a pergunta, fica a
// reação dele e entra a pergunta certa, com o texto fixo.
export function ensureSofiaQuestion(text: string, question: number): string {
  const registered = !!parseSofiaAnswers(text)[question];
  const expected = registered ? question + 1 : question;
  if (expected > 6) return text;
  const tags = sofiaAnswerTags(text);
  const body = stripSofiaAnswerTags(text);
  const asked = sofiaAskedQuestions(body);
  if (asked.length === 1 && asked[0] === expected) return text;
  let lead: string;
  if (asked.length === 0) {
    lead = body.trim(); // não fez pergunta nenhuma: a certa entra depois do que ele disse
  } else {
    const first = body.split(/\n\s*\n/)[0].trim();
    const usable = first && first.length <= 240 && !first.includes("?") && sofiaAskedQuestions(first).length === 0 && !/^[abc]\)/im.test(first);
    lead = usable ? first : registered ? "Anotado." : "Não consegui encaixar sua resposta em uma das opções. Pode responder com a letra?";
  }
  return [lead, sofiaQuestionText(expected), tags].filter(Boolean).join("\n\n");
}
