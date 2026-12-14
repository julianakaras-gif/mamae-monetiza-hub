// Regras puras da importação de alunas (sem acesso a banco), usadas pela função e pelos testes.

export type ExistingProfile = {
  subscription_status: string | null;
  access_until: string | null;
  access_source: string | null;
};

export type AccessDecision = {
  resultado: "criada" | "atualizada" | "ja_assinante";
  access_until: string | null;
};

export function normalizeEmail(value: unknown): string {
  return typeof value === "string" ? value.replace(/\s+/g, "").toLowerCase() : "";
}

// Fim do dia (23:59:59) no horário de Brasília (UTC-3, sem horário de verão), em ISO UTC.
export function endOfDayBrasilia(date: unknown): string | null {
  if (typeof date !== "string") return null;
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date.trim());
  if (!m) return null;
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const check = new Date(Date.UTC(y, mo - 1, d));
  if (check.getUTCFullYear() !== y || check.getUTCMonth() !== mo - 1 || check.getUTCDate() !== d) return null;
  return new Date(`${m[1]}-${m[2]}-${m[3]}T23:59:59-03:00`).toISOString();
}

// Assinatura ativa paga: ativa e sem data de fim, ou ativa vinda da Kiwify.
export function isPaidSubscriber(profile: ExistingProfile): boolean {
  if (profile.subscription_status !== "active") return false;
  return profile.access_until === null || profile.access_source === "kiwify";
}

export function decideAccess(
  exists: boolean,
  profile: ExistingProfile | null,
  acessoAteIso: string,
): AccessDecision {
  if (!exists) return { resultado: "criada", access_until: acessoAteIso };
  if (profile && isPaidSubscriber(profile)) {
    return { resultado: "ja_assinante", access_until: profile.access_until };
  }
  const current = profile?.access_until ? new Date(profile.access_until).getTime() : NaN;
  const wanted = new Date(acessoAteIso).getTime();
  const best = !isNaN(current) && current > wanted ? new Date(current).toISOString() : acessoAteIso;
  return { resultado: "atualizada", access_until: best };
}

// Reenvio das boas-vindas para quem já recebeu: só para testes, em listas pequenas, para nunca disparar em massa.
export const MAX_RESEND_STUDENTS = 5;

export function canResend(totalStudents: number): boolean {
  return totalStudents >= 1 && totalStudents <= MAX_RESEND_STUDENTS;
}

// Decide se esta aluna recebe o e-mail de boas-vindas nesta importação.
export function shouldSendWelcome(opts: {
  sendEmail: boolean;
  alreadySent: boolean;
  resend: boolean;
  totalStudents: number;
}): boolean {
  if (!opts.sendEmail) return false;
  if (!opts.alreadySent) return true;
  return opts.resend && canResend(opts.totalStudents);
}
