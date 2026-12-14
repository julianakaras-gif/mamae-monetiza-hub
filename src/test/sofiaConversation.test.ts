import { describe, expect, it } from "vitest";
import { ensureSofiaQuestion, fixSofiaTags, parseSofiaAnswers, sofiaAskedQuestions, sofiaQuestionText, sofiaOpenQuestion, sofiaTurn, stripSofiaAnswerTags, type SofiaAnswer } from "../../supabase/functions/_shared/sofia";
import { calcularTrilhaSofia, readSofiaYes, sofiaConfirmReply, sofiaDirectReply, sofiaReveal, sofiaRevealed } from "../../supabase/functions/_shared/sofia-trilha";

type Msg = { role: "user" | "assistant"; content: string };
const NOMES = { pp: "Produto Próprio", af: "Afiliação", ugc: "UGC", dk: "Canal Dark" } as const;

// Um passo do servidor, igual ao da função chat, com um modelo "teimoso" no lugar do de verdade:
// ele sempre marca a pergunta errada e ainda repete um marcador antigo. O que vale é o sistema.
function serverStep(history: Msg[], message: string) {
  const raw = history.map((m) => m.content).join("\n");
  const answers = parseSofiaAnswers(raw);
  const open = sofiaOpenQuestion(answers);
  const direct =
    sofiaDirectReply(answers, message, sofiaRevealed(history)) ??
    (open === null ? sofiaConfirmReply(history, message) : null);
  let reply: string;
  if (direct) {
    reply = direct;
  } else {
    const turn = sofiaTurn(answers, message);
    // o modelo teimoso repete a pergunta que acabou de ser respondida
    const model = `Entendi.\n\n${open ? sofiaQuestionText(open) : "Posso explicar a Afiliação."}\n\n[[Q1:b]] [[Q5:c]]`;
    reply = turn ? ensureSofiaQuestion(fixSofiaTags(model, turn.question, turn.letter), turn.question) : stripSofiaAnswerTags(model);
  }
  history.push({ role: "user", content: message }, { role: "assistant", content: reply });
  return { open, reply, usedModel: !direct };
}

function runConversation(letters: string[]) {
  const history: Msg[] = [{ role: "assistant", content: "Oi! Eu sou a Sofia. Pergunta 1?" }];
  const steps = letters.map((l) => serverStep(history, l));
  return { history, steps };
}

describe("Sofia: conversa inteira de 6 perguntas só com letras", () => {
  const cases: string[][] = [
    ["A", "A", "C", "C", "B", "C"], // a conversa da Ju de 14/12
    ["A", "A", "A", "A", "A", "A"],
    ["C", "C", "C", "C", "C", "C"],
    ["b", "b", "c", "a", "a", "c"],
    ["a)", "(b)", "C.", "letra a", "opção B", "c"],
  ];

  for (const letters of cases) {
    it(`${letters.join(" ")}: nenhuma pergunta repetida e trilha revelada na 6ª`, () => {
      const { history, steps } = runConversation(letters);

      // cada resposta foi para a pergunta seguinte, sem repetir nenhuma
      expect(steps.map((s) => s.open)).toEqual([1, 2, 3, 4, 5, 6]);

      // cada letra ficou registrada na própria pergunta
      const expected = Object.fromEntries(letters.map((l, i) => [i + 1, l.toLowerCase().match(/[abc](?![a-z])/g)!.pop()]));
      const saved = parseSofiaAnswers(history.map((m) => m.content).join("\n"));
      expect(saved).toEqual(expected);

      // as cinco primeiras passam pelo modelo; nenhuma revela nada
      for (const [i, s] of steps.slice(0, 5).entries()) {
        expect(s.usedModel).toBe(true);
        // a mensagem que vai para a tela faz só a pergunta seguinte, nunca a que já foi respondida
        expect(sofiaAskedQuestions(s.reply)).toEqual([i + 2]);
        expect(s.reply.startsWith("Entendi.")).toBe(true);
        expect(s.reply).not.toContain("[[RESULTADO:");
      }

      // a sexta é respondida pelo sistema: registra e revela na mesma mensagem
      const last = steps[5];
      const { trilha } = calcularTrilhaSofia(saved as Record<number, SofiaAnswer>);
      expect(last.usedModel).toBe(false);
      expect(last.reply.startsWith(`[[Q6:${expected[6]}]]`)).toBe(true);
      expect(last.reply).toContain(`**${NOMES[trilha as keyof typeof NOMES]}**`);
      expect(last.reply).toContain(`[[RESULTADO:${trilha}]]`);
      expect(last.reply).toContain("faz sentido pra você");
      expect(last.reply).not.toMatch(/^\s*a\)/m); // nenhuma pergunta com alternativas de novo
      expect(last.reply).not.toContain("—");
    });
  }

  it("as respostas da Ju (A A C C B C) dão Produto Próprio", () => {
    const { steps } = runConversation(["A", "A", "C", "C", "B", "C"]);
    expect(steps[5].reply).toContain("**Produto Próprio**");
  });

  it("depois da revelação o sistema não revela de novo e o modelo não troca respostas", () => {
    const { history } = runConversation(["A", "A", "C", "C", "B", "C"]);
    const before = parseSofiaAnswers(history.map((m) => m.content).join("\n"));
    const s = serverStep(history, "Quero entender melhor a Afiliação");
    expect(s.usedModel).toBe(true);
    expect(s.reply).not.toContain("[[Q");
    expect(parseSofiaAnswers(history.map((m) => m.content).join("\n"))).toEqual(before);
  });

  it("sexta resposta em texto fica com o modelo para escolher a alternativa", () => {
    const five = { 1: "a", 2: "a", 3: "c", 4: "c", 5: "b" } as Record<number, SofiaAnswer>;
    expect(sofiaDirectReply(five, "não gosto muito de falar com ninguém", false)).toBeNull();
    // registrada a alternativa, a revelação do sistema vem na mesma mensagem
    expect(sofiaReveal({ ...five, 6: "c" })).toContain("[[RESULTADO:pp]]");
  });

  it("um marcador repetido mais adiante não troca a resposta já registrada", () => {
    expect(parseSofiaAnswers("[[Q5:b]] ... [[Q6:c]] ... [[Q5:c]]")).toEqual({ 5: "b", 6: "c" });
  });

  it("conversa que travou com as seis registradas e sem revelação: a próxima mensagem revela", () => {
    const { history } = runConversation(["A", "A", "C", "C", "B"]);
    history.push(
      { role: "user", content: "C" },
      { role: "assistant", content: "[[Q6:c]]\n\nAinda falta uma pergunta antes do resultado.\n\na) ...\n\n[[Q5:c]]" },
    );
    expect(sofiaRevealed(history)).toBe(false);
    const s = serverStep(history, "C");
    expect(s.usedModel).toBe(false);
    expect(s.reply).toContain("[[RESULTADO:pp]]");
    expect(sofiaRevealed(history)).toBe(true);
  });

  it("conversa antiga, revelada pelo modelo sem o marcador novo, não é revelada de novo", () => {
    const { history } = runConversation(["A", "A", "C", "C", "B"]);
    history.push({ role: "user", content: "C" }, { role: "assistant", content: "[[Q6:c]]\n\nA trilha que combina com você é UGC." });
    expect(sofiaRevealed(history)).toBe(true);
  });

  it("resposta do modelo que já faz a pergunta certa fica como ele escreveu", () => {
    const ok = `Certo.\n\n${sofiaQuestionText(3)}\n\n[[Q2:a]]`;
    expect(ensureSofiaQuestion(ok, 2)).toBe(ok);
  });

  it("resposta em texto não registrada: a tela refaz a mesma pergunta, não a seguinte", () => {
    const out = ensureSofiaQuestion(`Entendi o seu ponto.\n\n${sofiaQuestionText(4)}`, 3);
    expect(sofiaAskedQuestions(out)).toEqual([3]);
    const noQuestion = ensureSofiaQuestion("Isso é dos próximos robôs.", 3);
    expect(noQuestion.startsWith("Isso é dos próximos robôs.")).toBe(true);
    expect(sofiaAskedQuestions(noQuestion)).toEqual([3]);
  });

  it("a abertura conta como pergunta 1", () => {
    expect(sofiaAskedQuestions("a) Sim, tenho um assunto claro\nb) Mais ou menos, tenho alguma bagagem\nc) Não, não tenho nada assim ainda")).toEqual([1]);
  });

  it('"sim" logo depois da revelação: o sistema confirma a trilha revelada e indica o primeiro robô', () => {
    const { history } = runConversation(["A", "A", "C", "C", "B", "C"]);
    for (const yes of ["Sim", "sim!", "Faz sentido", "quero essa", "ok"]) expect(readSofiaYes(yes)).toBe(true);
    for (const no of ["sim, mas quero entender a Afiliação", "não", "qual a diferença?", "prefiro UGC"]) expect(readSofiaYes(no)).toBe(false);
    const s = serverStep(history, "Sim");
    expect(s.usedModel).toBe(false);
    expect(s.reply).toContain("[[TRILHA_CONFIRMADA:pp]]");
    expect(s.reply).toContain("a **Clara**");
  });

  it('"sim" depois de uma conversa sobre outra trilha fica com o modelo', () => {
    const { history } = runConversation(["A", "A", "C", "C", "B", "C"]);
    serverStep(history, "Quero entender melhor a Afiliação");
    expect(serverStep(history, "Sim").usedModel).toBe(true);
  });
});

