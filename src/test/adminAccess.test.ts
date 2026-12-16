import { describe, expect, it } from "vitest";
import {
  accessCounters,
  accessUntilLabel,
  filterStudents,
  planOptions,
  buildStudentsCsv,
  compareLastAccess,
  enteredToday,
  lastAccessLabel,
  matchesAccessFilter,
  parseAccessFilter,
  passwordLabel,
  type AccessStudent,
} from "@/lib/adminAccess";

const base: AccessStudent = {
  name: "Ana",
  email: "ana@example.com",
  subscription_plan: "anual",
  access_until: "2027-01-14T02:59:59.000Z",
  access_source: "migracao",
  migration_email_sent_at: null,
  password_set_at: null,
  password_login: false,
  last_access_at: null,
  projectCount: 0,
  progressPct: 0,
};
const s = (over: Partial<AccessStudent>): AccessStudent => ({ ...base, ...over });

// 14/12/2026 12:00 em Brasília.
const now = new Date("2026-12-14T15:00:00.000Z");

describe("Acompanhamento de acessos no Painel Admin", () => {
  it("mostra o último acesso no horário de Brasília e Nunca para quem não entrou", () => {
    expect(lastAccessLabel("2026-12-14T15:01:22.608Z")).toBe("14/12/2026 12:01");
    expect(lastAccessLabel("2026-12-15T01:30:00.000Z")).toBe("14/12/2026 22:30");
    expect(lastAccessLabel(null)).toBe("Nunca");
  });

  it("senha criada: data quando registrada, Sim quando já entrou com senha, senão Não", () => {
    expect(passwordLabel(s({ password_set_at: "2026-12-15T01:30:00.000Z" }))).toBe("14/12/2026");
    expect(passwordLabel(s({ password_login: true }))).toBe("Sim");
    expect(passwordLabel(s({}))).toBe("Não");
  });

  it("entrou hoje conta o dia de Brasília, não o dia UTC", () => {
    expect(enteredToday(s({ last_access_at: "2026-12-14T03:30:00.000Z" }), now)).toBe(true); // 00:30 de hoje
    expect(enteredToday(s({ last_access_at: "2026-12-14T02:30:00.000Z" }), now)).toBe(false); // 23:30 de ontem
    expect(enteredToday(s({}), now)).toBe(false);
  });

  it("contadores do topo", () => {
    const list = [
      s({ last_access_at: "2026-12-14T14:00:00.000Z", migration_email_sent_at: "2026-12-14T13:00:00.000Z" }),
      s({ last_access_at: "2026-12-10T14:00:00.000Z", migration_email_sent_at: "2026-12-14T13:00:00.000Z" }),
      s({ migration_email_sent_at: "2026-12-14T13:00:00.000Z" }),
      s({}),
      s({ access_source: "kiwify", migration_email_sent_at: "2026-12-14T13:00:00.000Z" }),
    ];
    expect(accessCounters(list, now)).toEqual({ today: 1, entered: 2, never: 3, welcomed: 3 });
  });

  it("filtros rápidos", () => {
    const never = s({});
    const entered = s({ last_access_at: "2026-12-14T14:00:00.000Z" });
    const started = s({ last_access_at: "2026-12-14T14:00:00.000Z", projectCount: 1 });
    const pick = (f: Parameters<typeof matchesAccessFilter>[1]) => [never, entered, started].map((x) => matchesAccessFilter(x, f));
    expect(pick("todas")).toEqual([true, true, true]);
    expect(pick("nao-entraram")).toEqual([true, false, false]);
    expect(pick("sem-projeto")).toEqual([false, true, false]);
    expect(pick("comecaram")).toEqual([false, false, true]);
    expect(parseAccessFilter("sem-projeto")).toBe("sem-projeto");
    expect(parseAccessFilter("qualquer")).toBe("todas");
    expect(parseAccessFilter(null)).toBe("todas");
  });

  it("ordena por último acesso deixando quem nunca entrou no fim da lista mais recente", () => {
    const list = [s({ name: "nunca" }), s({ name: "antiga", last_access_at: "2026-12-10T14:00:00.000Z" }), s({ name: "nova", last_access_at: "2026-12-14T14:00:00.000Z" })];
    expect([...list].sort((a, b) => -compareLastAccess(a, b)).map((x) => x.name)).toEqual(["nova", "antiga", "nunca"]);
  });

  it("monta o CSV com as oito colunas pedidas", () => {
    const csv = buildStudentsCsv([
      s({ name: 'Ana "Aninha"; Silva', last_access_at: "2026-12-14T15:01:22.608Z", password_set_at: "2026-12-14T15:02:00.000Z", projectCount: 2, progressPct: 25 }),
      s({ name: "=SOMA(A1)", email: "b@example.com", subscription_plan: null, access_until: null }),
    ]);
    const lines = csv.replace("\uFEFF", "").trim().split("\r\n");
    expect(csv.startsWith("\uFEFF")).toBe(true);
    expect(lines[0]).toBe('"Nome";"E-mail";"Plano";"Acesso até";"Senha criada";"Último acesso";"Projetos";"Progresso"');
    expect(lines[1]).toBe('"Ana ""Aninha""; Silva";"ana@example.com";"anual";"13/01/2027";"14/12/2026";"14/12/2026 12:01";"2";"25%"');
    expect(lines[2]).toBe('"\'=SOMA(A1)";"b@example.com";"Sem plano";"Sem data";"Não";"Nunca";"0";"0%"');
    expect(lines).toHaveLength(3);
  });

  it("combina plano, acesso e busca por nome, e-mail ou nicho", () => {
    const list = [
      { ...s({ name: "Ana Vitalícia", subscription_plan: "vitalicia" }), niche: "Artes" },
      s({ name: "Ana Anual" }),
      s({ name: "Ana Entrou", subscription_plan: "vitalicia", last_access_at: now.toISOString() }),
      s({ name: "Bia", email: "bia@example.com", subscription_plan: "vitalicia" }),
    ];
    expect(filterStudents(list, "nao-entraram", "vitalicia", " ANA ").map((x) => x.name)).toEqual(["Ana Vitalícia"]);
    expect(filterStudents(list, "todas", "todos", "artes").map((x) => x.name)).toEqual(["Ana Vitalícia"]);
    expect(filterStudents(list, "sem-projeto", "vitalicia", "ana@example.com").map((x) => x.name)).toEqual(["Ana Entrou"]);
    expect(filterStudents(list, "comecaram", "vitalicia", "")).toEqual([]);
  });

  it("conta planos conhecidos, planos adicionais e contas sem plano", () => {
    const list = [s({}), s({}), s({ subscription_plan: "semestral" }), s({ subscription_plan: null })];
    expect(planOptions(list)).toEqual([
      { id: "todos", label: "Todos", count: 4 },
      { id: "vitalicia", label: "Vitalícia", count: 0 },
      { id: "anual", label: "Anual", count: 2 },
      { id: "mensal", label: "Mensal", count: 0 },
      { id: "cortesia", label: "Cortesia", count: 0 },
      { id: "semestral", label: "semestral", count: 1 },
      { id: "sem-plano", label: "Sem plano", count: 1 },
    ]);
    expect(filterStudents(list, "todas", "sem-plano", "")).toEqual([list[3]]);
  });

  it("exporta só a combinação filtrada e formata a data de fim em Brasília", () => {
    const list = [s({ subscription_plan: "vitalicia", access_until: "2027-01-16T02:59:59Z" }), s({})];
    const csv = buildStudentsCsv(filterStudents(list, "nao-entraram", "vitalicia", "Ana"));
    expect(csv).toContain('"vitalicia";"15/01/2027"');
    expect(csv).not.toContain('"anual"');
    expect(csv.trim().split("\r\n")).toHaveLength(2);
    expect(accessUntilLabel(null)).toBe("Sem data");
    expect(accessUntilLabel("2027-01-16T02:59:59Z")).toBe("15/01/2027");
  });
});
