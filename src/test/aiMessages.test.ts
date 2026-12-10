import { describe, expect, it } from "vitest";
import { buildAnthropicMessages, CONVERSATION_START, pickProvider } from "../../supabase/functions/_shared/ai-messages";

const roles = (m: { role: string }[]) => m.map((x) => x.role);

describe("buildAnthropicMessages", () => {
  it("começa por user quando o histórico abre com o robô, e termina em user", () => {
    const m = buildAnthropicMessages("", [{ role: "assistant", content: "Pergunta 1" }], "a");
    expect(roles(m)).toEqual(["user", "assistant", "user"]);
    expect(m[0].content).toBe(CONVERSATION_START);
  });

  it("junta mensagens seguidas do mesmo papel e ignora vazias", () => {
    const m = buildAnthropicMessages(
      "CONTEXTO",
      [
        { role: "user", content: "oi" },
        { role: "user", content: "de novo" },
        { role: "assistant", content: " " },
        { role: "assistant", content: "olá" },
      ],
      "pergunta",
      "NOTA",
    );
    expect(roles(m)).toEqual(["user", "assistant", "user"]);
    expect(m[0].content).toBe("CONTEXTO\n\noi\n\nde novo");
    expect(m[2].content).toBe("pergunta\n\nNOTA");
  });
});

describe("pickProvider", () => {
  it("usa Anthropic por padrão, e Gemini sem chave ou com AI_PROVIDER=lovable", () => {
    expect(pickProvider(undefined, true, false)).toBe("anthropic");
    expect(pickProvider(undefined, false, false)).toBe("lovable");
    expect(pickProvider("lovable", true, true)).toBe("lovable");
  });
  it("no modo teste, só a administradora usa Anthropic", () => {
    expect(pickProvider("teste", true, true)).toBe("anthropic");
    expect(pickProvider("teste", true, false)).toBe("lovable");
  });
});
