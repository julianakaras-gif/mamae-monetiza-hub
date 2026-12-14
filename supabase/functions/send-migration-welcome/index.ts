import { createClient, type SupabaseClient } from "npm:@supabase/supabase-js@2";
import { corsHeaders } from "npm:@supabase/supabase-js@2/cors";
import { z } from "npm:zod@3";
import { EmailAPIError } from "npm:@lovable.dev/email-js@0.15.0";
import { sendTemplateEmail } from "../_shared/transactional-email-templates/send-email.ts";
import { authenticateCronRequest } from "../_shared/cron-auth.ts";
import { createPasswordLink } from "../_shared/password-link.ts";
import {
  MAX_ATTEMPTS,
  pendingCount,
  planWelcome,
  startCount,
  WELCOME_BATCH_SIZE,
  WELCOME_PAUSE_MS,
  welcomePlan,
  type WelcomeProfile,
  type WelcomeSend,
} from "../_shared/welcome-queue.ts";

// Envio em segundo plano das boas-vindas da migração.
// Público sempre lido do banco: origem "migracao", ativas e ainda não avisadas. Nunca repete.
// Cada rodada envia poucos e-mails e chama a próxima sozinha, então continua com a página fechada.

declare const EdgeRuntime: { waitUntil(p: Promise<unknown>): void };

const SITE_URL = "https://sejadesperta.lovable.app";
const EPOCH = "1970-01-01T00:00:00.000Z";
const LOCK_MS = 40_000; // duas rodadas nunca correm juntas
const MAX_SLEEP_MS = 100_000; // cada chamada termina antes do tempo máximo da função
const STALLED_MS = 150_000; // sem rodada há esse tempo: a tela ou o relógio de segurança retomam

const BodySchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("status") }),
  z.object({ action: z.literal("start"), expected: z.number().int().min(1) }),
  z.object({ action: z.literal("pause") }),
  z.object({ action: z.literal("tick") }),
]);

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

type Run = {
  status: "idle" | "running" | "paused" | "done";
  started_at: string | null;
  wait_until: string | null;
  last_tick_at: string | null;
  note: string | null;
};
type SendRow = WelcomeSend & { email: string; error: string | null };

const loadRun = async (admin: SupabaseClient): Promise<Run> => {
  const { data, error } = await admin.from("welcome_run")
    .select("status, started_at, wait_until, last_tick_at, note").eq("id", true).single();
  if (error) throw new Error(error.message);
  return data as Run;
};
const patchRun = async (admin: SupabaseClient, patch: Record<string, unknown>) => {
  const { error } = await admin.from("welcome_run").update({ ...patch, updated_at: new Date().toISOString() }).eq("id", true);
  if (error) throw new Error(error.message);
};

const loadAudience = async (admin: SupabaseClient): Promise<WelcomeProfile[]> => {
  const all: WelcomeProfile[] = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await admin.from("profiles")
      .select("id, email, name, subscription_status, subscription_plan, access_until, access_source, migration_email_sent_at")
      .eq("access_source", "migracao").is("migration_email_sent_at", null).order("id").range(from, from + 999);
    if (error) throw new Error(error.message);
    all.push(...((data ?? []) as WelcomeProfile[]));
    if (!data || data.length < 1000) break;
  }
  return all;
};
const loadSends = async (admin: SupabaseClient): Promise<SendRow[]> => {
  const all: SendRow[] = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await admin.from("welcome_sends")
      .select("user_id, email, status, error, attempts, attempted_at").order("user_id").range(from, from + 999);
    if (error) throw new Error(error.message);
    all.push(...((data ?? []) as SendRow[]));
    if (!data || data.length < 1000) break;
  }
  return all;
};

const snapshot = async (admin: SupabaseClient) => {
  const [run, audience, sends] = await Promise.all([loadRun(admin), loadAudience(admin), loadSends(admin)]);
  const plan = planWelcome(audience, sends, Date.now());
  return {
    run: { status: run.status, started_at: run.started_at, wait_until: run.wait_until, last_tick_at: run.last_tick_at, note: run.note },
    sent: sends.filter((s) => s.status === "sent").length,
    suppressed: sends.filter((s) => s.status === "suppressed").length,
    pending: pendingCount(plan),
    failed: plan.failed.length,
    to_send: startCount(plan),
    // Erros com o e-mail e o motivo; "final" quando as tentativas acabaram.
    failures: sends.filter((s) => s.status === "error")
      .map((s) => ({ email: s.email, error: s.error ?? "erro", attempts: s.attempts, final: s.attempts >= MAX_ATTEMPTS })),
    batch_size: WELCOME_BATCH_SIZE,
    pause_seconds: Math.round(WELCOME_PAUSE_MS / 1000),
  };
};

// Uma rodada. Devolve em quanto tempo a próxima deve acontecer, ou null para parar a corrente.
const runTick = async (admin: SupabaseClient): Promise<number | null> => {
  const before = await loadRun(admin);
  if (before.status !== "running") return null;

  // Trava: só uma rodada a cada LOCK_MS. Quem perde a trava encerra a própria corrente.
  const limit = new Date(Date.now() - LOCK_MS).toISOString();
  const claim = admin.from("welcome_run")
    .update({ last_tick_at: new Date().toISOString() })
    .eq("id", true).eq("status", "running");
  const { data: locked, error: lockError } = await (
    before.last_tick_at ? claim.lt("last_tick_at", limit) : claim.is("last_tick_at", null)
  ).select("id");
  if (lockError) throw new Error(lockError.message);
  if (!locked?.length) return null;

  if (before.wait_until) {
    const left = new Date(before.wait_until).getTime() - Date.now();
    if (left > 0) return Math.min(left + 1000, MAX_SLEEP_MS);
  }

  const [audience, sends] = await Promise.all([loadAudience(admin), loadSends(admin)]);
  const attemptsOf = new Map(sends.map((s) => [s.user_id, s.attempts]));
  const plan = planWelcome(audience, sends, Date.now());
  if (plan.ready.length === 0) {
    if (plan.waiting > 0) return MAX_SLEEP_MS;
    await patchRun(admin, { status: "done", wait_until: null });
    return null;
  }

  for (const person of plan.ready.slice(0, WELCOME_BATCH_SIZE)) {
    if ((await loadRun(admin)).status !== "running") return null; // pausado no meio da rodada

    const attempts = attemptsOf.get(person.id) ?? 0;
    const email = person.email!;
    const { error: claimError } = await admin.from("welcome_sends").upsert(
      { user_id: person.id, email, status: "sending", error: null, attempts, attempted_at: new Date().toISOString() },
      { onConflict: "user_id" },
    );
    if (claimError) throw new Error(claimError.message);
    const finish = async (patch: Record<string, unknown>) => {
      const { error } = await admin.from("welcome_sends").update(patch).eq("user_id", person.id);
      if (error) console.error("send-migration-welcome: registro não gravado", person.id, error.message);
    };

    try {
      const link = await createPasswordLink(admin, email, SITE_URL + "/reset-password");
      const result = await sendTemplateEmail("migration-welcome", email, {
        templateData: { name: person.name ?? "", plan: welcomePlan(person), link, accessUntil: person.access_until },
        // Chave fixa por aluna: uma nova tentativa nunca vira um segundo e-mail.
        idempotencyKey: `migration-welcome-${person.id}`,
      });
      if (!result.sent) {
        await finish({ status: "suppressed", error: "Destinatária bloqueada (descadastro ou devolução)" });
        continue;
      }
      const now = new Date().toISOString();
      await finish({ status: "sent", sent_at: now, error: null });
      // Só marca a data do aviso: datas de acesso e plano não são tocados.
      const { error: markError } = await admin.from("profiles").update({ migration_email_sent_at: now }).eq("id", person.id);
      if (markError) console.error("send-migration-welcome: marca não gravada", person.id, markError.message);
    } catch (e) {
      const api = e instanceof EmailAPIError ? e : null;
      if (api?.status === 429) {
        // Limite do serviço: ninguém é perdido. A aluna volta para a fila e o envio espera.
        const seconds = Math.max(api.retryAfterSeconds ?? 60, 60);
        await finish({ status: "error", error: "Limite de envio atingido, aguardando", attempts, attempted_at: EPOCH });
        await patchRun(admin, { wait_until: new Date(Date.now() + seconds * 1000).toISOString(), note: `Limite de envio atingido. Esperando ${seconds} segundos.` });
        return Math.min(seconds * 1000, MAX_SLEEP_MS);
      }
      if (api && (api.code === "domain_not_verified" || api.code === "emails_disabled")) {
        const note = api.code === "emails_disabled" ? "Os e-mails do projeto estão desativados." : "O domínio de e-mail ainda não está verificado.";
        await finish({ status: "error", error: note, attempts, attempted_at: EPOCH });
        await patchRun(admin, { status: "paused", note: `Envio pausado: ${note}` });
        return null;
      }
      await finish({
        status: "error",
        error: (e instanceof Error ? e.message : "erro inesperado").slice(0, 500),
        attempts: attempts + 1,
        attempted_at: new Date().toISOString(),
      });
    }
  }

  await patchRun(admin, { wait_until: null, note: null });
  return WELCOME_PAUSE_MS;
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "Método não permitido" }, 405);

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const anonKey = Deno.env.get("SUPABASE_ANON_KEY")!;

    let rawBody: unknown;
    try {
      rawBody = await req.json();
    } catch {
      return json({ error: "JSON inválido" }, 400);
    }
    const parsed = BodySchema.safeParse(rawBody);
    if (!parsed.success) return json({ error: "Dados inválidos", fields: parsed.error.flatten().fieldErrors }, 400);
    const body = parsed.data;

    const admin = createClient(supabaseUrl, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });

    // Roda uma rodada em segundo plano e agenda a próxima chamando esta mesma função.
    const tickAndChain = async () => {
      try {
        const next = await runTick(admin);
        if (next === null) return;
        await sleep(next);
        const secret = Deno.env.get("LOVABLE_CRON_SECRET");
        if (!secret) return;
        await fetch(`${supabaseUrl}/functions/v1/send-migration-welcome`, {
          method: "POST",
          headers: { Authorization: `Bearer ${secret}`, apikey: anonKey, "Content-Type": "application/json" },
          body: JSON.stringify({ action: "tick" }),
        });
      } catch (e) {
        console.error("send-migration-welcome tick", e);
      }
    };

    // SECURITY: "tick" só aceita o segredo interno de agendamento (a própria função e o relógio de segurança).
    if (body.action === "tick") {
      const denied = authenticateCronRequest(req);
      if (denied) return denied;
      EdgeRuntime.waitUntil(tickAndChain());
      return json({ ok: true }, 202);
    }

    // SECURITY: as demais ações só para administradora logada (mesma checagem do import-students).
    const authHeader = req.headers.get("Authorization");
    if (!authHeader) return json({ error: "Forbidden" }, 403);
    const asCaller = createClient(supabaseUrl, anonKey, { global: { headers: { Authorization: authHeader } } });
    const { data: { user }, error: userError } = await asCaller.auth.getUser();
    if (userError || !user) return json({ error: "Forbidden" }, 403);
    const { data: callerProfile, error: callerError } = await asCaller
      .from("profiles").select("is_admin").eq("id", user.id).maybeSingle();
    if (callerError || !callerProfile?.is_admin) return json({ error: "Forbidden" }, 403);

    if (body.action === "start") {
      const current = await snapshot(admin);
      if (current.run.status === "running") return json({ error: "O envio já está em andamento.", ...current });
      // O número confirmado na tela precisa ser exatamente o número que o servidor vai enviar.
      if (current.to_send !== body.expected) {
        return json({ error: `O número de destinatárias mudou: agora são ${current.to_send}. Confira e confirme de novo.`, ...current });
      }
      // Iniciar tenta de novo quem tinha falhado.
      const { error: resetError } = await admin.from("welcome_sends")
        .update({ attempts: 0, attempted_at: EPOCH }).eq("status", "error");
      if (resetError) throw new Error(resetError.message);
      await patchRun(admin, {
        status: "running", started_by: user.id, started_at: new Date().toISOString(),
        wait_until: null, last_tick_at: null, note: null,
      });
      EdgeRuntime.waitUntil(tickAndChain());
      return json(await snapshot(admin));
    }

    if (body.action === "pause") {
      const run = await loadRun(admin);
      if (run.status === "running") await patchRun(admin, { status: "paused", note: "Envio pausado por você." });
      return json(await snapshot(admin));
    }

    // status: se o envio está rodando mas ficou sem rodada, retoma sozinho.
    const current = await snapshot(admin);
    const last = current.run.last_tick_at ? new Date(current.run.last_tick_at).getTime() : 0;
    if (current.run.status === "running" && Date.now() - last > STALLED_MS) EdgeRuntime.waitUntil(tickAndChain());
    return json(current);
  } catch (e) {
    console.error("send-migration-welcome", e);
    return json({ error: "Erro interno" }, 500);
  }
});
