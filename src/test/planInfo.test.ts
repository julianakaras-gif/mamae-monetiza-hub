import { describe, expect, it } from "vitest";
import { accessUntilLabel, cancelMode, planDisplay, planLabel } from "@/lib/planInfo";
import { countTrilhaProgress } from "@/data/agents";
import { trilhaNodes } from "../../supabase/functions/_shared/trilhas";
import { businessContext } from "../../supabase/functions/_shared/ai-messages";

describe("Meu plano", () => {
  it("nunca chama de vitalícia o acesso das alunas migradas", () => {
    expect(planDisplay("vitalicia", "migracao")).toEqual({
      title: "Acesso Especial Mamãe Monetiza",
      note: "Presente para quem comprou o Método Mamãe Monetiza com acesso vitalício.",
    });
    expect(planDisplay("anual", "migracao")).toEqual({
      title: "Plano anual Mamãe Monetiza",
      note: "Continuação do seu plano anual do Método.",
    });
    expect(planDisplay("anual", "kiwify")).toEqual({ title: "Anual", note: null });
    expect(planDisplay("mensal", null)).toEqual({ title: "Mensal", note: null });
  });

  it("mostra o plano com maiúscula", () => {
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
    expect(countTrilhaProgress(trilhaNodes("ugc"), rows)).toEqual({ done: 2, total: 11 });
    expect(countTrilhaProgress(trilhaNodes("af"), [])).toEqual({ done: 0, total: 16 });
    expect(countTrilhaProgress(trilhaNodes(null), rows)).toEqual({ done: 0, total: 0 });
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
