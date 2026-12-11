import { describe, expect, it } from "vitest";
import { TRILHAS, getTrilhaNodes, type TrilhaId } from "@/data/agents";
import { canSkipAgent, canUseAgent, trilhaNodes } from "../../supabase/functions/_shared/trilhas";

const done = (id: string) => ({ agent_id: id, completed: true, skipped: false });
const skip = (id: string) => ({ agent_id: id, completed: false, skipped: true });

describe("ordem das etapas no servidor", () => {
  it("é a mesma que a tela mostra, em todas as trilhas", () => {
    for (const id of Object.keys(TRILHAS) as TrilhaId[]) {
      expect(trilhaNodes(id)).toEqual(getTrilhaNodes(id));
    }
  });
});

describe("robô liberado para conversar e concluir", () => {
  it("libera só a primeira etapa de um projeto novo e segue a sequência", () => {
    expect(canUseAgent({ agentId: "bia", trilhaId: "af", rows: [] })).toBe(true);
    expect(canUseAgent({ agentId: "alice", trilhaId: "af", rows: [] })).toBe(false);
    expect(canUseAgent({ agentId: "alice", trilhaId: "af", rows: [done("bia")] })).toBe(true);
    expect(canUseAgent({ agentId: "kaia", trilhaId: "af", rows: [done("bia")] })).toBe(false);
  });

  it("etapa pulada libera a seguinte (Clara é opcional)", () => {
    expect(canUseAgent({ agentId: "aya", trilhaId: "pp", rows: [skip("clara")] })).toBe(true);
  });

  it("Lira, Noa e Eron: escolha de um, e qualquer um deles libera a etapa seguinte", () => {
    const antes = [done("clara"), done("aya"), done("talia"), done("alice")];
    for (const id of ["lira", "noa", "eron"]) expect(canUseAgent({ agentId: id, trilhaId: "pp", rows: antes })).toBe(true);
    const comLira = [...antes, done("lira")];
    expect(canUseAgent({ agentId: "lira", trilhaId: "pp", rows: comLira })).toBe(true);
    expect(canUseAgent({ agentId: "noa", trilhaId: "pp", rows: comLira })).toBe(false);
    expect(canUseAgent({ agentId: "kaia", trilhaId: "pp", rows: comLira })).toBe(true);
  });

  it("Sofia e Serena ficam sempre liberadas, mesmo sem trilha", () => {
    expect(canUseAgent({ agentId: "sofia", trilhaId: null, rows: [] })).toBe(true);
    expect(canUseAgent({ agentId: "serena", trilhaId: null, rows: [] })).toBe(true);
  });

  it("bloqueia robô de outra trilha e projeto sem trilha definida", () => {
    expect(canUseAgent({ agentId: "manu", trilhaId: "af", rows: [] })).toBe(false);
    expect(canUseAgent({ agentId: "bia", trilhaId: null, rows: [] })).toBe(false);
  });

  it("etapa já concluída continua aberta para a aluna voltar", () => {
    expect(canUseAgent({ agentId: "bia", trilhaId: "af", rows: [done("bia"), done("alice")] })).toBe(true);
  });
});

describe("pular etapa", () => {
  it("só pula a etapa que está liberada agora", () => {
    expect(canSkipAgent({ agentId: "clara", trilhaId: "pp", rows: [] })).toBe(true);
    expect(canSkipAgent({ agentId: "aya", trilhaId: "pp", rows: [] })).toBe(false);
    expect(canSkipAgent({ agentId: "aya", trilhaId: "pp", rows: [skip("clara")] })).toBe(true);
  });

  it("não pula etapa concluída, Sofia nem Serena", () => {
    expect(canSkipAgent({ agentId: "clara", trilhaId: "pp", rows: [done("clara")] })).toBe(false);
    expect(canSkipAgent({ agentId: "sofia", trilhaId: "pp", rows: [] })).toBe(false);
    expect(canSkipAgent({ agentId: "serena", trilhaId: "pp", rows: [] })).toBe(false);
  });
});
