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
  it("preserves code and already separated options", () => {
    const content = "`a) Uma b) Duas`\n\n```\na) Uma b) Duas\n```\n\na) Uma\nb) Duas";
    expect(formatAssistantOptions(content)).toBe(content);
  });
});