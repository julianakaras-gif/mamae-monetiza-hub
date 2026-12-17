import { describe, expect, it } from "vitest";
import { ORDEM_TRILHAS, pontuarSofia, SOFIA_TRILHAS, trilhasAtivas, type TrilhaSofia } from "../../supabase/functions/_shared/sofia-score";
import { PERFIS } from "./sofiaPerfis";

const perfil = (nome: string) => PERFIS.find((p) => p.nome.startsWith(nome))!;

describe("Sofia nova: pontuação das trilhas (o sistema decide, não a IA)", () => {
  it("tem pelo menos 15 perfis variados", () => {
    expect(PERFIS.length).toBeGreaterThanOrEqual(15);
  });

  it.each(PERFIS.map((p) => [p.nome, p] as const))("%s: trilhas novas desligadas", (_n, p) => {
    const r = pontuarSofia(p.r, trilhasAtivas());
    expect([r.principal, r.segunda]).toEqual(p.desligadas);
  });

  it.each(PERFIS.map((p) => [p.nome, p] as const))("%s: trilhas novas ligadas", (_n, p) => {
    const r = pontuarSofia(p.r, ORDEM_TRILHAS);
    expect([r.principal, r.segunda]).toEqual(p.ligadas);
  });

  it("Serviços com IA e Meu Negócio no Digital existem, desligadas, e nunca saem enquanto estiverem assim", () => {
    expect(SOFIA_TRILHAS.servicos_ia.ativa).toBe(false);
    expect(SOFIA_TRILHAS.meu_negocio_digital.ativa).toBe(false);
    expect(trilhasAtivas().sort()).toEqual(["afiliacao", "canal_dark", "produto_proprio", "ugc"]);
    for (const p of PERFIS) {
      const r = pontuarSofia(p.r);
      for (const t of [r.principal, r.segunda]) expect(["servicos_ia", "meu_negocio_digital"]).not.toContain(t);
    }
  });

  it("quem já tem negócio ou profissão vai para Meu Negócio no Digital quando ela estiver ligada", () => {
    expect(pontuarSofia(perfil("Nutricionista").r, ORDEM_TRILHAS).principal).toBe("meu_negocio_digital");
    expect(pontuarSofia(perfil("Confeiteira").r, ORDEM_TRILHAS).principal).toBe("meu_negocio_digital");
    expect(pontuarSofia(perfil("Confeiteira").r).principal).toBe("produto_proprio");
  });

  it("precisa de dinheiro logo: Canal Dark nunca é a principal", () => {
    const p = perfil("Não quer aparecer, mas precisa");
    for (const ativas of [trilhasAtivas(), ORDEM_TRILHAS]) {
      const r = pontuarSofia(p.r, ativas);
      expect(r.pontos.canal_dark).toBeGreaterThan(r.pontos[r.principal]);
      expect(r.principal).not.toBe("canal_dark");
    }
    for (const q of PERFIS.filter((x) => x.r.P3 === "a")) expect(pontuarSofia(q.r, ORDEM_TRILHAS).principal).not.toBe("canal_dark");
  });

  it("P11 descarta a trilha rejeitada, mesmo sendo a vencedora", () => {
    const base = perfil("Quer indicar produtos");
    expect(pontuarSofia(base.r).principal).toBe("afiliacao");
    const r = pontuarSofia({ ...base.r, rejeita: ["afiliacao"] });
    expect(r.principal).not.toBe("afiliacao");
    expect(r.segunda).not.toBe("afiliacao");
  });

  it("P12 = c com ideia que cabe numa trilha ativa dá prioridade a ela; ideia de trilha desligada não", () => {
    const p = perfil("P12 = c com ideia clara");
    expect(pontuarSofia({ ...p.r, ideia: null }).principal).toBe("afiliacao");
    expect(pontuarSofia(p.r).principal).toBe("produto_proprio");
    // a mesma ideia com P12 = b (vaga) não tem prioridade
    expect(pontuarSofia({ ...p.r, P12: "b" }).principal).toBe("afiliacao");
    // ideia rejeitada na P11 não volta
    expect(pontuarSofia({ ...p.r, rejeita: ["produto_proprio"] }).principal).toBe("afiliacao");
    expect(pontuarSofia(perfil("Ideia clara de trilha desligada").r).principal).not.toBe("servicos_ia");
  });

  it("tempo curto e picado favorece Serviços com IA ou Meu Negócio no Digital", () => {
    const r = pontuarSofia({ P1: "a", P2: "a", P3: "b", P4: "a", P5: "b", P6: "d", P7: "c", P9: [] }, ORDEM_TRILHAS);
    expect(["servicos_ia", "meu_negocio_digital"]).toContain(r.principal);
  });

  it("não indica trilha rejeitada quando todas foram descartadas; motivos ligados às respostas", () => {
    const r = pontuarSofia({ rejeita: [...ORDEM_TRILHAS] as TrilhaSofia[] });
    expect(r.principal).toBeNull();
    expect(r.segunda).toBeNull();
    const m = pontuarSofia(perfil("Quer algo seu").r).motivos.produto_proprio;
    expect(m.length).toBeGreaterThanOrEqual(3);
    expect(m.every((x) => /^P\d/.test(x.pergunta) && x.texto.length > 10)).toBe(true);
  });
});
