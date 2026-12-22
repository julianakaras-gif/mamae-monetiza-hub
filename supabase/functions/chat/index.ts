import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import Anthropic from "npm:@anthropic-ai/sdk";
import { buildAnthropicMessages, businessContext, describeAiError, pickProvider, writerCallPlan, startTextAttempt, type AnthropicCallConfig } from "../_shared/ai-messages.ts";
import { hasActiveAccess } from "../_shared/access.ts";
import { canUseAgent, isFreeAgent, trilhaNodes } from "../_shared/trilhas.ts";
import { fetchProjectProgress } from "../_shared/progress-db.ts";
import { ensureSofiaQuestion, fixSofiaTags, parseSofiaAnswers, sofiaAnswersComplete, sofiaAnswerTags, sofiaTurn, stripSofiaAnswerTags, TagStreamFilter, type SofiaAnswer, type SofiaTurn } from "../_shared/sofia.ts";
import { calcularTrilhaSofia, sofiaConfirmReply, sofiaDirectReply, sofiaReveal, sofiaRevealed } from "../_shared/sofia-trilha.ts";
import { MARCA_ABERTURA, planejar, resumoSalvo, sofiaNovaAtiva, type EstadoSofia, type Plano, type Saida } from "../_shared/sofia-diag.ts";
import { SOFIA_TRILHAS } from "../_shared/sofia-score.ts";
import { SOFIA_NOVA_PROMPT } from "./sofia-nova-prompt.ts";
import { streamChatCompletion } from "npm:@lovable.dev/ai-gateway@0.3.7";
import type {} from "../_shared/ai-gateway/models.d.ts";
import { SYSTEM_PROMPTS, REGRA_PUBLICO, REGRA_TAMANHO, REGRAS_GERAIS } from "./prompts.ts";
import { AGENT_WELCOMES } from "../_shared/agent-welcomes.ts";
import { isTrailAgent } from "../_shared/trilhas.ts";
import { corrigirProxima, melhoriasAtivas, proximaEtapa, semEtapaPronta, temEtapaPronta, veSofiaNovaComoTeste, type Proxima } from "../_shared/melhorias.ts";
import { aberturaFixa, aberturaValida, AYA_FALHA, AYA_SEM_BUSCA_NOTA, contextoDasEtapas, contextoProxima, pedidoDeAbertura, promptDaConta } from "../_shared/melhorias-prompts.ts";
import { ayaPodeConcluir, notaDaAya } from "../_shared/aya-fechamento.ts";
import { BUSCA_MAX_POR_RESPOSTA, ColetorDeBusca, conferirLinks, ferramentaDeBusca, linksDaConversa, listaDeFontes, chaveDoLink, STATUS_PESQUISANDO, STATUS_PREFIXO, AYA_MAX_TOKENS, AYA_PAROU, paraContinuar, semCorteNoFim } from "../_shared/aya-busca.ts";
import { textoIA, type IaConfig } from "../_shared/ia-texto.ts";
import { garantirResumosParciais } from "../_shared/resumos-parciais.ts";
import { contaDeTestePonte } from "../_shared/ponte-teste.ts";
import { concluirPonte, extrairPonte, historicoSemPonte, ponteAtiva, ponteContextoNome, ponteMarca, PonteStreamFilter, PONTE_INSTRUCOES, PONTE_PEDIDO_DE_NOVO } from "../_shared/prompt-ponte.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

// Sofia nova: sem a regra de exemplos, porque o texto das perguntas dela é fixo e vem do sistema.
const SOFIA_NOVA_SYSTEM = SOFIA_NOVA_PROMPT + REGRA_PUBLICO + REGRA_TAMANHO;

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
      .select("subscription_status, access_until, is_admin, company_name, niche, target_audience, name")
      .eq("id", userId)
      .single();
    // SECURITY: acesso encerrado não envia mensagens novas.
    if (!hasActiveAccess(profile)) {
      return new Response(JSON.stringify({ error: "Assinatura inativa" }), {
        status: 403,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const body = await req.json();
    const { agent_id, session_id, project_id } = body;
    // Pedido de abertura (só com o pacote de melhorias ligado para a conta): não tem mensagem da aluna.
    const abertura = body?.abertura === true;
    const message = abertura ? "(abertura)" : body.message;
    const isAdmin = profile?.is_admin === true;
    // Conta de teste: conferida pelo e-mail do token verificado, nunca por algo enviado no pedido.
    const contaTeste = contaDeTestePonte(claimsData.claims.email);
    // MELHORIAS = "off", "teste" (padrão: administradora ou conta da lista de teste) ou "todas".
    // Desligado para a conta, tudo abaixo segue exatamente como sempre.
    const melhoriasOn = melhoriasAtivas(Deno.env.get("MELHORIAS"), isAdmin, contaTeste);

    // SECURITY: IDs precisam ser UUID válidos (evita injeção nos filtros da API)
    const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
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

    // Input size validation to prevent API cost abuse
    const MAX_MESSAGE_LENGTH = 4000;
    const MAX_CONTEXT_OUTPUTS = 30;
    const MAX_SUMMARY_LENGTH = 4000;

    if (typeof message !== "string" || message.trim().length === 0) {
      return new Response(JSON.stringify({ error: "Mensagem inválida" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }
    if (message.length > MAX_MESSAGE_LENGTH) {
      return new Response(JSON.stringify({ error: `Mensagem muito longa (máximo ${MAX_MESSAGE_LENGTH} caracteres)` }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Sofia nova (diagnóstico completo): SOFIA_NOVA = "on" para todas, "admin" (padrão) só para administradora.
    const sofiaNova = sofiaNovaAtiva(Deno.env.get("SOFIA_NOVA"), veSofiaNovaComoTeste(Deno.env.get("MELHORIAS"), isAdmin, contaTeste));
    let systemPromptBase =
      typeof agent_id === "string" && /^[a-z0-9_-]{1,32}$/.test(agent_id) && Object.hasOwn(SYSTEM_PROMPTS, agent_id)
        ? SYSTEM_PROMPTS[agent_id]
        : undefined;
    if (!systemPromptBase) {
      return new Response(JSON.stringify({ error: "Agente não encontrado" }), {
        status: 404,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Prompt-ponte: PROMPT_PONTE = "off", "teste" (padrão: administradora ou conta da lista de teste) ou "todas"; só especialistas ligadas.
    // A conta de teste é conferida pelo e-mail do token verificado, nunca por algo enviado no pedido.
    // Desligado, nada muda: mesmo prompt e mesma transmissão. O limite de resposta é o mesmo nos dois casos.
    const naTrilha = isTrailAgent(agent_id);
    if (abertura && !(melhoriasOn && naTrilha)) {
      return new Response(JSON.stringify({ error: "Requisição inválida" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }
    const ponteOn = ponteAtiva(Deno.env.get("PROMPT_PONTE"), profile?.is_admin === true, agent_id, contaTeste);
    // Aya com busca na web: só com o pacote ligado para a conta.
    const ayaOn = melhoriasOn && agent_id === "aya";

    // Verify session belongs to this user, to this robot and to this project
    const sessionCheck = await fetch(
      `${supabaseUrl}/rest/v1/agent_sessions?id=eq.${session_id}&user_id=eq.${userId}&agent_id=eq.${agent_id}&${
        project_id ? `project_id=eq.${project_id}` : "project_id=is.null"
      }&select=id`,
      { headers: { apikey: supabaseServiceKey, Authorization: `Bearer ${supabaseServiceKey}` } },
    );
    const sessionData = await sessionCheck.json();
    if (!Array.isArray(sessionData) || sessionData.length === 0) {
      return new Response(JSON.stringify({ error: "Sessão não encontrada" }), {
        status: 403,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // SECURITY: só conversa com robô já liberado no projeto, pela mesma regra da tela
    // (sequência, pular, escolha de um entre Lira/Noa/Eron). Sofia e Serena ficam sempre liberadas.
    // Com o pacote de melhorias, o progresso também diz se a Talia saiu da trilha do projeto e qual formato foi fechado.
    const progress = !isFreeAgent(agent_id) && project_id && (profile?.is_admin !== true || melhoriasOn)
      ? await fetchProjectProgress(supabaseUrl, supabaseServiceKey, userId, project_id, { melhorias: melhoriasOn })
      : null;
    if (!isFreeAgent(agent_id) && profile?.is_admin !== true) {
      if (!progress?.found || !canUseAgent({ agentId: agent_id, trilhaId: progress.trilhaId, rows: progress.rows, nova: progress.nova, variante: progress.variante })) {
        return new Response(JSON.stringify({ error: "Esta etapa ainda não está liberada na sua trilha." }), {
          status: 403,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
    }
    // Projeto sem a Talia (só com o pacote ligado): a Aya fecha formato e preço, e ninguém cita a Talia.
    const semTalia = melhoriasOn && progress?.variante?.semTalia === true;
    systemPromptBase = promptDaConta(agent_id, systemPromptBase, REGRAS_GERAIS, { on: melhoriasOn, trilha: naTrilha, semTalia });
    if (ponteOn) systemPromptBase += PONTE_INSTRUCOES;
    // A próxima etapa, pela mesma regra e com o mesmo nome do botão "Concluir e seguir" da tela.
    let proxima: Proxima | null = null;
    let robosDaTrilha: string[] = [];
    if (melhoriasOn && naTrilha && progress?.found && progress.trilhaId) {
      const feitos = new Set(progress.rows.filter((r) => r.completed || r.skipped).map((r) => r.agent_id));
      const nodes = trilhaNodes(progress.trilhaId as never, { nova: progress.nova, ...progress.variante, feitos });
      robosDaTrilha = nodes.flat();
      if (robosDaTrilha.includes(agent_id)) proxima = proximaEtapa(nodes, agent_id, progress.variante?.formato ?? null, feitos);
    }

    // SECURITY: limite mensal de mensagens por aluna (protege o custo da IA). Renova no dia 1º (horário de Brasília).
    const MONTHLY_MESSAGE_LIMIT = 1500;
    try {
      const svcHeaders = { apikey: supabaseServiceKey, Authorization: `Bearer ${supabaseServiceKey}` };
      const sRes = await fetch(`${supabaseUrl}/rest/v1/agent_sessions?user_id=eq.${userId}&select=id`, {
        headers: svcHeaders,
      });
      const sJson = await sRes.json();
      const sIds = Array.isArray(sJson)
        ? sJson.map((s: any) => s.id).filter((id: any) => UUID_RE.test(String(id)))
        : [];
      if (sIds.length > 0) {
        const brNow = new Date(Date.now() - 3 * 60 * 60 * 1000);
        const since = new Date(Date.UTC(brNow.getUTCFullYear(), brNow.getUTCMonth(), 1, 3, 0, 0)).toISOString();
        const cRes = await fetch(
          `${supabaseUrl}/rest/v1/messages?session_id=in.(${sIds.join(",")})&role=eq.user&created_at=gte.${encodeURIComponent(since)}&select=id`,
          { headers: { ...svcHeaders, Prefer: "count=exact", Range: "0-0" } },
        );
        const range = cRes.headers.get("content-range") || "";
        const total = Number(range.split("/")[1] || 0);
        if (total >= MONTHLY_MESSAGE_LIMIT) {
          return new Response(
            JSON.stringify({
              error: "Você usou as 1.500 mensagens do seu plano neste mês. O limite renova no dia 1º do próximo mês.",
            }),
            { status: 429, headers: { ...corsHeaders, "Content-Type": "application/json" } },
          );
        }
      }
    } catch (_e) {
      // se a contagem falhar, segue normal
    }

    // Build context from previous agents — sempre server-side, escopado por projeto e usuário.
    let contextSection = "";
    // Com o prompt-ponte ligado, a especialista sabe o primeiro nome da aluna (vai na frase antes do cartão e no texto).
    // Com o pacote de melhorias, todos os robôs recebem o primeiro nome.
    if (ponteOn || melhoriasOn) contextSection += ponteContextoNome(profile?.name);
    // Há algo decidido antes desta etapa (resumos ou diagnóstico)? Decide se a abertura é gerada ou fixa.
    let temContexto = false;
    const iaConfig = (): IaConfig => ({
      useAnthropic:
        pickProvider(Deno.env.get("AI_PROVIDER"), !!Deno.env.get("ANTHROPIC_API_KEY"), isAdmin) === "anthropic",
      anthropicKey: Deno.env.get("ANTHROPIC_API_KEY"),
      model: Deno.env.get("AI_MODEL") || "claude-haiku-5-5",
      gatewayModel: "google/gemini-3-flash-preview",
      log: (provider, model, usage: any, extra) =>
        console.log(JSON.stringify({
          ai: "chat", agent_id, provider, model,
          input_tokens: usage?.input_tokens ?? usage?.prompt_tokens ?? null,
          output_tokens: usage?.output_tokens ?? usage?.completion_tokens ?? null,
          cache_read_input_tokens: usage?.cache_read_input_tokens ?? null,
          cache_creation_input_tokens: usage?.cache_creation_input_tokens ?? null,
          ...extra,
        })),
    });
    let projectTrilha: string | null = null;
    if (project_id) {
      // SECURITY: Scope project lookup to the authenticated caller to prevent IDOR
      const projRes = await fetch(
        `${supabaseUrl}/rest/v1/projects?id=eq.${project_id}&user_id=eq.${userId}&select=name,niche,target_audience,trilha`,
        { headers: { apikey: supabaseServiceKey, Authorization: `Bearer ${supabaseServiceKey}` } },
      );
      const projData = await projRes.json();
      if (!Array.isArray(projData) || projData.length === 0) {
        return new Response(JSON.stringify({ error: "Projeto não encontrado ou acesso negado" }), {
          status: 403,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
      const p = projData[0];
      projectTrilha = p.trilha ?? null;
      contextSection += `\n\n---\nCONTEXTO DO PROJETO:\nNome: ${p.name}${p.niche ? `\nNicho: ${p.niche}` : ""}${p.target_audience ? `\nPúblico-alvo: ${p.target_audience}` : ""}\n---\n`;

      // Dados do negócio preenchidos em Configurações (só quando há algo preenchido).
      contextSection += businessContext(profile);

      // Pacote de melhorias: conversa com outro robô que ficou sem concluir vira resumo parcial antes de montar o contexto.
      if (melhoriasOn && naTrilha) {
        try {
          await garantirResumosParciais({
            url: supabaseUrl, key: supabaseServiceKey, userId, projectId: project_id, agenteAtual: agent_id,
            gerar: (pedido) => textoIA(iaConfig(), { messages: [{ role: "user", content: pedido }], maxTokens: 4096, motivo: "resumo_parcial" }),
            limpar: historicoSemPonte,
          });
        } catch (e) {
          console.error("resumo parcial: não conferiu:", describeAiError(e));
        }
      }

      // Todos os resumos já gerados neste projeto, sem lista curada.
      const outputRes = await fetch(
        `${supabaseUrl}/rest/v1/agent_outputs?project_id=eq.${project_id}&user_id=eq.${userId}&select=agent_id,summary,created_at${melhoriasOn ? ",is_partial" : ""}&order=created_at.asc`,
        { headers: { apikey: supabaseServiceKey, Authorization: `Bearer ${supabaseServiceKey}` } },
      );
      const outputs = await outputRes.json();
      if (melhoriasOn) {
        const outros = Array.isArray(outputs) ? outputs.filter((o: any) => o?.agent_id !== agent_id) : [];
        if (outros.length > 0) temContexto = true;
        contextSection += contextoDasEtapas(Array.isArray(outputs) ? outputs : [], MAX_CONTEXT_OUTPUTS);
      } else if (Array.isArray(outputs) && outputs.length > 0) {
        contextSection += "\n\n---\nCONTEXTO DAS ETAPAS ANTERIORES (use para personalizar tudo):\n\n";
        for (const out of outputs.slice(0, MAX_CONTEXT_OUTPUTS)) {
          const rawId = String(out.agent_id ?? "").replace(/[^a-zA-Z0-9_-]/g, "");
          const safeName = rawId ? rawId.charAt(0).toUpperCase() + rawId.slice(1) : "Agente";
          const safeSummary = String(out.summary ?? "").slice(0, MAX_SUMMARY_LENGTH);
          contextSection += `[${safeName}]\n${safeSummary}\n\n`;
        }
        contextSection += "---\n";
      }
    }

    // Diagnóstico da Sofia nova: o resumo salvo na confirmação entra no contexto de todas as especialistas.
    let temResumoSofia = false;
    if (agent_id !== "sofia" && project_id) {
      try {
        const rs = await fetch(
          `${supabaseUrl}/rest/v1/sofia_diagnostics?project_id=eq.${project_id}&user_id=eq.${userId}&confirmed_at=not.is.null&select=summary&order=confirmed_at.desc&limit=1`,
          { headers: { apikey: supabaseServiceKey, Authorization: `Bearer ${supabaseServiceKey}` } },
        );
        const rows = await rs.json();
        const resumo = Array.isArray(rows) ? String(rows[0]?.summary ?? "").slice(0, 12000) : "";
        if (resumo) {
          temResumoSofia = true;
          temContexto = true;
          contextSection += `\n\n---\nDIAGNÓSTICO DA SOFIA (resumo do que a aluna contou e do caminho que ela confirmou):\n${resumo}\n\nUse isso em tudo o que fizer. Não pergunte de novo o que já está respondido aqui. O primeiro produto ou serviço já foi definido com a Sofia: parta dele. Pode dizer que a Sofia te passou isso.\n---\n`;
        }
      } catch (_e) {
        // sem resumo, segue com a conversa antiga da Sofia, se houver
      }
    }

    // Diagnóstico da Sofia (conversas de antes do diagnóstico novo): entra no contexto de todos os outros robôs
    if (agent_id !== "sofia" && !temResumoSofia) {
      try {
        const hdr = { apikey: supabaseServiceKey, Authorization: `Bearer ${supabaseServiceKey}` };
        let sofiaSessions: any[] = [];
        if (project_id) {
          const r1 = await fetch(
            `${supabaseUrl}/rest/v1/agent_sessions?user_id=eq.${userId}&agent_id=eq.sofia&project_id=eq.${encodeURIComponent(String(project_id))}&select=id&order=started_at.desc&limit=1`,
            { headers: hdr },
          );
          const j1 = await r1.json();
          if (Array.isArray(j1)) sofiaSessions = j1;
        }
        if (sofiaSessions.length === 0) {
          const r2 = await fetch(
            `${supabaseUrl}/rest/v1/agent_sessions?user_id=eq.${userId}&agent_id=eq.sofia&select=id&order=started_at.desc&limit=1`,
            { headers: hdr },
          );
          const j2 = await r2.json();
          if (Array.isArray(j2)) sofiaSessions = j2;
        }
        if (sofiaSessions.length > 0) {
          const r3 = await fetch(
            `${supabaseUrl}/rest/v1/messages?session_id=eq.${sofiaSessions[0].id}&select=role,content&order=created_at.asc&limit=40`,
            { headers: hdr },
          );
          const sofiaMsgs = await r3.json();
          if (Array.isArray(sofiaMsgs) && sofiaMsgs.length > 0) {
            let transcript = sofiaMsgs
              .map(
                (m: any) =>
                  `${m.role === "user" ? "Aluna" : "Sofia"}: ${String(m.content || "")
                    .replace(/\[\[[^\]]*\]\]/g, "")
                    .trim()}`,
              )
              .join("\n");
            if (transcript.length > 6000) transcript = transcript.slice(-6000);
            if (sofiaMsgs.some((m: any) => m?.role === "user")) temContexto = true;
            contextSection += `\n\n---\nDIAGNÓSTICO FEITO COM A SOFIA (conversa de entrada da aluna):\n${transcript}\n\nUse o que ela já contou aqui. Não pergunte de novo o que já está respondido (experiência ou habilidade, se aparece em vídeo, tempo por dia, se quer criar algo próprio, constância, conversa de venda). Pode dizer que a Sofia te passou isso.\n---\n`;
          }
        }
      } catch (_e) {
        // sem diagnóstico, segue normal
      }
    }

    if (proxima) contextSection += contextoProxima(proxima);

    const systemPrompt = systemPromptBase + contextSection;

    // Fetch message history from Supabase
    const historyRes = await fetch(`${supabaseUrl}/rest/v1/messages?session_id=eq.${session_id}&order=created_at.asc`, {
      headers: { apikey: supabaseServiceKey, Authorization: `Bearer ${supabaseServiceKey}` },
    });
    const history = await historyRes.json();
    const historyArray = Array.isArray(history) ? history : [];

    // SECURITY: do histórico só entram mensagens da aluna e do robô (nunca "system"),
    // com limite de tamanho para não estourar o custo.
    const MAX_HISTORY_MESSAGES = 150;
    const MAX_HISTORY_CHARS = 200000;
    const cleanHistory = historyArray
      .filter((m: any) => m && (m.role === "user" || m.role === "assistant") && typeof m.content === "string")
      // o marcador do prompt-ponte vira uma nota curta: o texto do prompt nunca volta para a IA
      .map((m: any) => ({ role: m.role as "user" | "assistant", content: historicoSemPonte(String(m.content)).slice(0, 8000) }))
      .slice(-MAX_HISTORY_MESSAGES);
    const safeHistory: { role: "user" | "assistant"; content: string }[] = [];
    let historyChars = 0;
    for (let i = cleanHistory.length - 1; i >= 0; i--) {
      historyChars += cleanHistory[i].content.length;
      if (historyChars > MAX_HISTORY_CHARS) break;
      safeHistory.unshift(cleanHistory[i]);
    }

    const messages = [{ role: "system", content: systemPrompt }, ...safeHistory, { role: "user", content: message }];
    // A reserva (Gemini) não tem a ferramenta de busca: a Aya é avisada e não cita nada sem fonte.
    if (ayaOn) messages.push({ role: "system", content: AYA_SEM_BUSCA_NOTA });

    // === SOFIA NOVA: o sistema lê o estado salvo, decide o passo e, se precisar, pede um texto à IA ===
    let diag: Plano | null = null;
    let diagSaida: Saida | null = null;
    let diagToken: string | null = null;
    if (agent_id === "sofia" && sofiaNova && project_id) {
      const dRes = await fetch(`${supabaseUrl}/rest/v1/sofia_diagnostics?session_id=eq.${session_id}&select=state`, {
        headers: { apikey: supabaseServiceKey, Authorization: `Bearer ${supabaseServiceKey}` },
      });
      const dRows = await dRes.json();
      if (!dRes.ok || !Array.isArray(dRows)) throw new Error("Não foi possível ler o diagnóstico");
      const currentRes = await fetch(`${supabaseUrl}/rest/v1/sofia_diagnostics?project_id=eq.${project_id}&user_id=eq.${userId}&select=session_id&order=created_at.desc&limit=1`, {
        headers: { apikey: supabaseServiceKey, Authorization: `Bearer ${supabaseServiceKey}` },
      });
      const currentRows = await currentRes.json();
      if (!currentRes.ok || !Array.isArray(currentRows)) throw new Error("Não foi possível ler a conversa atual");
      if (currentRows[0] && currentRows[0].session_id !== session_id) return new Response(JSON.stringify({ error: "Esta conversa está salva no histórico. Abra o diagnóstico atual para continuar." }), { status: 409, headers: { ...corsHeaders, "Content-Type": "application/json" } });
      const salvo = dRows[0]?.state?.v === 2 ? (dRows[0].state as EstadoSofia) : null;
      const temMensagemDaAluna = historyArray.some((m: any) => m?.role === "user");
      // Entra no diagnóstico novo: conversa nova ou conversa que já está nele.
      // Quem já respondeu à Sofia antiga continua com ela, de onde parou.
      if (salvo || !temMensagemDaAluna) {
        // Este RPC é reservado ao servidor: a sessão da aluna nunca pode chamá-lo.
        const service = createClient(supabaseUrl, supabaseServiceKey);
        const reserved = await service.rpc("sofia_begin", { p_session: session_id, p_user: userId, p_project: project_id });
        if (reserved.error) throw reserved.error;
        if (reserved.data.busy) return new Response(JSON.stringify({ error: "Ainda estou respondendo à sua mensagem anterior." }), { status: 409, headers: { ...corsHeaders, "Content-Type": "application/json" } });
        diagToken = reserved.data.token;
        const ehAbertura = (m: any) => m?.role === "assistant" && String(m.content ?? "").includes(MARCA_ABERTURA);
        diag = planejar(reserved.data.state?.v === 2 ? reserved.data.state : salvo, message, { aberturaMostrada: historyArray.some(ehAbertura) });
        // A IA só vê a conversa a partir da abertura nova (mensagens antigas ficam salvas, fora do pedido).
        let inicio = -1;
        safeHistory.forEach((m, i) => { if (ehAbertura(m)) inicio = i; });
        if (inicio > 0) safeHistory.splice(0, inicio);
        systemPromptBase = SOFIA_NOVA_SYSTEM;
        messages.splice(0, messages.length, { role: "system", content: SOFIA_NOVA_SYSTEM + contextSection }, ...safeHistory, { role: "user", content: message });
      }
    }

    let sofiaNote: string | null = null;
    let sofiaRespostas: Record<number, SofiaAnswer> = {};
    let sofiaJaCalculado = false;
    let sofiaStep: SofiaTurn | null = null;
    let sofiaStateMessage: { role: string; content: string } | null = null;
    let sofiaDirect: string | null = null;
    const sofiaResultNote = (r: Record<number, SofiaAnswer>) => {
      const { trilha, motivos } = calcularTrilhaSofia(r);
      return `RESULTADO_CALCULADO: trilha=${trilha}, motivos=${JSON.stringify(motivos)}. A revelação já foi mostrada à aluna pelo sistema, com esses dados. Não refaça nenhuma das 6 perguntas, não recalcule e não invente outro motivo. Responda ao que ela disse agora, seguindo a ETAPA 3 (tirar dúvida sobre as trilhas ou confirmar).`;
    };
    if (diag?.tipo === "direto") {
      sofiaDirect = diag.texto;
      diagSaida = diag;
    } else if (diag) {
      sofiaNote = diag.nota;
      messages.push({ role: "system", content: diag.nota });
    }
    // === SOFIA (diagnóstico antigo): calcula trilha a partir das tags [[Qn:x]] salvas no histórico ===
    if (agent_id === "sofia" && !diag) {
      const rawAll = historyArray.map((m: any) => String(m.content || "")).join("\n");
      sofiaRespostas = parseSofiaAnswers(rawAll);
      sofiaJaCalculado = /\[\[\s*TRILHA_CONFIRMADA\s*:/i.test(rawAll);
      if (sofiaAnswersComplete(sofiaRespostas) && !sofiaJaCalculado) {
        sofiaNote = sofiaResultNote(sofiaRespostas);
        messages.push({ role: "system", content: sofiaNote });
      }
      // Enquanto faltam respostas, o sistema diz ao modelo qual pergunta está em aberto
      // e, quando a aluna respondeu com a letra, qual alternativa ela escolheu.
      if (!sofiaJaCalculado) sofiaStep = sofiaTurn(sofiaRespostas, message);
      if (sofiaStep) {
        sofiaStateMessage = { role: "system", content: sofiaStep.note };
        messages.push(sofiaStateMessage);
      }
      // Sexta resposta em letra, ou seis respostas sem revelação: quem responde é o sistema.
      if (!sofiaJaCalculado) {
        sofiaDirect =
          sofiaDirectReply(sofiaRespostas, message, sofiaRevealed(historyArray)) ??
          // "sim" logo depois da revelação: o sistema confirma a trilha revelada
          (sofiaAnswersComplete(sofiaRespostas) ? sofiaConfirmReply(historyArray, message) : null);
      }
      if (sofiaDirect) sofiaStep = null;
    }

    const LOVABLE_API_KEY = Deno.env.get("LOVABLE_API_KEY");
    const ANTHROPIC_API_KEY = Deno.env.get("ANTHROPIC_API_KEY");
    const AI_MODEL = Deno.env.get("AI_MODEL") || "claude-haiku-5-5";
    const callPlan = writerCallPlan({
      agentId: agent_id, isAdmin: profile?.is_admin === true, baseModel: AI_MODEL,
      writerModel: Deno.env.get("AI_MODEL_WRITER"), writerAgents: Deno.env.get("AI_WRITER_AGENTS"),
      writerMode: Deno.env.get("AI_WRITER_MODE"),
    });
    const GATEWAY_MODEL = "google/gemini-3-flash-preview";
    const useAnthropic =
      pickProvider(Deno.env.get("AI_PROVIDER"), !!ANTHROPIC_API_KEY, profile?.is_admin === true) === "anthropic";

    if (!LOVABLE_API_KEY && !useAnthropic) {
      return new Response(JSON.stringify({ error: "LOVABLE_API_KEY is not configured" }), {
        status: 500,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // === ABERTURA COM CONTEXTO (pacote de melhorias): gerada uma vez por conversa, sem mensagem da aluna ===
    // Não conta no limite mensal (não há mensagem da aluna) e, se a conversa já tem mensagens, devolve as que existem.
    if (abertura) {
      const svc = { apikey: supabaseServiceKey, Authorization: `Bearer ${supabaseServiceKey}` };
      const resposta = (b: unknown, status = 200) =>
        new Response(JSON.stringify(b), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });
      const salvas = async () => {
        const r = await fetch(`${supabaseUrl}/rest/v1/messages?session_id=eq.${session_id}&select=id,role,content&order=created_at.asc`, { headers: svc });
        const j = await r.json();
        return Array.isArray(j) ? j : [];
      };
      if (historyArray.length > 0) return resposta({ messages: await salvas(), origem: "existente" });
      const fixa = aberturaFixa(agent_id, AGENT_WELCOMES);
      let texto = fixa;
      let origem = "fixa";
      if (temContexto) {
        try {
          const gerada = aberturaValida(await textoIA(iaConfig(), {
            system: systemPromptBase,
            messages: buildAnthropicMessages(contextSection, [], pedidoDeAbertura(agent_id, fixa)),
            maxTokens: 2048,
            motivo: "abertura",
          }));
          if (gerada) { texto = gerada; origem = "gerada"; }
          else console.error("abertura: texto fora do formato, usando a fixa");
        } catch (e) {
          console.error("abertura: geração falhou, usando a fixa:", describeAiError(e));
        }
      }
      if (!texto) return resposta({ error: "Abertura indisponível" }, 500);
      // Outra aba pode ter aberto a mesma conversa enquanto a IA respondia: a abertura nunca se repete.
      const agora = await salvas();
      if (agora.length > 0) return resposta({ messages: agora, origem: "existente" });
      const ins = await fetch(`${supabaseUrl}/rest/v1/messages`, {
        method: "POST",
        headers: { ...svc, "Content-Type": "application/json", Prefer: "return=representation" },
        body: JSON.stringify({ session_id, role: "assistant", content: texto }),
      });
      const rows = ins.ok ? await ins.json() : null;
      if (!Array.isArray(rows) || !rows[0]?.id) return resposta({ error: "Não foi possível abrir a conversa" }, 500);
      console.log(JSON.stringify({ abertura: origem, agent_id }));
      return resposta({ messages: [{ id: rows[0].id, role: "assistant", content: texto }], origem });
    }

    // Save user message
    if (!diag) await fetch(`${supabaseUrl}/rest/v1/messages`, {
      method: "POST",
      headers: {
        apikey: supabaseServiceKey,
        Authorization: `Bearer ${supabaseServiceKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ session_id, role: "user", content: message }),
    });

    type AiMeta = { provider: "anthropic" | "lovable"; model: string; usage?: any; stop_reason?: string | null };

    const logUsage = (meta: AiMeta, extra: Record<string, unknown> = {}) =>
      console.log(
        JSON.stringify({
          ai: "chat",
          agent_id,
          requested_model: callPlan[0].model,
          writer_mode: Deno.env.get("AI_WRITER_MODE") || "off",
          provider: meta.provider,
          model: meta.model,
          input_tokens: meta.usage?.input_tokens ?? meta.usage?.prompt_tokens ?? null,
          output_tokens: meta.usage?.output_tokens ?? meta.usage?.completion_tokens ?? null,
          cache_read_input_tokens: meta.usage?.cache_read_input_tokens ?? null,
          cache_creation_input_tokens: meta.usage?.cache_creation_input_tokens ?? null,
          stop_reason: meta.stop_reason ?? null,
          ...extra,
        }),
      );

    // Anthropic: prompt fixo do robô no system (com cache); contexto variável vai nas mensagens.
    async function* anthropicText(meta: AiMeta, config: AnthropicCallConfig = { model: AI_MODEL, maxTokens: 4096, effort: "low", writer: false }): AsyncGenerator<string> {
      const client = new Anthropic({ apiKey: ANTHROPIC_API_KEY!, maxRetries: 0 });
      const stream = client.messages.stream({
        model: config.model,
        max_tokens: config.maxTokens,
        system: [{ type: "text", text: systemPromptBase, cache_control: { type: "ephemeral" } }],
        messages: buildAnthropicMessages(contextSection, safeHistory, message, sofiaNote ?? sofiaStep?.note),
        output_config: { effort: config.effort },
      } as any);
      for await (const ev of stream as any) {
        if (ev.type === "content_block_delta" && ev.delta?.type === "text_delta" && ev.delta.text) {
          yield ev.delta.text as string;
        }
      }
      const final = await stream.finalMessage();
      meta.usage = final.usage;
      meta.stop_reason = final.stop_reason;
      meta.model = final.model || meta.model;
      if (final.stop_reason === "refusal" && final.content.every((b: any) => b.type !== "text" || !b.text)) throw new Error("refusal");
    }

    // AYA COM BUSCA: mesma chamada, com a ferramenta de busca da própria API (até 3 buscas por resposta).
    // Avisa a tela quando a busca começa, lê as fontes da resposta e continua um turno pausado pela API.
    const busca = new ColetorDeBusca();
    async function* ayaBuscaText(meta: AiMeta): AsyncGenerator<string> {
      const client = new Anthropic({ apiKey: ANTHROPIC_API_KEY!, maxRetries: 0 });
      // A nota lembra à Aya os preços e os links que a pesquisa já trouxe: o relatório final usa todos.
      const msgs: any[] = buildAnthropicMessages(contextSection, safeHistory, message, notaDaAya(safeHistory) || null);
      const total: Record<string, number> = {};
      // Resposta que para no limite de tamanho é continuada uma vez, do ponto exato em que parou.
      let continuou = false;
      for (let volta = 0; volta < 4; volta++) {
        const restantes = BUSCA_MAX_POR_RESPOSTA - busca.buscas;
        const stream = client.messages.stream({
          model: AI_MODEL,
          max_tokens: AYA_MAX_TOKENS,
          system: [{ type: "text", text: systemPromptBase, cache_control: { type: "ephemeral" } }],
          messages: msgs,
          tools: [ferramentaDeBusca(restantes)],
          output_config: { effort: "low" },
        } as any);
        let final: any;
        try {
          for await (const ev of stream as any) {
            if (ev.type === "content_block_start" && ev.content_block?.type === "server_tool_use") {
              yield STATUS_PREFIXO + STATUS_PESQUISANDO;
            } else if (ev.type === "content_block_delta" && ev.delta?.type === "text_delta" && ev.delta.text) {
              yield ev.delta.text as string;
            }
          }
          final = await stream.finalMessage();
        } catch (e) {
          // A continuação falhou: fica o que já chegou, e o fim incompleto é aparado antes de salvar.
          if (!continuou) throw e;
          console.error("aya: continuação falhou:", describeAiError(e));
          break;
        }
        busca.ler(final.content);
        for (const [k, v] of Object.entries(final.usage ?? {})) if (typeof v === "number") total[k] = (total[k] ?? 0) + v;
        meta.usage = total;
        meta.stop_reason = final.stop_reason;
        meta.model = final.model || meta.model;
        if (final.stop_reason === "refusal" && final.content.every((b: any) => b.type !== "text" || !b.text)) throw new Error("refusal");
        // Turno pausado pela API: continua de onde parou, sem passar do limite de buscas da resposta.
        if (final.stop_reason === "max_tokens" && !continuou) {
          const parcial = paraContinuar(final.content);
          if (!parcial) break;
          continuou = true;
          msgs.push({ role: "assistant", content: parcial });
          continue;
        }
        if ((final.stop_reason as string) !== "pause_turn" || busca.buscas >= BUSCA_MAX_POR_RESPOSTA) break;
        msgs.push({ role: "assistant", content: final.content });
      }
    }

    // Reserva: Lovable AI Gateway (OpenAI-compatible), como sempre funcionou.
    async function* gatewayText(meta: AiMeta): AsyncGenerator<string> {
      if (diag) {
        const stream = await streamChatCompletion({
          model: "google/gemini-3-flash-preview",
          messages: messages.map((m) => ({ role: m.role === "system" ? "system" : m.role === "assistant" ? "assistant" : "user", content: m.content })),
        });
        for await (const event of stream) {
          if ("usage" in event && event.usage) meta.usage = event.usage;
          if ("choices" in event) for (const choice of event.choices) {
            const content = choice.delta?.content;
            if (typeof content === "string" && content) yield content;
          }
        }
        return;
      }
      if (!LOVABLE_API_KEY) throw new Error("LOVABLE_API_KEY is not configured");
      const aiResponse = await fetch("https://ai.gateway.lovable.dev/v1/chat/completions", {
        method: "POST",
        headers: {
          "Lovable-API-Key": LOVABLE_API_KEY,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          model: GATEWAY_MODEL,
          messages,
          stream: true,
        }),
      });
      if (!aiResponse.ok) {
        const errText = await aiResponse.text();
        const err = new Error(errText.slice(0, 300)) as Error & { status?: number };
        err.status = aiResponse.status;
        throw err;
      }
      const reader = aiResponse.body!.getReader();
      const decoder = new TextDecoder();
      let buffer = "";
      while (true) {
        const { done, value } = await reader.read();
        if (done) return;
        buffer += decoder.decode(value, { stream: true });
        let newlineIndex: number;
        while ((newlineIndex = buffer.indexOf("\n")) !== -1) {
          let line = buffer.slice(0, newlineIndex);
          buffer = buffer.slice(newlineIndex + 1);
          if (line.endsWith("\r")) line = line.slice(0, -1);
          if (!line.startsWith("data: ")) continue;
          const jsonStr = line.slice(6).trim();
          if (jsonStr === "[DONE]" || !jsonStr) continue;
          try {
            const parsed = JSON.parse(jsonStr);
            if (parsed.usage) meta.usage = parsed.usage;
            const text = parsed.choices?.[0]?.delta?.content;
            if (text) yield text as string;
          } catch {
            /* partial JSON */
          }
        }
      }
    }

    // Prompt-ponte cortado: pede só o bloco de novo, uma vez, sem transmitir nada para a tela.
    async function pedirPonteDeNovo(visivel: string): Promise<string> {
      const hist = [...safeHistory, { role: "user" as const, content: message }, { role: "assistant" as const, content: visivel || "(resposta anterior)" }];
      if (useAnthropic) {
        const client = new Anthropic({ apiKey: ANTHROPIC_API_KEY!, maxRetries: 0 });
        const final = await client.messages.stream({
          model: AI_MODEL,
          max_tokens: 4096,
          system: [{ type: "text", text: systemPromptBase, cache_control: { type: "ephemeral" } }],
          messages: buildAnthropicMessages(contextSection, hist, PONTE_PEDIDO_DE_NOVO),
          output_config: { effort: "low" },
        } as any).finalMessage();
        logUsage({ provider: "anthropic", model: final.model || AI_MODEL, usage: final.usage, stop_reason: final.stop_reason }, { ponte: "de_novo" });
        return final.content.map((b: any) => (b.type === "text" ? b.text : "")).join("");
      }
      if (!LOVABLE_API_KEY) throw new Error("LOVABLE_API_KEY is not configured");
      const r = await fetch("https://ai.gateway.lovable.dev/v1/chat/completions", {
        method: "POST",
        headers: { "Lovable-API-Key": LOVABLE_API_KEY, "Content-Type": "application/json" },
        body: JSON.stringify({ model: GATEWAY_MODEL, messages: [messages[0], ...hist, { role: "user", content: PONTE_PEDIDO_DE_NOVO }] }),
      });
      if (!r.ok) throw new Error(`gateway ${r.status}`);
      const j = await r.json();
      logUsage({ provider: "lovable", model: GATEWAY_MODEL, usage: j.usage }, { ponte: "de_novo" });
      return String(j.choices?.[0]?.message?.content ?? "");
    }

    // Espera o primeiro trecho antes de responder: se a Anthropic falhar antes de começar, cai na reserva.
    let meta: AiMeta = { provider: "lovable", model: GATEWAY_MODEL };
    let gen: AsyncGenerator<string> | null = null;
    let first: IteratorResult<string> | null = null;
    let fallbackReason: string | null = null;

    if (sofiaDirect) {
      const text = sofiaDirect;
      meta = { provider: "lovable", model: "sistema" };
      gen = (async function* () { yield text; })();
      first = await gen.next();
    } else if (useAnthropic) {
      const attempts = callPlan.map((config) => ({ config, meta: { provider: "anthropic", model: config.model } as AiMeta }));
      const started = await startTextAttempt(
        attempts,
        (attempt) => (ayaOn ? ayaBuscaText(attempt.meta) : anthropicText(attempt.meta, attempt.config)),
        (attempt, error) => {
          const reason = `${attempt.config.model}: ${describeAiError(error)}`;
          fallbackReason = fallbackReason ? `${fallbackReason}; ${reason}` : reason;
          logUsage(attempt.meta, { discarded: true, fallback_reason: reason, writer_attempt: attempt.config.writer });
          console.error("Modelo falhou antes do primeiro texto, tentando a reserva:", reason);
        },
      );
      if (started) {
        meta = started.attempt.meta;
        gen = started.generator;
        first = started.first;
      }
    }

    if (!gen) {
      meta = { provider: "lovable", model: GATEWAY_MODEL };
      gen = gatewayText(meta);
      try {
        first = await gen.next();
      } catch (e) {
        const status = (e as { status?: number })?.status;
        console.error("Lovable AI error:", status, describeAiError(e));
        if (diag) {
          // Sofia nova não depende da IA: sem texto dela, o sistema segue com a frase reserva.
          gen = (async function* (): AsyncGenerator<string> {})();
          first = await gen.next();
        } else if (status === 429) {
          return new Response(JSON.stringify({ error: "Muitas requisições. Aguarde um momento e tente novamente." }), {
            status: 429,
            headers: { ...corsHeaders, "Content-Type": "application/json" },
          });
        } else {
          return new Response(JSON.stringify({ error: "Erro ao conectar com a IA" }), {
            status: 500,
            headers: { ...corsHeaders, "Content-Type": "application/json" },
          });
        }
      }
    }

    // Mesmo formato SSE de sempre para a tela: data: {"text": "..."} e data: [DONE]
    const encoder = new TextEncoder();
    let fullResponse = "";
    let keepPrefix = "";
    let tagFilter = new TagStreamFilter();
    // Com o prompt-ponte ligado, o bloco e os delimitadores nunca chegam à tela enquanto a resposta chega.
    let ponteFilter = ponteOn ? new PonteStreamFilter() : null;
    let ponteSalva: Record<string, unknown> | null = null;

    const readable = new ReadableStream({
      async start(controller) {
        const send = (chunk: string) => {
          try {
            controller.enqueue(encoder.encode(chunk));
          } catch {
            /* a aluna fechou a tela; segue para salvar a resposta */
          }
        };
        const emit = (text: string) => {
          // Aviso de busca em andamento: vai só para a tela, nunca para o texto da resposta.
          if (text.startsWith(STATUS_PREFIXO)) {
            send(`data: ${JSON.stringify({ status: text.slice(STATUS_PREFIXO.length) })}\n\n`);
            return;
          }
          fullResponse += text;
          const semTags = tagFilter.push(text);
          const filtered = ponteFilter ? ponteFilter.push(semTags) : semTags;
          if (filtered) send(`data: ${JSON.stringify({ text: filtered })}\n\n`);
        };

        try {
          let cur = first!;
          // SOFIA, durante as perguntas: a resposta do modelo é conferida antes de ir para a tela.
          // Se com ela as seis ficam completas, a revelação da trilha sai nesta mesma resposta;
          // senão, a mensagem tem de trazer a pergunta que o sistema espera.
          const sofiaLastAnswer = agent_id === "sofia" && !diag && !sofiaDirect && !sofiaJaCalculado && !!sofiaStep;
          if (diag && diag.tipo === "modelo") {
            // SOFIA NOVA: o texto da IA nunca vai direto para a tela. O sistema lê os marcadores,
            // registra, e monta a mensagem com a pergunta fixa (ou o resultado).
            let buf = "";
            try {
              while (!cur.done) {
                buf += cur.value;
                cur = await gen!.next();
              }
            } catch (e) {
              console.error("sofia nova: IA falhou no meio:", describeAiError(e));
              buf = "";
            }
            if (meta.provider === "anthropic" && meta.stop_reason === "refusal") {
              logUsage(meta, { discarded: true });
              fallbackReason = "refusal";
              buf = "";
              meta = { provider: "lovable", model: GATEWAY_MODEL };
              try {
                for await (const t of gatewayText(meta)) buf += t;
              } catch (e) {
                console.error("sofia nova: reserva falhou:", describeAiError(e));
                buf = "";
              }
            }
            diagSaida = diag.concluir(buf);
            // Só transmite depois de salvar a rodada inteira. Pergunta e resposta não podem se desencontrar.
            fullResponse = diagSaida.texto;
          } else if (diagSaida) {
            fullResponse = diagSaida.texto;
          } else if (sofiaLastAnswer) {
            let buf = "";
            while (!cur.done) {
              buf += cur.value;
              cur = await gen!.next();
            }
            const step = sofiaStep!;
            buf = fixSofiaTags(buf, step.question, step.letter);
            const merged = { ...sofiaRespostas, ...parseSofiaAnswers(buf) };
            if (sofiaAnswersComplete(merged) && meta.stop_reason !== "refusal") {
              logUsage(meta, { sofia_step: "registro", ...(fallbackReason ? { fallback_reason: fallbackReason } : {}) });
              fallbackReason = null;
              // a revelação é escrita pelo sistema, na mesma mensagem, sem depender do modelo
              sofiaStep = null;
              keepPrefix = sofiaAnswerTags(buf) + "\n\n";
              fullResponse = keepPrefix;
              emit(sofiaReveal(merged));
            } else {
              emit(meta.stop_reason === "refusal" ? buf : ensureSofiaQuestion(buf, step.question));
            }
          } else {
            while (!cur.done) {
              emit(cur.value);
              cur = await gen!.next();
            }
          }
          // Recusa da Anthropic depois de já ter começado: descarta o trecho e refaz pela reserva.
          if (!diag && meta.provider === "anthropic" && meta.stop_reason === "refusal") {
            logUsage(meta, { discarded: true });
            fallbackReason = "refusal";
            fullResponse = keepPrefix;
            tagFilter = new TagStreamFilter();
            if (ponteFilter) ponteFilter = new PonteStreamFilter();
            send(`data: ${JSON.stringify({ text: "\n\n" })}\n\n`);
            meta = { provider: "lovable", model: GATEWAY_MODEL };
            for await (const t of gatewayText(meta)) emit(t);
          }
        } catch (e) {
          console.error("chat stream error:", meta.provider, describeAiError(e));
        }

        // Flush any remaining text that was held while waiting for a tag close
        const flushedTags = tagFilter.flush();
        const flushed = ponteFilter ? ponteFilter.push(flushedTags) + ponteFilter.flush() : flushedTags;
        if (flushed) send(`data: ${JSON.stringify({ text: flushed })}\n\n`);

        // AYA: nada sem fonte. Se a busca falhou e não sobrou texto, o sistema diz isso; link que não veio da
        // busca nem da conversa perde o endereço; as fontes ficam guardadas com a mensagem; o uso é registrado.
        if (ayaOn) {
          try {
            const semSinais = (t: string) => t.replace(/\[\[[^\]]*\]\]/g, "");
            if (!semSinais(fullResponse).trim()) emit(AYA_FALHA);
            // Ainda parou no limite depois de continuar: sai o pedaço final incompleto (nunca link quebrado).
            let aparado = false;
            if (meta.provider === "[REDACTED]" && meta.stop_reason === "max_tokens") {
              const inteiro = semCorteNoFim(fullResponse);
              fullResponse = inteiro ? `${inteiro}\n\n${AYA_PAROU}` : AYA_FALHA;
              aparado = true;
            }
            const daConversa = linksDaConversa([...safeHistory, { content: message }]);
            const conferido = conferirLinks(fullResponse, (u) => busca.conhece(u) || daConversa.has(chaveDoLink(u)));
            if (conferido.removidos > 0 || aparado) {
              fullResponse = conferido.texto;
              send(`data: ${JSON.stringify({ replace: semSinais(fullResponse).trim() })}\n\n`);
            }
            const lista = listaDeFontes(busca.fontes(fullResponse));
            if (lista) emit(lista);
            console.log(JSON.stringify({ aya_busca: true, provider: meta.provider, buscas: busca.buscas, erros: busca.erros, links_sem_fonte: conferido.removidos }));
            if (busca.buscas > 0 || busca.erros.length > 0) {
              await fetch(`${supabaseUrl}/rest/v1/web_search_usage`, {
                method: "POST",
                headers: { apikey: supabaseServiceKey, Authorization: `Bearer ${supabaseServiceKey}`, "Content-Type": "application/json" },
                body: JSON.stringify({ user_id: userId, agent_id, session_id, searches: busca.buscas, errors: busca.erros.length }),
              });
            }
          } catch (e) {
            console.error("aya: erro ao fechar a resposta:", describeAiError(e));
          }
        }

        // ENCERRAMENTO (pacote de melhorias): a Aya só dá a etapa como pronta com formato e preço fechados,
        // e o texto de quem encerra cita a mesma próxima especialista que o botão mostra.
        if (melhoriasOn && naTrilha && temEtapaPronta(fullResponse)) {
          if (agent_id === "aya" && semTalia && !ayaPodeConcluir([...safeHistory, { role: "assistant", content: fullResponse }])) {
            fullResponse = semEtapaPronta(fullResponse);
          } else if (proxima) {
            const certo = corrigirProxima(fullResponse, proxima, robosDaTrilha);
            if (certo !== fullResponse) {
              fullResponse = certo;
              const visivel = (ponteOn ? extrairPonte(certo).visivel : certo).replace(/\[\[[^\]]*\]\]/g, "").trim();
              send(`data: ${JSON.stringify({ replace: visivel })}\n\n`);
            }
          }
        }

        // PROMPT-PONTE: tira o bloco da resposta, guarda o prompt e deixa na conversa só um marcador curto.
        // Bloco cortado é pedido de novo uma vez; se falhar, segue só a entrega direta, sem erro para a aluna.
        if (ponteOn && fullResponse) {
          const vivo = setInterval(() => send(": aguarde\n\n"), 10000);
          try {
            const fim = await concluirPonte({
              raw: fullResponse,
              nomeAluna: profile?.name,
              pedirDeNovo: pedirPonteDeNovo,
            });
            let visivel = fim.visivel;
            let acrescimo = fim.acrescimo;
            if (fim.ponte) {
              const ins = await fetch(`${supabaseUrl}/rest/v1/bridge_prompts`, {
                method: "POST",
                headers: {
                  apikey: supabaseServiceKey,
                  Authorization: `Bearer ${supabaseServiceKey}`,
                  "Content-Type": "application/json",
                  Prefer: "return=representation",
                },
                body: JSON.stringify({ user_id: userId, project_id: project_id ?? null, session_id, agent_id, delivery_type: fim.ponte.tipo, content: fim.ponte.texto }),
              });
              const rows = ins.ok ? await ins.json() : null;
              if (Array.isArray(rows) && rows[0]?.id) {
                ponteSalva = rows[0];
                visivel = `${visivel}\n\n${ponteMarca(rows[0].id)}`;
              } else {
                console.error("prompt-ponte: não salvou:", ins.status);
              }
            }
            if (acrescimo) send(`data: ${JSON.stringify({ text: acrescimo })}\n\n`);
            fullResponse = visivel;
            console.log(JSON.stringify({ ponte: fim.ponte ? "ok" : "sem", de_novo: fim.tentouDeNovo, tipo: fim.ponte?.tipo ?? null, chars: fim.ponte?.texto.length ?? 0, stop_reason: meta.stop_reason ?? null }));
          } catch (e) {
            console.error("prompt-ponte: erro ao concluir:", describeAiError(e));
          } finally {
            clearInterval(vivo);
          }
        }

        // SOFIA: no texto salvo fica só o marcador da pergunta que estava em aberto
        if (sofiaStep && fullResponse) fullResponse = fixSofiaTags(fullResponse, sofiaStep.question, sofiaStep.letter);
        // SOFIA: com as seis respostas já registradas, o modelo não registra nem troca resposta
        if (agent_id === "sofia" && !diag && sofiaNote && !sofiaDirect && fullResponse) fullResponse = stripSofiaAnswerTags(fullResponse);

        // SOFIA NOVA: salva o estado do diagnóstico e, na confirmação, o resumo e a trilha do projeto.
        if (diag && diagSaida && fullResponse) {
          try {
            const st = diagSaida.estado;
            const confirmada = diagSaida.confirmar;
            const service = createClient(supabaseUrl, supabaseServiceKey);
            const committed = await service.rpc("sofia_commit", {
              p_session: session_id, p_user: userId, p_project: project_id, p_token: diagToken,
              p_state: st, p_message: message, p_reply: fullResponse,
              p_trilha: confirmada && SOFIA_TRILHAS[confirmada].ativa ? SOFIA_TRILHAS[confirmada].projeto : null,
              p_summary: confirmada ? resumoSalvo(st) : null,
            });
            if (committed.error) throw committed.error;
            const text = fullResponse;
            fullResponse = "";
            emit(text);
          } catch (e) {
            console.error("sofia nova: erro ao salvar:", e);
            send(`data: ${JSON.stringify({ error: "Não consegui salvar sua resposta. Envie de novo para continuar." })}\n\n`);
          }
        }

        // SOFIA: grava a trilha confirmada no projeto
        if (agent_id === "sofia" && !diag && project_id && fullResponse) {
          const tm = fullResponse.match(/\[\[\s*TRILHA_CONFIRMADA\s*:\s*(af|ugc|pp|dk)\s*\]\]/i);
          if (tm) {
            try {
              await fetch(`${supabaseUrl}/rest/v1/projects?id=eq.${project_id}&user_id=eq.${userId}`, {
                method: "PATCH",
                headers: {
                  apikey: supabaseServiceKey,
                  Authorization: `Bearer ${supabaseServiceKey}`,
                  "Content-Type": "application/json",
                },
                body: JSON.stringify({ trilha: tm[1].toLowerCase() }),
              });
            } catch (e) {
              console.error("sofia trilha patch error:", e);
            }
          }
        }
        // Save assistant response (with raw markers intact)
        if (fullResponse && !diag) {
          try {
            await fetch(`${supabaseUrl}/rest/v1/messages`, {
              method: "POST",
              headers: {
                apikey: supabaseServiceKey,
                Authorization: `Bearer ${supabaseServiceKey}`,
                "Content-Type": "application/json",
              },
              body: JSON.stringify({ session_id, role: "assistant", content: fullResponse }),
            });
          } catch (e) {
            console.error("save assistant message error:", e);
          }
        }
        // O cartão só aparece depois que a resposta está salva com o marcador.
        if (ponteSalva) send(`data: ${JSON.stringify({ ponte: ponteSalva })}\n\n`);
        // Sinal de entrega concluída (pacote de melhorias): a tela mostra o botão de concluir e seguir.
        if (melhoriasOn && temEtapaPronta(fullResponse)) send(`data: ${JSON.stringify({ pronta: true })}\n\n`);
        logUsage(meta, fallbackReason ? { fallback_reason: fallbackReason } : {});
        send("data: [DONE]\n\n");
        try {
          controller.close();
        } catch {
          /* já fechado */
        }
      },
    });

    return new Response(readable, {
      headers: {
        ...corsHeaders,
        "Content-Type": "text/event-stream",
        "Cache-Control": "no-cache",
      },
    });
  } catch (error) {
    console.error("chat error:", error);
    return new Response(JSON.stringify({ error: error instanceof Error ? error.message : "Erro desconhecido" }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
