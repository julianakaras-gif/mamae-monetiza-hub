import { describe, expect, it } from "vitest";
import { precisaSofiaNova, usaEtapasNovas } from "../../supabase/functions/_shared/sofia-lifecycle";
import { canUseAgent, trilhaNodes } from "../../supabase/functions/_shared/trilhas";
const done = (agent_id: string) => ({ agent_id, completed: true });
describe("Sofia nova: transição sem apagar nada", () => {
  it("projeto novo, sem trilha e sem conversa com a Sofia antiga, vai para o diagnóstico novo", () => {
    expect(precisaSofiaNova(null, [])).toBe(true);
  });
  it("quem já respondeu à Sofia antiga e não terminou continua com ela", () => {
    expect(precisaSofiaNova(null, [], false, true)).toBe(false);
  });
  it("quem terminou a Sofia antiga continua de onde está, com a Clara visível", () => {
    expect(precisaSofiaNova("pp", [])).toBe(false);
    expect(precisaSofiaNova("pp", [{ agent_id: "clara", completed: false }])).toBe(false);
    expect(trilhaNodes("pp", usaEtapasNovas([], false))[0]).toEqual(["clara"]);
  });
  it("quem passou da Clara mantém tudo (concluída, pulada ou já está depois dela)", () => {
    expect(precisaSofiaNova("pp", [done("clara")])).toBe(false);
    expect(precisaSofiaNova("pp", [{ agent_id: "clara", skipped: true }])).toBe(false);
    expect(precisaSofiaNova("pp", [done("aya")])).toBe(false);
  });
  it("quem terminou a Sofia em outra trilha permanece como estava", () => {
    for (const t of ["af", "ugc", "dk"]) expect(precisaSofiaNova(t, [])).toBe(false);
  });
  it("uma vez no diagnóstico novo, retoma ele, mesmo que o projeto ainda tenha a trilha antiga", () => {
    expect(precisaSofiaNova("pp", [], true)).toBe(true);
    expect(precisaSofiaNova(null, [], true, true)).toBe(true);
    expect(usaEtapasNovas([], false)).toBe(false);
    expect(usaEtapasNovas([], true)).toBe(true);
    expect(usaEtapasNovas([done("clara")], true)).toBe(false);
  });
  it("as etapas e o desbloqueio da aluna antiga não mudam", () => {
    const rows = [done("clara"), done("aya"), done("talia")];
    const nova = usaEtapasNovas(rows, false);
    expect(trilhaNodes("pp", nova)[0]).toEqual(["clara"]);
    expect(canUseAgent({ agentId: "alice", trilhaId: "pp", rows, nova })).toBe(true);
    expect(canUseAgent({ agentId: "lira", trilhaId: "pp", rows, nova })).toBe(false);
  });
});
