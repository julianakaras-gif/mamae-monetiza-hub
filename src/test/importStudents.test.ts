import { describe, expect, it } from "vitest";
import {
  canResend,
  decideAccess,
  endOfDayBrasilia,
  isPaidSubscriber,
  normalizeEmail,
  shouldSendWelcome,
} from "../../supabase/functions/import-students/logic";
import { parseStudentsCsv } from "@/lib/parseStudentsCsv";

const until = endOfDayBrasilia("2027-03-10")!;

describe("student import access rules", () => {
  it("uses the end of the day in Brasília time", () => {
    expect(until).toBe("2027-03-11T02:59:59.000Z");
    expect(endOfDayBrasilia("2027-02-30")).toBeNull();
    expect(endOfDayBrasilia("10/03/2027")).toBeNull();
  });
  it("lowercases the email and removes spaces", () => {
    expect(normalizeEmail("  Ana.Silva @Gmail.com ")).toBe("ana.silva@gmail.com");
  });
  it("leaves a paid subscriber untouched", () => {
    const noEnd = { subscription_status: "active", access_until: null, access_source: null };
    const kiwify = { subscription_status: "active", access_until: "2027-01-01T00:00:00.000Z", access_source: "kiwify" };
    expect(decideAccess(true, noEnd, until)).toEqual({ resultado: "ja_assinante", access_until: null });
    expect(decideAccess(true, kiwify, until).resultado).toBe("ja_assinante");
  });
  it("does not treat an inactive Kiwify profile as a paid subscriber", () => {
    expect(isPaidSubscriber({ subscription_status: "inactive", access_until: null, access_source: "kiwify" })).toBe(false);
  });
  it("updates an existing profile keeping the later access date", () => {
    const later = { subscription_status: "active", access_until: "2028-01-01T02:59:59.000Z", access_source: "migracao" };
    const earlier = { subscription_status: "inactive", access_until: "2026-01-01T02:59:59.000Z", access_source: null };
    expect(decideAccess(true, later, until)).toEqual({ resultado: "atualizada", access_until: "2028-01-01T02:59:59.000Z" });
    expect(decideAccess(true, earlier, until)).toEqual({ resultado: "atualizada", access_until: until });
    expect(decideAccess(true, null, until)).toEqual({ resultado: "atualizada", access_until: until });
  });
  it("creates a student who does not exist", () => {
    expect(decideAccess(false, null, until)).toEqual({ resultado: "criada", access_until: until });
  });
});

describe("student CSV", () => {
  it("separates valid and invalid lines", () => {
    const { rows, headerError } = parseStudentsCsv(
      "nome,email,tipo,acesso_ate\nAna Silva, Ana@Email.com ,vitalicia,2030-12-31\n\"Souza, Bia\",bia@email.com,anual,2027-05-01\nSem Email,errado,anual,2027-05-01\nCarla,carla@email.com,mensal,2027-05-01\nDani,dani@email.com,anual,2027-13-01\nAna de novo,ana@email.com,anual,2027-05-01",
    );
    expect(headerError).toBeNull();
    expect(rows.map((r) => r.erro)).toEqual([
      null, null, "e-mail inválido", "tipo deve ser vitalicia ou anual", "data inválida (use AAAA-MM-DD)", "e-mail repetido na lista",
    ]);
    expect(rows[0].email).toBe("ana@email.com");
    expect(rows[1].nome).toBe("Souza, Bia");
  });
  it("requires the header", () => {
    expect(parseStudentsCsv("Ana,ana@email.com,anual,2027-05-01").headerError).toContain("Cabeçalho inválido");
  });
});

describe("reenvio das boas-vindas da migração", () => {
  const base = { sendEmail: true, alreadySent: true, resend: false, totalStudents: 1 };

  it("quem já recebeu não recebe de novo por padrão", () => {
    expect(shouldSendWelcome(base)).toBe(false);
  });

  it("quem ainda não recebeu recebe quando o envio está marcado", () => {
    expect(shouldSendWelcome({ ...base, alreadySent: false })).toBe(true);
    expect(shouldSendWelcome({ ...base, alreadySent: false, totalStudents: 461 })).toBe(true);
  });

  it("sem o envio marcado ninguém recebe, mesmo com reenvio", () => {
    expect(shouldSendWelcome({ ...base, sendEmail: false, resend: true })).toBe(false);
  });

  it("reenvio vale para listas de até 5 linhas", () => {
    expect(shouldSendWelcome({ ...base, resend: true, totalStudents: 5 })).toBe(true);
    expect(canResend(5)).toBe(true);
  });

  it("reenvio é recusado com 6 linhas ou mais", () => {
    expect(canResend(6)).toBe(false);
    expect(shouldSendWelcome({ ...base, resend: true, totalStudents: 6 })).toBe(false);
    expect(shouldSendWelcome({ ...base, resend: true, totalStudents: 461 })).toBe(false);
  });
});
