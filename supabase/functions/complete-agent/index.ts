import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import Anthropic from "npm:@anthropic-ai/sdk";
import { describeAiError, pickProvider } from "../_shared/ai-messages.ts";
import { hasActiveAccess } from "../_shared/access.ts";
import { canSkipAgent, canUseAgent, isFreeAgent, isTrailAgent } from "../_shared/trilhas.ts";
import { sofiaNovaAtiva } from "../_shared/sofia-diag.ts";
import { fetchProjectProgress } from "../_shared/progress-db.ts";
import { contaDeTestePonte } from "../_shared/ponte-teste.ts";
import { historicoSemPonte } from "../_shared/prompt-ponte.ts";
import { melhoriasAtivas, veSofiaNovaComoTeste } from "../_shared/melhorias.ts";
import { conversaParaResumo, pedidoDeResumo, pedidoDeResumoDeSempre, resumoFinal } from "../_shared/melhorias-prompts.ts";
import { linhaDeFechamento } from "../_shared/aya-fechamento.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  try {
    // === AUTH: Verify the caller's JWT ===
    const authHeader = req.headers.get("Authorization");
    if (!authHeader?.startsWith("Bearer ")) {
      return new Response(JSON.stringify({ error: "Não autorizado" }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const supabaseAnonKey = Deno.env.get("SUPABASE_ANON_KEY")!;
    const supabaseServiceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

    const userClient = createClient(supabaseUrl, supabaseAnonKey, {
      global: { headers: { Authorization: authHeader } },
    });

    const token = authHeader.replace("Bearer ", "");
    const { data: claimsData, error: claimsError } = await userClient.auth.getClaims(token);
    if (claimsError || !claimsData?.claims) {
      return new Response(JSON.stringify({ error: "Não autorizado" }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const userId = claimsData.claims.sub as string;

    // Check subscription status
    const { data: profile } = await userClient
      .from("profiles")
      .select("subscription_status, access_until, is_admin")
      .eq("id", userId)
      .single();
    // SECURITY: acesso encerrado não conclui nem pula etapa.
    if (!hasActiveAccess(profile)) {
      return new Response(JSON.stringify({ error: "Assinatura inativa" }), {
        status: 403,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const { agent_id, session_id, project_id, action } = await req.json();
    const isAdmin = profile?.is_admin === true;
    // Conta de teste: conferida pelo e-mail do token verificado. MELHORIAS desligado para a conta = tudo como sempre.
    const contaTeste = contaDeTestePonte(claimsData.claims.email);
    const melhoriasOn = melhoriasAtivas(Deno.env.get("MELHORIAS"), isAdmin, contaTeste);
    const nova = sofiaNovaAtiva(Deno.env.get("SOFIA_NOVA"), veSofiaNovaComoTeste(Deno.env.get("MELHORIAS"), isAdmin, contaTeste));
    const jsonResponse = (body: unknown, status = 200) =>
      new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });
    const NOT_UNLOCKED = "Esta etapa ainda não está liberada na sua trilha.";

    if (typeof agent_id !== "string" || !/^[a-z0-9_-]{1,32}$/i.test(agent_id)) {
      return new Response(JSON.stringify({ error: "agent_id inválido" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }
    const safeAgentLabel = agent_id.toUpperCase();

    // SECURITY: IDs precisam ser UUID válidos (evita injeção nos filtros da API)
    const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

    // === Pular etapa: só a etapa que está liberada agora no projeto da aluna ===
    if (action === "skip") {
      if (typeof project_id !== "string" || !UUID_RE.test(project_id) || !isTrailAgent(agent_id)) {
        return jsonResponse({ error: "Requisição inválida" }, 400);
      }
      const progress = await fetchProjectProgress(supabaseUrl, supabaseServiceKey, userId, project_id, { melhorias: melhoriasOn });
      if (!progress.found) return jsonResponse({ error: "Projeto não encontrado ou acesso negado" }, 403);
      if (!canSkipAgent({ agentId: agent_id, trilhaId: progress.trilhaId, rows: progress.rows, isAdmin, nova: progress.nova, variante: progress.variante })) {
        return jsonResponse({ error: NOT_UNLOCKED }, 403);
      }
      const svc = {
        apikey: supabaseServiceKey,
        Authorization: `Bearer ${supabaseServiceKey}`,
        "Content-Type": "application/json",
      };
      const existingRes = await fetch(
        `${supabaseUrl}/rest/v1/user_progress?user_id=eq.${userId}&agent_id=eq.${agent_id}&project_id=eq.${project_id}&select=id&limit=1`,
        { headers: svc },
      );
      const existing = await existingRes.json();
      const writeRes =
        Array.isArray(existing) && existing.length > 0
          ? await fetch(`${supabaseUrl}/rest/v1/user_progress?id=eq.${existing[0].id}`, {
              method: "PATCH",
              headers: svc,
              body: JSON.stringify({ skipped: true }),
            })
          : await fetch(`${supabaseUrl}/rest/v1/user_progress`, {
              method: "POST",
              headers: svc,
              body: JSON.stringify({ user_id: userId, agent_id, project_id, skipped: true }),
            });
      if (!writeRes.ok) {
        console.error("user_progress skip error:", writeRes.status, await writeRes.text());
        return jsonResponse({ error: "Não foi possível pular a etapa" }, 500);
      }
      return jsonResponse({ success: true });
    }

    // Sofia e Serena não são etapas da trilha: não há o que concluir.
    if (isFreeAgent(agent_id)) return jsonResponse({ error: "Requisição inválida" }, 400);
    if (
      typeof session_id !== "string" ||
      !UUID_RE.test(session_id) ||
      (project_id != null && (typeof project_id !== "string" || !UUID_RE.test(project_id)))
    ) {
      return new Response(JSON.stringify({ error: "Requisição inválida" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const LOVABLE_API_KEY = Deno.env.get("LOVABLE_API_KEY");
    const ANTHROPIC_API_KEY = Deno.env.get("ANTHROPIC_API_KEY");
    const AI_MODEL = Deno.env.get("AI_MODEL") || "claude-haiku-5-5";
    const GATEWAY_MODEL = "google/gemini-3-flash-preview";
    const useAnthropic =
      pickProvider(Deno.env.get("AI_PROVIDER"), !!ANTHROPIC_API_KEY, profile?.is_admin === true) === "anthropic";
    if (!LOVABLE_API_KEY && !useAnthropic) {
      return new Response(JSON.stringify({ error: "LOVABLE_API_KEY not configured" }), {
        status: 500,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Verify session belongs to this user
    const sessionProjectFilter = project_id ? `&project_id=eq.${project_id}` : `&project_id=is.null`;

    const sessionCheck = await fetch(
      `${supabaseUrl}/rest/v1/agent_sessions?id=eq.${session_id}&user_id=eq.${userId}&agent_id=eq.${agent_id}${sessionProjectFilter}&select=id`,
      { headers: { apikey: supabaseServiceKey, Authorization: `Bearer ${supabaseServiceKey}` } },
    );
    const sessionData = await sessionCheck.json();
    if (!Array.isArray(sessionData) || sessionData.length === 0) {
      return new Response(JSON.stringify({ error: "Sessão não encontrada" }), {
        status: 403,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // SECURITY: só conclui etapa já liberada no projeto, pela mesma regra da tela.
    if (!isAdmin) {
      const progress = project_id
        ? await fetchProjectProgress(supabaseUrl, supabaseServiceKey, userId, project_id, { melhorias: melhoriasOn })
        : { found: false, trilhaId: null, rows: [], nova: false, variante: undefined };
      if (!progress.found || !canUseAgent({ agentId: agent_id, trilhaId: progress.trilhaId, rows: progress.rows, nova: progress.nova, variante: progress.variante })) {
        return jsonResponse({ error: NOT_UNLOCKED }, 403);
      }
    }

    // A conclusão vale para uma conversa de verdade: a aluna precisa ter escrito ao menos uma mensagem nela.
    const userMsgRes = await fetch(
      `${supabaseUrl}/rest/v1/messages?session_id=eq.${session_id}&role=eq.user&select=id&limit=1`,
      { headers: { apikey: supabaseServiceKey, Authorization: `Bearer ${supabaseServiceKey}` } },
    );
    const userMsgs = await userMsgRes.json();
    if (!Array.isArray(userMsgs) || userMsgs.length === 0) {
      return jsonResponse({ error: "Converse com o robô antes de concluir a etapa." }, 400);
    }

    // Fetch last 8 assistant messages from session
    const msgRes = await fetch(
      `${supabaseUrl}/rest/v1/messages?session_id=eq.${session_id}&role=eq.assistant&order=created_at.desc&limit=8`,
      { headers: { apikey: supabaseServiceKey, Authorization: `Bearer ${supabaseServiceKey}` } },
    );
    const rawMessages = await msgRes.json();
    const messagesArr = Array.isArray(rawMessages) ? rawMessages : [];
    const assistantContent = messagesArr
      .reverse()
      .map((m: any) => m.content)
      .join("\n\n");

    // Pacote de melhorias: o resumo lê a conversa inteira, com as respostas da aluna, e separa o que ela
    // decidiu do que ficou em aberto. Para as demais contas, o resumo é o de sempre.
    let resumoCompleto: string | null = null;
    let cobreAte: string | null = null;
    let fechamento = "";
    if (melhoriasOn) {
      const allRes = await fetch(
        `${supabaseUrl}/rest/v1/messages?session_id=eq.${session_id}&select=role,content,created_at&order=created_at.asc&limit=1000`,
        { headers: { apikey: supabaseServiceKey, Authorization: `Bearer ${supabaseServiceKey}` } },
      );
      const all = await allRes.json();
      if (allRes.ok && Array.isArray(all) && all.length > 0) {
        const nome = agent_id.charAt(0).toUpperCase() + agent_id.slice(1).toLowerCase();
        resumoCompleto = pedidoDeResumo(nome, conversaParaResumo(all, nome, historicoSemPonte), false);
        cobreAte = all[all.length - 1].created_at ?? null;
        // Aya: formato e preço escolhidos PELA ALUNA, lidos da conversa pelo sistema, abrem o resumo.
        if (agent_id === "aya") fechamento = linhaDeFechamento(all);
      }
    }

    const summaryPrompt = resumoCompleto ?? pedidoDeResumoDeSempre(safeAgentLabel, assistantContent);

    const logUsage = (provider: string, model: string, usage: any, extra: Record<string, unknown> = {}) =>
      console.log(
        JSON.stringify({
          ai: "complete-agent",
          agent_id,
          provider,
          model,
          input_tokens: usage?.input_tokens ?? usage?.prompt_tokens ?? null,
          output_tokens: usage?.output_tokens ?? usage?.completion_tokens ?? null,
          cache_read_input_tokens: usage?.cache_read_input_tokens ?? null,
          cache_creation_input_tokens: usage?.cache_creation_input_tokens ?? null,
          ...extra,
        }),
      );

    let summaryText = "";
    let fallbackReason: string | null = null;

    if (useAnthropic) {
      try {
        const client = new Anthropic({ apiKey: ANTHROPIC_API_KEY!, maxRetries: 1 });
        const res: any = await client.messages.create({
          model: AI_MODEL,
          max_tokens: 4096,
          messages: [{ role: "user", content: summaryPrompt }],
          output_config: { effort: "medium" },
        } as any);
        if (res.stop_reason === "refusal") throw new Error("refusal");
        summaryText = (res.content || [])
          .filter((b: any) => b.type === "text")
          .map((b: any) => b.text)
          .join("");
        if (!summaryText.trim()) throw new Error("resposta vazia");
        logUsage("anthropic", res.model || AI_MODEL, res.usage, { stop_reason: res.stop_reason });
      } catch (e) {
        summaryText = "";
        fallbackReason = describeAiError(e);
        console.error("Anthropic falhou, usando a reserva (Lovable AI):", fallbackReason);
      }
    }

    if (!summaryText) {
      if (!LOVABLE_API_KEY) {
        return new Response(JSON.stringify({ error: "Erro ao gerar resumo" }), {
          status: 500,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
      // Reserva: Lovable AI Gateway (OpenAI-compatible), como sempre funcionou.
      const summaryRes = await fetch("https://ai.gateway.lovable.dev/v1/chat/completions", {
        method: "POST",
        headers: {
          "Lovable-API-Key": LOVABLE_API_KEY,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          model: GATEWAY_MODEL,
          messages: [{ role: "user", content: summaryPrompt }],
        }),
      });

      if (!summaryRes.ok) {
        const errText = await summaryRes.text();
        console.error("Summary AI error:", summaryRes.status, errText);
        const errorMessage =
          summaryRes.status === 402
            ? "Créditos da IA esgotados. Adicione créditos ao workspace para continuar."
            : summaryRes.status === 429
              ? "Muitas requisições. Aguarde um momento e tente novamente."
              : "Erro ao gerar resumo";
        return new Response(JSON.stringify({ error: errorMessage }), {
          status: summaryRes.status === 429 ? 429 : 500,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      const summaryData = await summaryRes.json();
      summaryText = summaryData.choices?.[0]?.message?.content || "";
      logUsage("lovable", GATEWAY_MODEL, summaryData.usage, fallbackReason ? { fallback_reason: fallbackReason } : {});
    }

    if (resumoCompleto) summaryText = resumoFinal(summaryText, false);
    if (fechamento) summaryText = `${fechamento}\n\n${summaryText}`;
    // Com o pacote ligado, o resumo fica marcado como de etapa concluída (substitui um resumo parcial anterior).
    const marca = resumoCompleto ? { is_partial: false, covers_until: cobreAte } : {};

    const projectOutputFilter = project_id ? `project_id=eq.${project_id}` : `project_id=is.null`;

    const existingOutputRes = await fetch(
      `${supabaseUrl}/rest/v1/agent_outputs?user_id=eq.${userId}&agent_id=eq.${agent_id}&${projectOutputFilter}&select=id&limit=1`,
      {
        headers: { apikey: supabaseServiceKey, Authorization: `Bearer ${supabaseServiceKey}` },
      },
    );
    const existingOutput = await existingOutputRes.json();

    if (Array.isArray(existingOutput) && existingOutput.length > 0) {
      await fetch(`${supabaseUrl}/rest/v1/agent_outputs?id=eq.${existingOutput[0].id}`, {
        method: "PATCH",
        headers: {
          apikey: supabaseServiceKey,
          Authorization: `Bearer ${supabaseServiceKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ summary: summaryText, ...marca }),
      });
    } else {
      await fetch(`${supabaseUrl}/rest/v1/agent_outputs`, {
        method: "POST",
        headers: {
          apikey: supabaseServiceKey,
          Authorization: `Bearer ${supabaseServiceKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ user_id: userId, agent_id, project_id: project_id ?? null, summary: summaryText, ...marca }),
      });
    }

    // Mark session as completed
    await fetch(`${supabaseUrl}/rest/v1/agent_sessions?id=eq.${session_id}`, {
      method: "PATCH",
      headers: {
        apikey: supabaseServiceKey,
        Authorization: `Bearer ${supabaseServiceKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ status: "completed", completed_at: new Date().toISOString() }),
    });

    const progressCompletedAt = new Date().toISOString();
    const projectProgressFilter = project_id ? `project_id=eq.${project_id}` : `project_id=is.null`;

    const existingProgressRes = await fetch(
      `${supabaseUrl}/rest/v1/user_progress?user_id=eq.${userId}&agent_id=eq.${agent_id}&${projectProgressFilter}&select=id&limit=1`,
      {
        headers: { apikey: supabaseServiceKey, Authorization: `Bearer ${supabaseServiceKey}` },
      },
    );
    const existingProgress = await existingProgressRes.json();

    if (Array.isArray(existingProgress) && existingProgress.length > 0) {
      const updateProgressRes = await fetch(`${supabaseUrl}/rest/v1/user_progress?id=eq.${existingProgress[0].id}`, {
        method: "PATCH",
        headers: {
          apikey: supabaseServiceKey,
          Authorization: `Bearer ${supabaseServiceKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          completed: true,
          completed_at: progressCompletedAt,
        }),
      });

      if (!updateProgressRes.ok) {
        const errText = await updateProgressRes.text();
        console.error("user_progress update error:", updateProgressRes.status, errText);
      }
    } else {
      const insertProgressRes = await fetch(`${supabaseUrl}/rest/v1/user_progress`, {
        method: "POST",
        headers: {
          apikey: supabaseServiceKey,
          Authorization: `Bearer ${supabaseServiceKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          user_id: userId,
          agent_id,
          project_id: project_id ?? null,
          completed: true,
          completed_at: progressCompletedAt,
        }),
      });

      if (!insertProgressRes.ok) {
        const errText = await insertProgressRes.text();
        console.error("user_progress insert error:", insertProgressRes.status, errText);
      }
    }

    return new Response(JSON.stringify({ success: true, summary: summaryText }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (error) {
    console.error("complete-agent error:", error);
    return new Response(JSON.stringify({ error: error instanceof Error ? error.message : "Erro desconhecido" }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
