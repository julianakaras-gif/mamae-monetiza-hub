import { describe, expect, it } from "vitest";
import {
  isWelcomeAudience,
  MAX_ATTEMPTS,
  pendingCount,
  planWelcome,
  RETRY_DELAY_MS,
  startCount,
  welcomePlan,
  type WelcomeProfile,
  type WelcomeSend,
} from "../../supabase/functions/_shared/welcome-queue";

const NOW = new Date("2026-12-14T15:00:00Z").getTime();
const ago = (ms: number) => new Date(NOW - ms).toISOString();

const profile = (over: Partial<WelcomeProfile> = {}): WelcomeProfile => ({
  id: "a",
  email: "ana@example.com",
  name: "Ana",
  subscription_status: "active",
  subscription_plan: "vitalicia",
  access_until: "2027-06-15T02:59:59.000Z",
  access_source: "migracao",
  migration_email_sent_at: null,
  ...over,
});
const send = (over: Partial<WelcomeSend> = {}): WelcomeSend => ({
  user_id: "a", status: "error", attempts: 1, attempted_at: ago(0), ...over,
});

describe("público das boas-vindas da migração", () => {
  it("recebe: migrada, ativa e ainda não avisada", () => {
    expect(isWelcomeAudience(profile(), NOW)).toBe(true);
  });
  it("nunca repete para quem já foi avisada", () => {
    expect(isWelcomeAudience(profile({ migration_email_sent_at: "2026-12-13T12:00:00Z" }), NOW)).toBe(false);
  });
  it("só origem migracao", () => {
    expect(isWelcomeAudience(profile({ access_source: "kiwify" }), NOW)).toBe(false);
    expect(isWelcomeAudience(profile({ access_source: null }), NOW)).toBe(false);
  });
  it("só ativas, com acesso ainda válido", () => {
    expect(isWelcomeAudience(profile({ subscription_status: "inactive" }), NOW)).toBe(false);
    expect(isWelcomeAudience(profile({ access_until: "2026-12-01T00:00:00Z" }), NOW)).toBe(false);
  });
  it("usa a versão anual só para o plano anual", () => {
    expect(welcomePlan({ subscription_plan: "anual" })).toBe("anual");
    expect(welcomePlan({ subscription_plan: "vitalicia" })).toBe("vitalicia");
  });
});

describe("fila das boas-vindas", () => {
  it("quem já recebeu ou está bloqueada não volta para a fila", () => {
    const plan = planWelcome(
      [profile({ id: "a" }), profile({ id: "b" }), profile({ id: "c" })],
      [send({ user_id: "a", status: "sent" }), send({ user_id: "b", status: "suppressed" })],
      NOW,
    );
    expect(plan.ready.map((p) => p.id)).toEqual(["c"]);
    expect(startCount(plan)).toBe(1);
  });

  it("erro espera antes de tentar de novo e ninguém é perdido", () => {
    const recent = planWelcome([profile()], [send({ attempted_at: ago(60_000) })], NOW);
    expect(recent.ready).toHaveLength(0);
    expect(pendingCount(recent)).toBe(1);
    const later = planWelcome([profile()], [send({ attempted_at: ago(RETRY_DELAY_MS) })], NOW);
    expect(later.ready).toHaveLength(1);
  });

  it("limite do serviço de e-mail devolve a aluna para a fila na hora de continuar", () => {
    const plan = planWelcome([profile()], [send({ attempts: 0, attempted_at: "1970-01-01T00:00:00.000Z" })], NOW);
    expect(plan.ready).toHaveLength(1);
  });

  it("depois das tentativas vira falha, fora dos pendentes, mas volta ao iniciar de novo", () => {
    const plan = planWelcome([profile()], [send({ attempts: MAX_ATTEMPTS, attempted_at: ago(RETRY_DELAY_MS * 5) })], NOW);
    expect(plan.failed).toEqual(["a"]);
    expect(pendingCount(plan)).toBe(0);
    expect(startCount(plan)).toBe(1);
  });

  it("envio em andamento não é enviado em dobro; interrompido volta depois", () => {
    const running = planWelcome([profile()], [send({ status: "sending", attempts: 0, attempted_at: ago(30_000) })], NOW);
    expect(running.ready).toHaveLength(0);
    expect(running.waiting).toBe(1);
    const stale = planWelcome([profile()], [send({ status: "sending", attempts: 0, attempted_at: ago(11 * 60_000) })], NOW);
    expect(stale.ready).toHaveLength(1);
  });
});
