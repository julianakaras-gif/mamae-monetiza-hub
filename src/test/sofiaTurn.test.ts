import { describe, expect, it } from "vitest";
import {
  fixSofiaTags,
  parseSofiaAnswers,
  readSofiaLetter,
  sofiaOpenQuestion,
  sofiaTurn,
  type SofiaAnswer,
} from "../../supabase/functions/_shared/sofia";

const answered = (n: number): Record<number, SofiaAnswer> =>
  Object.fromEntries(Array.from({ length: n }, (_, i) => [i + 1, "a"])) as Record<number, SofiaAnswer>;

describe("Sofia sabe em qual pergunta está", () => {
  it("a pergunta em aberto é a primeira sem resposta registrada", () => {
    expect(sofiaOpenQuestion({})).toBe(1);
    expect(sofiaOpenQuestion({ 1: "a" })).toBe(2);
    expect(sofiaOpenQuestion({ 1: "a", 3: "b" })).toBe(2);
    expect(sofiaOpenQuestion(answered(6))).toBeNull();
  });

  for (let q = 1; q <= 6; q++) {
    const before = answered(q - 1);
    const next = q < 6 ? q + 1 : null;

    it(`pergunta ${q}: resposta só com a letra vale para a pergunta ${q}`, () => {
      const t = sofiaTurn(before, "A")!;
      expect(t.question).toBe(q);
      expect(t.letter).toBe("a");
      expect(t.note).toContain(`[[Q${q}:a]]`);
      if (next) {
        expect(t.note).toContain(`faça agora a pergunta ${next}`);
        expect(t.note).toContain(`Não repita a pergunta ${q}`);
      } else {
        expect(t.note).toContain("Não faça outra pergunta");
      }
    });

    it(`pergunta ${q}: letra minúscula`, () => {
      const t = sofiaTurn(before, "b")!;
      expect([t.question, t.letter]).toEqual([q, "b"]);
      expect(t.note).toContain(`[[Q${q}:b]]`);
    });

    it(`pergunta ${q}: letra com texto`, () => {
      for (const [msg, letter] of [
        ["C) prefiro assim mesmo", "c"],
        ["a, é o meu caso", "a"],
        ["letra b", "b"],
        ["b acho que é isso", "b"],
      ] as const) {
        const t = sofiaTurn(before, msg)!;
        expect([t.question, t.letter]).toEqual([q, letter]);
      }
    });

    it(`pergunta ${q}: o registro salvo é o da pergunta ${q}, mesmo se o modelo marcar outra`, () => {
      const wrong = q === 1 ? 2 : q - 1;
      const saved = fixSofiaTags(`Certo.\n\nPróxima pergunta.\n\n[[Q${wrong}:c]]`, q, "a");
      expect(saved).toBe(`Certo.\n\nPróxima pergunta.\n\n[[Q${q}:a]]`);
      expect(sofiaOpenQuestion({ ...before, ...parseSofiaAnswers(saved) })).toBe(next);
    });
  }

  it("a conversa real: 'A' na 1ª e 'A' de novo na 2ª avançam para a 3ª", () => {
    let answers: Record<number, SofiaAnswer> = {};
    const reply = (msg: string, modelText: string) => {
      const t = sofiaTurn(answers, msg)!;
      answers = { ...answers, ...parseSofiaAnswers(fixSofiaTags(modelText, t.question, t.letter)) };
      return t;
    };
    expect(reply("A", "Boa.\n\nSegunda pergunta...\n\n[[Q1:a]]").question).toBe(1);
    // o modelo repetiu o marcador da 1ª, como aconteceu; o sistema registra a 2ª
    expect(reply("A", "Certo.\n\nSegunda pergunta...\n\n[[Q1:a]]").question).toBe(2);
    expect(answers).toEqual({ 1: "a", 2: "a" });
    expect(sofiaTurn(answers, "A")!.question).toBe(3);
  });

  it("lê a letra em formatos comuns e não confunde o artigo 'a' com resposta", () => {
    expect(readSofiaLetter(" a ")).toBe("a");
    expect(readSofiaLetter("A.")).toBe("a");
    expect(readSofiaLetter("(b)")).toBe("b");
    expect(readSofiaLetter("c - não quero")).toBe("c");
    expect(readSofiaLetter("Opção C")).toBe("c");
    expect(readSofiaLetter("alternativa a")).toBe("a");
    expect(readSofiaLetter("a gente não tem tempo")).toBeNull();
    expect(readSofiaLetter("acho que tranquila")).toBeNull();
    expect(readSofiaLetter("bem, depende do dia")).toBeNull();
    expect(readSofiaLetter("")).toBeNull();
  });

  it("resposta em texto livre: o modelo escolhe a letra, mas só para a pergunta em aberto", () => {
    const t = sofiaTurn({ 1: "a" }, "fico tranquila na câmera")!;
    expect([t.question, t.letter]).toEqual([2, null]);
    expect(t.note).toContain("[[Q2:letra]]");
    expect(fixSofiaTags("Anotado. [[Q2:a]]", 2, null)).toBe("Anotado.\n\n[[Q2:a]]");
    expect(fixSofiaTags("Anotado.\n\n[[Q1:a]]", 2, null)).toBe("Anotado.");
    expect(fixSofiaTags("Isso é dos próximos robôs.", 2, null)).toBe("Isso é dos próximos robôs.");
  });

  it("depois das seis respostas não há mais pergunta em aberto, e a trilha confirmada fica intacta", () => {
    expect(sofiaTurn(answered(6), "a")).toBeNull();
    expect(fixSofiaTags("Fechado. [[TRILHA_CONFIRMADA:pp]]", 6, null)).toBe("Fechado. [[TRILHA_CONFIRMADA:pp]]");
  });
});
