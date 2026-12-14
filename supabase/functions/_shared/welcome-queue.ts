// Regras puras da fila de boas-vindas da migração (sem banco e sem Deno),
// usadas pela função send-migration-welcome e pelos testes.
import { hasActiveAccess } from "./access.ts";

export const WELCOME_BATCH_SIZE = 8; // e-mails por rodada
export const WELCOME_PAUSE_MS = 50_000; // pausa entre rodadas
export const MAX_ATTEMPTS = 3; // tentativas com erro antes de virar falha
export const RETRY_DELAY_MS = 10 * 60_000; // espera antes de tentar de novo um erro
export const STALE_SENDING_MS = 10 * 60_000; // envio interrompido no meio volta para a fila

export type WelcomeProfile = {
  id: string;
  email: string | null;
  name: string | null;
  subscription_status: string | null;
  subscription_plan: string | null;
  access_until: string | null;
  access_source: string | null;
  migration_email_sent_at: string | null;
};

export type WelcomeSend = {
  user_id: string;
  status: string;
  attempts: number;
  attempted_at: string;
};

// Público: só origem "migracao", com acesso ativo, com e-mail e ainda não avisada.
export function isWelcomeAudience(p: WelcomeProfile, now: number): boolean {
  return p.access_source === "migracao" && !!p.email && !p.migration_email_sent_at && hasActiveAccess(p, now);
}

// Versão do e-mail conforme o plano gravado: anual ou, nos demais casos, vitalícia.
export function welcomePlan(p: Pick<WelcomeProfile, "subscription_plan">): "anual" | "vitalicia" {
  return p.subscription_plan === "anual" ? "anual" : "vitalicia";
}

export type WelcomePlan = {
  ready: WelcomeProfile[]; // podem receber agora
  waiting: number; // vão receber, mas ainda esperam (nova tentativa ou envio em andamento)
  failed: string[]; // esgotaram as tentativas
};

export function planWelcome(profiles: WelcomeProfile[], sends: WelcomeSend[], now: number): WelcomePlan {
  const byUser = new Map(sends.map((s) => [s.user_id, s]));
  const plan: WelcomePlan = { ready: [], waiting: 0, failed: [] };
  for (const p of profiles) {
    if (!isWelcomeAudience(p, now)) continue;
    const s = byUser.get(p.id);
    if (!s) {
      plan.ready.push(p);
      continue;
    }
    // Quem já recebeu ou está bloqueada nunca volta para a fila.
    if (s.status === "sent" || s.status === "suppressed") continue;
    const age = now - new Date(s.attempted_at).getTime();
    if (s.status === "sending") {
      if (age >= STALE_SENDING_MS) plan.ready.push(p);
      else plan.waiting++;
      continue;
    }
    if (s.attempts >= MAX_ATTEMPTS) {
      plan.failed.push(p.id);
      continue;
    }
    if (age >= RETRY_DELAY_MS) plan.ready.push(p);
    else plan.waiting++;
  }
  return plan;
}

// Quantas ainda vão receber (falhas ficam de fora até a administradora iniciar de novo).
export function pendingCount(plan: WelcomePlan): number {
  return plan.ready.length + plan.waiting;
}

// Quantas receberiam se a administradora iniciasse agora: iniciar tenta de novo as falhas.
export function startCount(plan: WelcomePlan): number {
  return pendingCount(plan) + plan.failed.length;
}
