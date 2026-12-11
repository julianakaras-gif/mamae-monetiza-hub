import { describe, expect, it } from "vitest";
import {
  buildTranscript,
  countLiraReplies,
  dayStartBrasilia,
  normalizeEbook,
  sourceFingerprint,
} from "../../supabase/functions/_shared/ebook";
import { NEUTRAL_THEME, inlineRuns, pdfFileName, pickReadable, resolveTheme } from "@/lib/ebookTheme";

const conv = (n: number) => [
  { role: "assistant", content: "Oi, eu sou a Lira." },
  { role: "user", content: "e-book" },
  ...Array.from({ length: n }, (_, i) => ({ role: "assistant", content: `Capítulo ${i + 1}` })),
];

describe("botão do e-book", () => {
  it("só aparece com pelo menos 3 respostas da Lira, sem contar a abertura", () => {
    expect(countLiraReplies(conv(2))).toBe(2);
    expect(countLiraReplies(conv(3))).toBe(3);
    expect(countLiraReplies([{ role: "assistant", content: "Oi" }])).toBe(0);
  });

  it("reaproveita a montagem só enquanto a conversa não muda", () => {
    const base = { messages: conv(3), aliceSummary: "x", brand: "", author: "Ju" };
    expect(sourceFingerprint(base)).toBe(sourceFingerprint({ ...base, messages: conv(3) }));
    expect(sourceFingerprint(base)).not.toBe(sourceFingerprint({ ...base, messages: conv(4) }));
    expect(sourceFingerprint(base)).not.toBe(sourceFingerprint({ ...base, aliceSummary: "y" }));
  });

  it("conta o limite diário pelo dia de Brasília", () => {
    expect(dayStartBrasilia(new Date("2026-12-12T01:00:00Z"))).toBe("2026-12-11T03:00:00.000Z");
    expect(dayStartBrasilia(new Date("2026-12-12T03:00:00Z"))).toBe("2026-12-12T03:00:00.000Z");
  });

  it("manda a conversa sem marcadores internos", () => {
    expect(buildTranscript([{ role: "assistant", content: "Texto [[X:1]]" }, { role: "user", content: "ok" }])).toBe(
      "<lira>\nTexto\n</lira>\n\n<aluna>\nok\n</aluna>",
    );
  });
});

describe("e-book montado", () => {
  it("limpa o que a IA devolve e descarta capítulos vazios", () => {
    const e = normalizeEbook({
      title: " Guia ",
      subtitle: "",
      author: "Lancheira Leve",
      theme: { background: "f4f8f2", block: "#A8CDB0", accent: "verde", text: "#abc", heading_font: "Poppins", body_font: "x<y" },
      chapters: [
        { title: "Capítulo 1: Começo", blocks: [{ type: "paragraph", text: "Oi" }, { type: "list", ordered: true, items: ["a", ""] }, { type: "outro" }] },
        { title: "Vazio", blocks: [{ type: "paragraph", text: " " }] },
        { title: "Tabela", blocks: [{ type: "table", headers: ["Dia", "Lanche"], rows: [["Seg"], ["Ter", "Fruta", "extra"]] }] },
      ],
    })!;
    expect(e.title).toBe("Guia");
    expect(e.theme).toEqual({ background: "#F4F8F2", block: "#A8CDB0", accent: null, text: "#AABBCC", heading_font: "Poppins", body_font: null });
    expect(e.chapters.map((c) => c.title)).toEqual(["Começo", "Tabela"]);
    expect(e.chapters[0].blocks).toEqual([{ type: "paragraph", text: "Oi" }, { type: "list", ordered: true, items: ["a"] }]);
    expect(e.chapters[1].blocks[0]).toEqual({ type: "table", headers: ["Dia", "Lanche"], rows: [["Seg", ""], ["Ter", "Fruta"]] });
    expect(normalizeEbook({ title: "x", chapters: [] })).toBeNull();
  });

  it("usa a paleta neutra do desperta quando a identidade de marca não veio completa", () => {
    expect(resolveTheme(null)).toEqual(NEUTRAL_THEME);
    const partial = resolveTheme({ background: "#FFFFFF", block: null, accent: null, text: null, heading_font: null, body_font: null });
    expect(partial.background).toBe(NEUTRAL_THEME.background);
    const full = resolveTheme({ background: "#F4F8F2", block: "#A8CDB0", accent: "#2E7D4F", text: "#1F3B2C", heading_font: "Poppins", body_font: null });
    expect(full).toMatchObject({ accent: "#2E7D4F", headingFont: "Poppins", bodyFont: "Nunito Sans" });
  });

  it("dá ao arquivo o título do e-book", () => {
    expect(pdfFileName("Lancheira: leve / prática?")).toBe("Lancheira leve prática.pdf");
    expect(pdfFileName("  ")).toBe("Meu e-book.pdf");
  });

  it("escolhe a cor legível e separa o negrito", () => {
    expect(pickReadable("#2E7D4F", ["#F4F8F2", "#1F3B2C"])).toBe("#F4F8F2");
    expect(inlineRuns("um **dois** três")).toEqual([{ text: "um " }, { text: "dois", bold: true }, { text: " três" }]);
  });
});
