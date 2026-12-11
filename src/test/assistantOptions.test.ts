import { describe, expect, it } from "vitest";
import { formatAssistantOptions } from "@/lib/formatAssistantOptions";

describe("assistant option formatting", () => {
  it("separates b, c and d after a within the same paragraph", () => {
    expect(formatAssistantOptions("a) Uma b) Duas c) Três d) Quatro"))
      .toBe("a) Uma  \nb) Duas  \nc) Três  \nd) Quatro");
  });
  it("does not carry option detection into another paragraph", () => {
    expect(formatAssistantOptions("a) Uma\n\nTexto b) Duas"))
      .toBe("a) Uma\n\nTexto b) Duas");
  });
  it("preserves code", () => {
    const content = "`a) Uma b) Duas`\n\n```\na) Uma b) Duas\n```";
    expect(formatAssistantOptions(content)).toBe(content);
  });
  it("keeps options already on separate lines on separate lines when rendered", () => {
    // Uma quebra simples não vira linha nova na tela; a quebra forte ("  \n") vira.
    expect(formatAssistantOptions("a) Uma\nb) Duas\nc) Três")).toBe("a) Uma  \nb) Duas  \nc) Três");
  });
});