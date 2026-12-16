// Regras do acompanhamento de acessos no Painel Admin: rótulos, contadores, filtros e a lista em CSV.

const TZ = "America/Sao_Paulo";

export type AccessFilter = "todas" | "nao-entraram" | "sem-projeto" | "comecaram";

export const ACCESS_FILTERS: { id: AccessFilter; label: string }[] = [
  { id: "todas", label: "Todas" },
  { id: "nao-entraram", label: "Ainda não entraram" },
  { id: "sem-projeto", label: "Entraram, mas não começaram a Sofia" },
  { id: "comecaram", label: "Já começaram" },
];

export interface AccessStudent {
  name: string | null;
  email: string | null;
  subscription_plan: string | null;
  access_until: string | null;
  access_source: string | null;
  migration_email_sent_at: string | null;
  password_set_at: string | null;
  password_login: boolean;
  last_access_at: string | null;
  projectCount: number;
  progressPct: number;
}

export function parseAccessFilter(value: string | null | undefined): AccessFilter {
  return ACCESS_FILTERS.some((f) => f.id === value) ? (value as AccessFilter) : "todas";
}

export const ALL_PLANS = "todos";
const KNOWN_PLANS = ["vitalicia", "anual", "mensal", "cortesia"];

export function planLabel(plan: string | null): string {
  const labels: Record<string, string> = { vitalicia: "Vitalícia", anual: "Anual", mensal: "Mensal", cortesia: "Cortesia" };
  return plan ? labels[plan] || plan : "Sem plano";
}

// Contagens totais por plano, independentes dos filtros de acesso e busca.
export function planOptions(list: Pick<AccessStudent, "subscription_plan">[]) {
  const plans = new Set<string | null>(KNOWN_PLANS);
  list.forEach((s) => plans.add(s.subscription_plan || null));
  return [
    { id: ALL_PLANS, label: "Todos", count: list.length },
    ...Array.from(plans).map((plan) => ({
      id: plan ?? "sem-plano",
      label: planLabel(plan),
      count: list.filter((s) => (s.subscription_plan || null) === plan).length,
    })),
  ];
}

export function filterStudents<T extends AccessStudent & { niche?: string | null }>(
  list: T[], access: AccessFilter, plan: string, search: string,
): T[] {
  const q = search.trim().toLowerCase();
  return list.filter((s) =>
    matchesAccessFilter(s, access) &&
    (plan === ALL_PLANS || (s.subscription_plan || "sem-plano") === plan) &&
    (!q || [s.name, s.email, s.niche].some((value) => (value || "").toLowerCase().includes(q))),
  );
}

function parts(iso: string | null | undefined, withTime: boolean): Record<string, string> | null {
  if (!iso) return null;
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return null;
  const fmt = new Intl.DateTimeFormat("pt-BR", {
    timeZone: TZ,
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    ...(withTime ? { hour: "2-digit", minute: "2-digit", hourCycle: "h23" as const } : {}),
  });
  const out: Record<string, string> = {};
  for (const p of fmt.formatToParts(date)) out[p.type] = p.value;
  return out;
}

// "14/12/2026" no horário de Brasília.
export function dateBrasilia(iso: string | null | undefined): string {
  const p = parts(iso, false);
  return p ? `${p.day}/${p.month}/${p.year}` : "";
}

export function accessUntilLabel(iso: string | null | undefined): string {
  return dateBrasilia(iso) || "Sem data";
}

// "14/12/2026 12:01" no horário de Brasília.
export function dateTimeBrasilia(iso: string | null | undefined): string {
  const p = parts(iso, true);
  return p ? `${p.day}/${p.month}/${p.year} ${p.hour}:${p.minute}` : "";
}

export function lastAccessLabel(iso: string | null | undefined): string {
  return dateTimeBrasilia(iso) || "Nunca";
}

// Data em que criou a senha quando ela foi registrada; "Sim" quando só sabemos que ela já entrou com senha.
export function passwordLabel(s: Pick<AccessStudent, "password_set_at" | "password_login">): string {
  return dateBrasilia(s.password_set_at) || (s.password_login ? "Sim" : "Não");
}

export function hasEntered(s: Pick<AccessStudent, "last_access_at">): boolean {
  return !!s.last_access_at;
}

export function enteredToday(s: Pick<AccessStudent, "last_access_at">, now: Date = new Date()): boolean {
  return hasEntered(s) && dateBrasilia(s.last_access_at) === dateBrasilia(now.toISOString());
}

export function matchesAccessFilter(s: Pick<AccessStudent, "last_access_at" | "projectCount">, filter: AccessFilter): boolean {
  if (filter === "nao-entraram") return !hasEntered(s);
  if (filter === "sem-projeto") return hasEntered(s) && s.projectCount === 0;
  if (filter === "comecaram") return s.projectCount > 0;
  return true;
}

export function accessCounters(list: AccessStudent[], now: Date = new Date()) {
  return {
    today: list.filter((s) => enteredToday(s, now)).length,
    entered: list.filter(hasEntered).length,
    never: list.filter((s) => !hasEntered(s)).length,
    welcomed: list.filter((s) => s.access_source === "migracao" && !!s.migration_email_sent_at).length,
  };
}

// Mais recente primeiro quando desc; quem nunca entrou fica sempre do lado mais antigo.
export function compareLastAccess(a: Pick<AccessStudent, "last_access_at">, b: Pick<AccessStudent, "last_access_at">): number {
  const ta = a.last_access_at ? new Date(a.last_access_at).getTime() : 0;
  const tb = b.last_access_at ? new Date(b.last_access_at).getTime() : 0;
  return ta - tb;
}

function cell(value: string): string {
  // Texto que começa com = + - @ viraria fórmula ao abrir a planilha.
  const safe = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
  return `"${safe.replace(/"/g, '""')}"`;
}

export const CSV_HEADER = ["Nome", "E-mail", "Plano", "Acesso até", "Senha criada", "Último acesso", "Projetos", "Progresso"];

// Ponto e vírgula e marca de acentuação no início, para abrir direto no Excel em português.
export function buildStudentsCsv(list: AccessStudent[]): string {
  const rows = list.map((s) =>
    [
      s.name ?? "",
      s.email ?? "",
      s.subscription_plan || "Sem plano",
      accessUntilLabel(s.access_until),
      passwordLabel(s),
      lastAccessLabel(s.last_access_at),
      String(s.projectCount),
      `${s.progressPct}%`,
    ].map(cell).join(";"),
  );
  return "\uFEFF" + [CSV_HEADER.map(cell).join(";"), ...rows].join("\r\n") + "\r\n";
}
