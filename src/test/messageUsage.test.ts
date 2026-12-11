import { describe, expect, it } from "vitest";
import { monthStartBrasilia, usageLabel, usageWarning } from "@/lib/messageUsage";

describe("contador de mensagens do mês", () => {
  it("começa o mês à meia-noite de Brasília do dia 1º", () => {
    expect(monthStartBrasilia(new Date("2026-12-11T13:00:00Z"))).toBe("2026-12-01T03:00:00.000Z");
    // 1º de janeiro, 01:00 UTC ainda é 31 de dezembro em Brasília
    expect(monthStartBrasilia(new Date("2027-01-01T01:00:00Z"))).toBe("2026-12-01T03:00:00.000Z");
    expect(monthStartBrasilia(new Date("2027-01-01T03:00:00Z"))).toBe("2027-01-01T03:00:00.000Z");
  });

  it("mostra X de 1.500 em Meu plano", () => {
    expect(usageLabel(42)).toBe("Mensagens este mês: 42 de 1.500");
  });

  it("avisa no chat só quando faltam 150 mensagens ou menos", () => {
    expect(usageWarning(1349)).toBeNull();
    expect(usageWarning(1350)).toBe("Você já usou 1.350 de 1.500 mensagens deste mês. O limite renova no dia 1º.");
    expect(usageWarning(1500)).toBe("Você já usou 1.500 de 1.500 mensagens deste mês. O limite renova no dia 1º.");
    expect(usageWarning(null)).toBeNull();
  });
});
