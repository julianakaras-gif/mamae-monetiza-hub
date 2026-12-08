import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

// Produto "desperta." na Kiwify (assinatura mensal/anual)
const APP_PRODUCT_IDS = ["5ae0cce0-f2f4-11f1-9134-5bda1cbc0381"];
const SITE_URL = "https://sejadesperta.lovable.app";

const GRANT_EVENTS = ["order_approved", "compra_aprovada", "paid", "approved", "subscription_renewed"];
const REVOKE_EVENTS = ["order_refunded", "compra_reembolsada", "refunded", "chargeback", "chargedback"];
const CANCEL_EVENTS = ["subscription_canceled", "subscription_cancelled"];

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

async function hmacSha1Hex(key: string, msg: string): Promise<string> {
  const k = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(key),
    { name: "HMAC", hash: "SHA-1" },
    false,
    ["sign"],
  );
  const sig = await crypto.subtle.sign("HMAC", k, new TextEncoder().encode(msg));
  return [...new Uint8Array(sig)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

function safeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let r = 0;
  for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return r === 0;
}

function randomPassword(): string {
  const bytes = new Uint8Array(24);
  crypto.getRandomValues(bytes);
  return btoa(String.fromCharCode(...bytes)) + "Aa1!";
}

serve(async (req) => {
  if (req.method !== "POST") return json({ error: "Método não permitido" }, 405);

  const token = Deno.env.get("KIWIFY_WEBHOOK_TOKEN");
  if (!token) return json({ error: "Webhook não configurado" }, 500);

  // SECURITY: a Kiwify assina o corpo bruto com HMAC-SHA1 usando o token do webhook (?signature=)
  const raw = await req.text();
  const signature = (new URL(req.url).searchParams.get("signature") || "").toLowerCase();
  const cleanToken = token.trim();
  const expected = await hmacSha1Hex(cleanToken, raw);
  if (!signature || !safeEqual(signature, expected)) {
    // DIAGNÓSTICO TEMPORÁRIO (não registra o token nem a assinatura)
    let reser = false;
    try {
      reser = safeEqual(signature, await hmacSha1Hex(cleanToken, JSON.stringify(JSON.parse(raw))));
    } catch (_e) {
      reser = false;
    }
    console.log(
      JSON.stringify({
        diag: "kiwify-signature",
        sigLen: signature.length,
        tokenLen: token.length,
        tokenHadSpaces: token !== cleanToken,
        rawLen: raw.length,
        matchReserialized: reser,
        queryKeys: [...new URL(req.url).searchParams.keys()],
        contentType: req.headers.get("content-type"),
      }),
    );
    return json({ error: "Assinatura inválida" }, 401);
  }

  let p: any;
  try {
    p = JSON.parse(raw);
  } catch {
    return json({ error: "JSON inválido" }, 400);
  }

  const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
  const admin = createClient(supabaseUrl, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);

  const event = String(p.webhook_event_type || p.order_status || "").toLowerCase();
  const orderId = String(p.order_id || p.id || "").slice(0, 200) || null;
  const productId = String(p.Product?.product_id || p.product_id || "");
  const email = String(p.Customer?.email || "")
    .trim()
    .toLowerCase();
  const fullName =
    String(p.Customer?.full_name || p.Customer?.first_name || "")
      .trim()
      .slice(0, 200) || null;
  const phone =
    String(p.Customer?.mobile || "")
      .trim()
      .slice(0, 40) || null;
  const subscriptionId = String(p.subscription_id || p.Subscription?.id || "").slice(0, 200) || null;
  const nextPayment = p.Subscription?.next_payment ? new Date(p.Subscription.next_payment) : null;
  const frequency = String(p.Subscription?.plan?.frequency || p.Subscription?.plan?.name || "").toLowerCase();
  const plan = /year|annual|anual/.test(frequency) ? "anual" : "mensal";

  // Registro de todo evento recebido (auditoria + evita processar o mesmo evento duas vezes)
  const { error: logError } = await admin.from("kiwify_events").insert({
    order_id: orderId,
    event_type: event || "desconhecido",
    email: email || null,
    product_id: productId || null,
    payload: p,
  });
  if (logError?.code === "23505") return json({ ok: true, duplicado: true });

  // Se algo falhar depois de registrar, apaga o registro para a Kiwify poder reenviar
  const fail = async (msg: string) => {
    if (orderId)
      await admin
        .from("kiwify_events")
        .delete()
        .eq("order_id", orderId)
        .eq("event_type", event || "desconhecido");
    return json({ error: msg }, 500);
  };

  if (!APP_PRODUCT_IDS.includes(productId)) return json({ ok: true, ignorado: "outro produto" });
  if (!email || !email.includes("@")) return json({ ok: true, ignorado: "sem e-mail" });

  // Procura a aluna pelo e-mail
  let userId: string | null = null;
  const emailPattern = email.replace(/[\\%_]/g, (c) => "\\" + c);
  const { data: prof } = await admin.from("profiles").select("id").ilike("email", emailPattern).limit(1).maybeSingle();
  if (prof?.id) userId = prof.id;

  if (GRANT_EVENTS.includes(event)) {
    let isNew = false;
    if (!userId) {
      const { data: created, error: createError } = await admin.auth.admin.createUser({
        email,
        password: randomPassword(),
        email_confirm: true,
        user_metadata: { name: fullName },
      });
      if (created?.user) {
        userId = created.user.id;
        isNew = true;
      } else {
        // Já existe no login, mas sem perfil com esse e-mail: procura na lista
        for (let page = 1; page <= 20 && !userId; page++) {
          const { data: list } = await admin.auth.admin.listUsers({ page, perPage: 1000 });
          const found = list?.users?.find((u) => (u.email || "").toLowerCase() === email);
          if (found) userId = found.id;
          if (!list?.users?.length || list.users.length < 1000) break;
        }
        if (!userId) return await fail("Não foi possível criar a conta: " + (createError?.message || ""));
      }
    }

    const update: Record<string, unknown> = {
      id: userId,
      email,
      subscription_status: "active",
      subscription_plan: plan,
      access_until: null,
      access_source: "kiwify",
      kiwify_subscription_id: subscriptionId,
    };
    if (isNew) {
      update.name = fullName;
      update.phone = phone;
    }
    const { error: upError } = await admin.from("profiles").upsert(update, { onConflict: "id" });
    if (upError) return await fail("Erro ao liberar acesso: " + upError.message);

    if (isNew) {
      // Envia o e-mail para a aluna criar a senha
      const anon = createClient(supabaseUrl, Deno.env.get("SUPABASE_ANON_KEY")!);
      await anon.auth.resetPasswordForEmail(email, { redirectTo: SITE_URL + "/reset-password" });
    }
    return json({ ok: true, acesso: "liberado", nova_conta: isNew });
  }

  if (!userId) return json({ ok: true, ignorado: "aluna não encontrada" });

  if (REVOKE_EVENTS.includes(event)) {
    await admin.from("profiles").update({ subscription_status: "inactive", access_until: null }).eq("id", userId);
    return json({ ok: true, acesso: "bloqueado" });
  }

  if (CANCEL_EVENTS.includes(event)) {
    // Cancelou a assinatura: mantém o acesso até o fim do período já pago, se a Kiwify informar
    if (nextPayment && !isNaN(nextPayment.getTime()) && nextPayment.getTime() > Date.now()) {
      await admin.from("profiles").update({ access_until: nextPayment.toISOString() }).eq("id", userId);
      return json({ ok: true, acesso: "até " + nextPayment.toISOString() });
    }
    await admin.from("profiles").update({ subscription_status: "inactive" }).eq("id", userId);
    return json({ ok: true, acesso: "bloqueado" });
  }

  // subscription_late e outros: só registra
  return json({ ok: true, registrado: event });
});
