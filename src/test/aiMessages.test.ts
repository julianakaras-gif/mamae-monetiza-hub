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

import { writerCallPlan, startTextAttempt } from "../../supabase/functions/_shared/ai-messages";

describe("modelo dos robôs de produto", () => {
  const input = { agentId: "lira", isAdmin: true, baseModel: "claude-haiku-5-5", writerModel: "claude-sonnet-5-5", writerAgents: "lira,noa", writerMode: "teste" };
  it("no teste, só administradora recebe Sonnet em Lira e Noa", () => {
    for (const id of ["lira", "noa"]) {
      expect(writerCallPlan({ ...input, agentId: id })).toEqual([
        { model: "claude-sonnet-5-5", maxTokens: 8000, effort: "medium", writer: true },
        { model: "claude-haiku-5-5", maxTokens: 4096, effort: "low", writer: false },
      ]);
      expect(writerCallPlan({ ...input, agentId: id, isAdmin: false }).map((c) => c.model)).toEqual(["claude-haiku-5-5"]);
    }
  });
  it("todos os outros robôs continuam no AI_MODEL", () => {
    for (const id of ["alice", "eron", "sofia", "serena"]) expect(writerCallPlan({ ...input, agentId: id }).map((c) => c.model)).toEqual(["claude-haiku-5-5"]);
  });
  it("off e modo inválido desligam; todas permite alunas; lista e modelo são configuráveis", () => {
    for (const mode of ["off", "invalido"]) expect(writerCallPlan({ ...input, writerMode: mode }).length).toBe(1);
    expect(writerCallPlan({ ...input, writerMode: "todas", isAdmin: false })[0].writer).toBe(true);
    expect(writerCallPlan({ ...input, writerAgents: " noa , eron", agentId: "eron", writerModel: "outro-modelo" })[0].model).toBe("outro-modelo");
    expect(writerCallPlan({ ...input, writerAgents: "noa" })[0].writer).toBe(false);
  });
});

describe("reserva antes do primeiro texto", () => {
  it("Sonnet falha, tenta Haiku; Haiku falha, devolve null para a reserva existente", async () => {
    const failed: string[] = [];
    const start = await startTextAttempt(["sonnet", "haiku"], async function* (model) {
      if (model === "sonnet") throw new Error("falha");
      yield "primeiro texto";
    }, (model) => { failed.push(model); });
    expect(start?.attempt).toBe("haiku");
    expect(start?.first.value).toBe("primeiro texto");
    expect(failed).toEqual(["sonnet"]);
    expect(await startTextAttempt(["sonnet", "haiku"], async function* () { throw new Error("falha"); }, () => {})).toBeNull();
  });
  it("depois do primeiro texto não troca de modelo", async () => {
    const tried: string[] = [];
    const start = await startTextAttempt(["sonnet", "haiku"], async function* (model) {
      tried.push(model); yield "texto"; throw new Error("falha no meio");
    }, () => {});
    expect(start?.attempt).toBe("sonnet");
    await expect(start!.generator.next()).rejects.toThrow("falha no meio");
    expect(tried).toEqual(["sonnet"]);
  });
});
