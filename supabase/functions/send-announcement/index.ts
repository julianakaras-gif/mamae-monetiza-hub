import { createClient } from "npm:@supabase/supabase-js@2";
import { corsHeaders } from "npm:@supabase/supabase-js@2/cors";
import { z } from "npm:zod@3";
import { EmailAPIError } from "npm:@lovable.dev/email-js@0.15.0";
import { sendTemplateEmail } from "../_shared/transactional-email-templates/send-email.ts";
import { pendingRecipients, type SendRow } from "../_shared/email-text.ts";

// Envio de aviso por e-mail só para alunas migradas (access_source "migracao").
// A lista de destinatárias vem sempre do banco, nunca do navegador.
const BATCH_SIZE = 10;
const EPOCH = "1970-01-01T00:00:00.000Z";

const Content = { subject: z.string().trim().min(1).max(200), body: z.string().trim().min(1).max(20000) };
const BodySchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("status") }),
  z.object({ action: z.literal("test"), ...Content }),
  z.object({ action: z.literal("start"), ...Content }),
  z.object({ action: z.literal("send_batch"), announcement_id: z.string().uuid(), run_started_at: z.string().datetime() }),
]);

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });

type Audience = { id: string; email: string; name: string | null };

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "Método não permitido" }, 405);

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const anonKey = Deno.env.get("SUPABASE_ANON_KEY")!;

    // SECURITY: só administradora logada (mesma checagem do import-students).
    const authHeader = req.headers.get("Authorization");
    if (!authHeader) return json({ error: "Forbidden" }, 403);
    const asCaller = createClient(supabaseUrl, anonKey, { global: { headers: { Authorization: authHeader } } });
    const { data: { user }, error: userError } = await asCaller.auth.getUser();
    if (userError || !user) return json({ error: "Forbidden" }, 403);
    const { data: callerProfile, error: callerError } = await asCaller
      .from("profiles").select("is_admin, name, email").eq("id", user.id).maybeSingle();
    if (callerError || !callerProfile?.is_admin) return json({ error: "Forbidden" }, 403);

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

    const loadAudience = async (): Promise<Audience[]> => {
      const all: Audience[] = [];
      for (let from = 0; ; from += 1000) {
        const { data, error } = await admin.from("profiles").select("id, email, name")
          .eq("access_source", "migracao").not("email", "is", null).order("id").range(from, from + 999);
        if (error) throw new Error(error.message);
        all.push(...((data ?? []) as Audience[]).filter((p) => !!p.email));
        if (!data || data.length < 1000) break;
      }
      return all;
    };
    const loadSends = async (announcementId: string): Promise<SendRow[]> => {
      const all: SendRow[] = [];
      for (let from = 0; ; from += 1000) {
        const { data, error } = await admin.from("announcement_sends").select("user_id, status, attempted_at")
          .eq("announcement_id", announcementId).order("id").range(from, from + 999);
        if (error) throw new Error(error.message);
        all.push(...((data ?? []) as SendRow[]));
        if (!data || data.length < 1000) break;
      }
      return all;
    };
    const totals = (audience: Audience[], sends: SendRow[]) => {
      const ids = new Set(audience.map((a) => a.id));
      const mine = sends.filter((s) => ids.has(s.user_id));
      const sent = mine.filter((s) => s.status === "sent").length;
      const suppressed = mine.filter((s) => s.status === "suppressed").length;
      const errors = mine.filter((s) => s.status === "error").length;
      return { audience: audience.length, sent, suppressed, errors, pending: audience.length - sent - suppressed };
    };

    if (body.action === "status") {
      const audience = await loadAudience();
      const { data: last, error } = await admin.from("announcements")
        .select("id, subject, body, created_at").order("created_at", { ascending: false }).limit(1).maybeSingle();
      if (error) throw new Error(error.message);
      return json({
        audience: audience.length,
        admin_email: user.email,
        last: last ? { ...last, ...totals(audience, await loadSends(last.id)) } : null,
      });
    }

    if (body.action === "test") {
      if (!user.email) return json({ ok: false, error: "Sua conta não tem e-mail." });
      try {
        const result = await sendTemplateEmail("announcement", user.email, {
          templateData: { subject: body.subject, body: body.body, name: callerProfile.name ?? "" },
        });
        return json(result.sent ? { ok: true, email: user.email } : { ok: false, error: "Seu e-mail está bloqueado para envios (descadastro ou devolução)." });
      } catch (e) {
        return json({ ok: false, error: e instanceof Error ? e.message : "erro inesperado" });
      }
    }

    if (body.action === "start") {
      // O mesmo aviso (mesmo assunto e texto) é sempre o mesmo registro: continuar nunca reenvia.
      const { data: same, error: findError } = await admin.from("announcements").select("id")
        .eq("subject", body.subject).eq("body", body.body).order("created_at", { ascending: false }).limit(1).maybeSingle();
      if (findError) throw new Error(findError.message);
      let id = same?.id as string | undefined;
      if (!id) {
        const { data: created, error } = await admin.from("announcements")
          .insert({ subject: body.subject, body: body.body, created_by: user.id }).select("id").single();
        if (error) throw new Error(error.message);
        id = created.id;
      }
      const audience = await loadAudience();
      return json({ announcement_id: id, run_started_at: new Date().toISOString(), ...totals(audience, await loadSends(id!)) });
    }

    // send_batch
    const { data: announcement, error: annError } = await admin.from("announcements")
      .select("id, subject, body").eq("id", body.announcement_id).maybeSingle();
    if (annError) throw new Error(annError.message);
    if (!announcement) return json({ error: "Aviso não encontrado" }, 404);

    const audience = await loadAudience();
    const pending = pendingRecipients(audience, await loadSends(announcement.id), body.run_started_at);
    const batch = pending.slice(0, BATCH_SIZE);
    let processed = 0;
    let retryAfter: number | null = null;
    let fatal: string | null = null;

    for (const person of batch) {
      const key = { announcement_id: announcement.id, user_id: person.id };
      const { error: claimError } = await admin.from("announcement_sends").upsert(
        { ...key, email: person.email, status: "sending", error: null, attempted_at: new Date().toISOString() },
        { onConflict: "announcement_id,user_id" },
      );
      if (claimError) throw new Error(claimError.message);
      const finish = (patch: Record<string, unknown>) =>
        admin.from("announcement_sends").update(patch).eq("announcement_id", announcement.id).eq("user_id", person.id);
      try {
        const result = await sendTemplateEmail("announcement", person.email, {
          templateData: { subject: announcement.subject, body: announcement.body, name: person.name ?? "" },
          idempotencyKey: `announcement-${announcement.id}-${person.id}`,
        });
        if (result.sent) await finish({ status: "sent", sent_at: new Date().toISOString() });
        else await finish({ status: "suppressed", error: "Destinatária bloqueada (descadastro ou devolução)" });
        processed++;
      } catch (e) {
        const api = e instanceof EmailAPIError ? e : null;
        if (api?.status === 429) {
          // Limite de envio: a aluna volta para a fila e a página espera antes de continuar.
          retryAfter = api.retryAfterSeconds ?? 60;
          await finish({ status: "error", error: "Limite de envio atingido, aguardando", attempted_at: EPOCH });
          break;
        }
        if (api && (api.code === "domain_not_verified" || api.code === "emails_disabled")) {
          fatal = api.code === "emails_disabled" ? "Os e-mails do projeto estão desativados." : "O domínio de e-mail ainda não está verificado.";
          await finish({ status: "error", error: fatal, attempted_at: EPOCH });
          break;
        }
        await finish({ status: "error", error: (e instanceof Error ? e.message : "erro inesperado").slice(0, 500) });
        processed++;
      }
    }

    const after = totals(audience, await loadSends(announcement.id));
    return json({ ...after, remaining: pending.length - processed, retry_after: retryAfter, fatal });
  } catch (e) {
    console.error("send-announcement", e);
    return json({ error: "Erro interno" }, 500);
  }
});
