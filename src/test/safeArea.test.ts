import { describe, it, expect } from "vitest";
import { clampTop } from "@/lib/safeArea";

// iPhone 390x844 com barra de status de 47px e barrinha de 34px
describe("balão do tour dentro da área útil do iPhone", () => {
  it("colado no topo desce para baixo da barra de status", () => {
    expect(clampTop(0, 200, 844, 47, 34)).toBe(59);
  });
  it("passando de baixo sobe para cima da barrinha", () => {
    expect(clampTop(700, 200, 844, 47, 34)).toBe(598);
  });
  it("já dentro da área útil fica onde está", () => {
    expect(clampTop(300, 200, 844, 47, 34)).toBe(300);
  });
  it("sem margens seguras só mantém a folga da borda", () => {
    expect(clampTop(0, 200, 667, 0, 0)).toBe(12);
  });
  it("mais alto que a tela encosta no topo útil, nunca atrás do relógio", () => {
    expect(clampTop(-50, 900, 844, 47, 34)).toBe(59);
  });
});
