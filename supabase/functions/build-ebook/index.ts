import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import Anthropic from "npm:@anthropic-ai/sdk";
import { corsHeaders } from "npm:@supabase/supabase-js@2/cors";
import { z } from "npm:zod@3";
import { describeAiError } from "../_shared/ai-messages.ts";
import {
  buildEbookUserPrompt,
  buildTranscript,
  countLiraReplies,
  DAILY_BUILD_LIMIT,
  dayStartBrasilia,
  EBOOK_MAX_TOKENS,
  EBOOK_SCHEMA,
  EBOOK_SYSTEM,
  MIN_LIRA_REPLIES,
  normalizeEbook,
  sourceFingerprint,
} from "../_shared/ebook.ts";

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });

const Body = z.object({ session_id: z.string().uuid() });

async function sha256(text: string): Promise<string> {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return Array.from(new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, "0")).join("");
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "Método não permitido" }, 405);

  try {
    const authHeader = req.headers.get("Authorization");
    if (!authHeader?.startsWith("Bearer ")) return json({ error: "Não autorizado" }, 401);

    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const userClient = createClient(supabaseUrl, Deno.env.get("SUPABASE_ANON_KEY")!, {
      global: { headers: { Authorization: authHeader } },
    });
    const { data: claimsData, error: claimsError } = await userClient.auth.getClaims(authHeader.replace("Bearer ", ""));
    if (claimsError || !claimsData?.claims) return json({ error: "Não autorizado" }, 401);
    const userId = claimsData.claims.sub as string;

    const admin = createClient(supabaseUrl, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);

    // Mesma regra de acesso do chat: assinatura ativa e dentro da data de fim.
    const { data: profile } = await admin
      .from("profiles")
      .select("subscription_status, access_until, name, company_name")
      .eq("id", userId)
      .maybeSingle();
    const accessExpired = !!profile?.access_until && new Date(profile.access_until).getTime() <= Date.now();
    if (profile?.subscription_status !== "active" || accessExpired) return json({ error: "Assinatura inativa" }, 403);

    const parsed = Body.safeParse(await req.json().catch(() => null));
    if (!parsed.success) return json({ error: "Requisição inválida" }, 400);
    const { session_id } = parsed.data;

    // A conversa precisa ser da própria aluna e ser da Lira.
    const { data: session } = await admin
      .from("agent_sessions")
      .select("id, project_id")
      .eq("id", session_id)
      .eq("user_id", userId)
      .eq("agent_id", "lira")
      .maybeSingle();
    if (!session) return json({ error: "Conversa não encontrada" }, 403);

    const { data: msgs } = await admin
      .from("messages")
      .select("role, content")
      .eq("session_id", session_id)
      .in("role", ["user", "assistant"])
      .order("created_at", { ascending: true })
      .limit(400);
    const messages = (msgs ?? []).map((m) => ({ role: String(m.role), content: String(m.content ?? "").slice(0, 20000) }));
    if (countLiraReplies(messages) < MIN_LIRA_REPLIES) {
      return json({ error: "A Lira ainda não escreveu conteúdo suficiente para montar o e-book." }, 400);
    }

    let projectName = "";
    let aliceSummary = "";
    if (session.project_id) {
      const [{ data: project }, { data: alice }] = await Promise.all([
        admin.from("projects").select("name").eq("id", session.project_id).eq("user_id", userId).maybeSingle(),
        admin
          .from("agent_outputs")
          .select("summary")
          .eq("user_id", userId)
          .eq("project_id", session.project_id)
          .eq("agent_id", "alice")
          .order("created_at", { ascending: false })
          .limit(1)
          .maybeSingle(),
      ]);
      projectName = project?.name ?? "";
      aliceSummary = String(alice?.summary ?? "").slice(0, 8000);
    }
    const brand = String(profile?.company_name ?? "").trim().slice(0, 120);
    const author = String(profile?.name ?? "").trim().slice(0, 120);

    const hash = await sha256(sourceFingerprint({ messages, aliceSummary, brand, author }));

    // Conversa igual à da última montagem: devolve a que já está guardada, sem chamar a IA.
    const { data: cached } = await admin
      .from("ebook_builds")
      .select("content")
      .eq("user_id", userId)
      .eq("session_id", session_id)
      .eq("source_hash", hash)
      .eq("status", "ok")
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    if (cached?.content) return json({ ebook: cached.content, cached: true });

    const { count } = await admin
      .from("ebook_builds")
      .select("id", { count: "exact", head: true })
      .eq("user_id", userId)
      .gte("created_at", dayStartBrasilia());
    if ((count ?? 0) >= DAILY_BUILD_LIMIT) {
      return json({ error: `Você já montou o e-book ${DAILY_BUILD_LIMIT} vezes hoje. Tente de novo amanhã.` }, 429);
    }

    const ANTHROPIC_API_KEY = Deno.env.get("ANTHROPIC_API_KEY");
    if (!ANTHROPIC_API_KEY) return json({ error: "A montagem do e-book não está configurada." }, 500);
    const AI_MODEL = Deno.env.get("AI_MODEL") || "claude-haiku-5-5";

    const { data: build, error: buildError } = await admin
      .from("ebook_builds")
      .insert({ user_id: userId, project_id: session.project_id, session_id, source_hash: hash })
      .select("id")
      .single();
    if (buildError || !build) return json({ error: "Não consegui iniciar a montagem. Tente de novo." }, 500);

    const userPrompt = buildEbookUserPrompt({
      projectName,
      brand,
      author,
      aliceSummary,
      transcript: buildTranscript(messages),
    });

    const client = new Anthropic({ apiKey: ANTHROPIC_API_KEY, maxRetries: 0 });
    const attempt = async () => {
      const stream = client.messages.stream({
        model: AI_MODEL,
        max_tokens: EBOOK_MAX_TOKENS,
        system: EBOOK_SYSTEM,
        messages: [{ role: "user", content: userPrompt }],
        output_config: { format: { type: "json_schema", schema: EBOOK_SCHEMA } },
      } as any);
      const final: any = await stream.finalMessage();
      if (final.stop_reason === "refusal") throw new Error("refusal");
      if (final.stop_reason === "max_tokens") throw new Error("max_tokens");
      const text = (final.content || []).filter((b: any) => b.type === "text").map((b: any) => b.text).join("");
      const ebook = normalizeEbook(JSON.parse(text));
      if (!ebook) throw new Error("e-book vazio");
      return { ebook, final };
    };

    // A resposta é transmitida em linhas JSON: sinais de vida enquanto a IA trabalha e, no fim, o e-book ou o erro.
    const encoder = new TextEncoder();
    const readable = new ReadableStream({
      async start(controller) {
        const send = (o: unknown) => {
          try {
            controller.enqueue(encoder.encode(JSON.stringify(o) + "\n"));
          } catch {
            /* a aluna fechou a tela; a montagem segue e fica guardada */
          }
        };
        send({ status: "working" });
        const ping = setInterval(() => send({ status: "working" }), 10000);
        let lastError = "";
        let done = false;
        for (let n = 1; n <= 2 && !done; n++) {
          try {
            const { ebook, final } = await attempt();
            console.log(
              JSON.stringify({
                ai: "build-ebook",
                provider: "anthropic",
                model: final.model || AI_MODEL,
                attempt: n,
                input_tokens: final.usage?.input_tokens ?? null,
                output_tokens: final.usage?.output_tokens ?? null,
                cache_read_input_tokens: final.usage?.cache_read_input_tokens ?? null,
                cache_creation_input_tokens: final.usage?.cache_creation_input_tokens ?? null,
                stop_reason: final.stop_reason ?? null,
                chapters: ebook.chapters.length,
              }),
            );
            await admin
              .from("ebook_builds")
              .update({
                status: "ok",
                content: ebook,
                input_tokens: final.usage?.input_tokens ?? null,
                output_tokens: final.usage?.output_tokens ?? null,
              })
              .eq("id", build.id);
            send({ ebook, cached: false });
            done = true;
          } catch (e) {
            lastError = describeAiError(e);
            console.error(JSON.stringify({ ai: "build-ebook", attempt: n, error: lastError }));
          }
        }
        clearInterval(ping);
        if (!done) {
          await admin.from("ebook_builds").update({ status: "failed" }).eq("id", build.id);
          send({
            error: lastError.includes("max_tokens")
              ? "O e-book ficou grande demais para montar de uma vez. Peça à Lira para enxugar o texto e tente de novo."
              : "Não consegui montar o e-book agora. Tente de novo em alguns minutos.",
          });
        }
        try {
          controller.close();
        } catch {
          /* já fechado */
        }
      },
    });
    return new Response(readable, { headers: { ...corsHeaders, "Content-Type": "application/x-ndjson" } });
  } catch (e) {
    console.error("build-ebook error:", describeAiError(e));
    return json({ error: "Não consegui montar o e-book agora. Tente de novo em alguns minutos." }, 500);
  }
});
