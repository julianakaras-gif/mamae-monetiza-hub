import { describe, expect, it } from "vitest";
import { accessUntilLabel, cancelMode, planLabel } from "@/lib/planInfo";
import { countTrilhaProgress } from "@/data/agents";
import { businessContext } from "../../supabase/functions/_shared/ai-messages";

describe("Meu plano", () => {
  it("mostra o plano com acento e maiúscula", () => {
    expect(planLabel("vitalicia")).toBe("Vitalícia");
    expect(planLabel("anual")).toBe("Anual");
    expect(planLabel("mensal")).toBe("Mensal");
    expect(planLabel(null)).toBe("Mensal");
  });

  it("mostra a data de fim do acesso no horário de Brasília, só quando existe", () => {
    expect(accessUntilLabel("2027-06-15T02:59:59.000Z")).toBe("Acesso até 14/06/2027");
    expect(accessUntilLabel(null)).toBeNull();
  });

  it("só orienta o cancelamento para assinantes da Kiwify", () => {
    expect(cancelMode("kiwify")).toBe("kiwify");
    expect(cancelMode("migracao")).toBe("none");
    expect(cancelMode(null)).toBe("none");
  });
});

describe("progresso do projeto em etapas", () => {
  it("conta concluídas e puladas, e a Manu como uma etapa só na UGC", () => {
    const rows = [
      { agent_id: "manu", completed: true, skipped: false },
      { agent_id: "maia", completed: false, skipped: true },
      { agent_id: "alice", completed: false, skipped: false },
    ];
    expect(countTrilhaProgress("ugc", rows)).toEqual({ done: 2, total: 11 });
    expect(countTrilhaProgress("af", [])).toEqual({ done: 0, total: 16 });
    expect(countTrilhaProgress(null, rows)).toEqual({ done: 0, total: 0 });
  });
});

describe("dados do negócio no contexto do chat", () => {
  it("manda só os campos preenchidos", () => {
    const ctx = businessContext({ company_name: " Ateliê Lua ", niche: "", target_audience: "Mulheres que costuram" });
    expect(ctx).toContain("Nome da marca: Ateliê Lua");
    expect(ctx).toContain("Público-alvo: Mulheres que costuram");
    expect(ctx).not.toContain("Nicho principal");
  });

  it("não manda nada quando está tudo vazio", () => {
    expect(businessContext({ company_name: null, niche: "  ", target_audience: "" })).toBe("");
    expect(businessContext(null)).toBe("");
  });
});
