import { describe, expect, it } from "vitest";
import { parseSofiaAnswers, sofiaAnswersComplete, sofiaAnswerTags, TagStreamFilter } from "../../supabase/functions/_shared/sofia";
import { stripInternalMarkers, toPlainText } from "@/lib/messageText";

const stream = (chunks: string[]) => {
  const f = new TagStreamFilter();
  return chunks.map((c) => f.push(c)).join("") + f.flush();
};

describe("marcadores internos da Sofia", () => {
  it("nunca chegam à tela, mesmo partidos entre trechos da transmissão", () => {
    expect(stream(["Anotado.\n\n[[Q1:a]]"])).toBe("Anotado.\n\n");
    expect(stream(["Anotado.\n\n[", "[Q1:a]]", " fim"])).toBe("Anotado.\n\n fim");
    expect(stream(["Oi [[Q2", ":b]", "] tchau"])).toBe("Oi  tchau");
    expect(stream(["[[TRILHA_CONFIRMADA:pp]", "]\n\nCerto"])).toBe("\n\nCerto");
    expect(stream(["veja [1] e [2", "] aqui"])).toBe("veja [1] e [2] aqui");
  });

  it("somem do texto exibido e do texto copiado", () => {
    expect(stripInternalMarkers("Anotado.\n\n[[Q6:a]]\n\nPróxima")).toBe("Anotado.\n\nPróxima");
    expect(stripInternalMarkers("Anotado.\n\n[[Q6")).toBe("Anotado.");
    expect(toPlainText("**Trilha:** Produto Próprio\n\n- *um*\n- dois [[TRILHA_CONFIRMADA:pp]]")).toBe(
      "Trilha: Produto Próprio\n\n- um\n- dois",
    );
  });

  it("continuam valendo para a contagem da trilha", () => {
    const r = parseSofiaAnswers("x [[Q1:a]] y [[Q2:b]] [[q3: C]] [[Q4:a]] [[Q5:b]]");
    expect(r).toEqual({ 1: "a", 2: "b", 3: "c", 4: "a", 5: "b" });
    expect(sofiaAnswersComplete(r)).toBe(false);
    expect(sofiaAnswersComplete({ ...r, ...parseSofiaAnswers("Anotado. [[Q6:a]] Vou calcular.") })).toBe(true);
    expect(sofiaAnswerTags("Anotado.\n\n[[Q6:a]]\n\nVou calcular.")).toBe("[[Q6:a]]");
  });
});

describe("texto limpo para copiar", () => {
  it("tira títulos, negrito, links, código e tabelas em markdown", () => {
    const md = "## Título\n\nTexto com **negrito**, `código` e [link](https://x.com).\n\n| A | B |\n|---|---|\n| 1 | 2 |\n\n> citação";
    expect(toPlainText(md)).toBe("Título\n\nTexto com negrito, código e link.\n\nA\tB\n1\t2\n\ncitação");
  });
});
