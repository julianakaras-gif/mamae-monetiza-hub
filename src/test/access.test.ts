import { describe, expect, it } from "vitest";
import { accessState, hasActiveAccess, isReadOnlyPath } from "@/lib/access";
import { strongPassword } from "../../supabase/functions/_shared/passwords";

const now = new Date("2027-06-15T12:00:00Z").getTime();

describe("acesso da aluna", () => {
  it("ativo: assinatura ativa e dentro da data de fim", () => {
    expect(hasActiveAccess({ subscription_status: "active", access_until: null }, now)).toBe(true);
    expect(hasActiveAccess({ subscription_status: "active", access_until: "2027-06-15T12:00:01Z" }, now)).toBe(true);
  });

  it("vencido exatamente na data de fim, ou com assinatura inativa", () => {
    expect(hasActiveAccess({ subscription_status: "active", access_until: "2027-06-15T12:00:00Z" }, now)).toBe(false);
    expect(hasActiveAccess({ subscription_status: "inactive", access_until: null }, now)).toBe(false);
    expect(hasActiveAccess(null, now)).toBe(false);
  });

  it("quem já teve acesso e ele acabou fica só com leitura", () => {
    const migrada = { subscription_status: "active", access_until: "2027-06-15T02:59:59Z", access_source: "migracao", subscription_plan: "vitalicia" };
    expect(accessState(migrada, now)).toBe("ended");
    expect(accessState({ subscription_status: "inactive", subscription_plan: "mensal" }, now)).toBe("ended");
  });

  it("conta nunca liberada (ou sem perfil) não entra", () => {
    expect(accessState({ subscription_status: "inactive" }, now)).toBe("none");
    expect(accessState(null, now)).toBe("none");
  });

  it("com acesso encerrado só abrem projetos, conversas e configurações", () => {
    for (const path of ["/projetos", "/projetos/abc", "/chat/lira", "/configuracoes"]) expect(isReadOnlyPath(path)).toBe(true);
    for (const path of ["/home", "/trilha", "/favoritos", "/admin", "/admin/importar"]) expect(isReadOnlyPath(path)).toBe(false);
  });
});

describe("senha temporária", () => {
  it("tem pelo menos 16 caracteres e não se repete", () => {
    const a = strongPassword();
    const b = strongPassword();
    expect(a.length).toBeGreaterThanOrEqual(16);
    expect(strongPassword(4).length).toBeGreaterThanOrEqual(16);
    expect(a).toMatch(/^[A-Za-z0-9]+$/);
    expect(a).not.toBe(b);
  });
});
