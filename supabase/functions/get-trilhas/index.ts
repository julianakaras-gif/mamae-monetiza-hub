import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { corsHeaders } from "npm:@supabase/supabase-js@2/cors";
import { AGENT_WELCOMES } from "../_shared/agent-welcomes.ts";
import { accessState } from "../_shared/access.ts";
import { trilhasFor, isTrilhaId } from "../_shared/trilhas.ts";
import { precisaSofiaNova, usaEtapasNovas } from "../_shared/sofia-lifecycle.ts";
import { trilhaDoProjeto } from "../_shared/trilha-defs.ts";
import { lerTaliaEFormato } from "../_shared/talia-db.ts";
import { projetosComSofiaAntiga } from "../_shared/sofia-antiga-db.ts";
import { SOFIA_ABERTURA, sofiaNovaAtiva } from "../_shared/sofia-diag.ts";
import { ponteAgentes } from "../_shared/prompt-ponte.ts";
import { contaDeTestePonte } from "../_shared/ponte-teste.ts";
import { melhoriasAtivas, semTaliaNoProjeto, veSofiaNovaComoTeste } from "../_shared/melhorias.ts";
import { ABERTURAS_FIXAS } from "../_shared/melhorias-prompts.ts";

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });

// Entrega as etapas só das trilhas dos projetos de quem pede (administradora recebe todas).
Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  try {
    const authHeader = req.headers.get("Authorization");
    if (!authHeader?.startsWith("Bearer ")) return json({ error: "Não autorizado" }, 401);

    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const userClient = createClient(supabaseUrl, Deno.env.get("SUPABASE_ANON_KEY")!, {
      global: { headers: { Authorization: authHeader } },
    });
    const { data: claimsData, error: claimsError } = await userClient.auth.getClaims(authHeader.replace("Bearer ", ""));
    if (claimsError || !claimsData?.claims?.sub) return json({ error: "Não autorizado" }, 401);
    const userId = claimsData.claims.sub as string;

    const admin = createClient(supabaseUrl, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
    const [{ data: profile }, { data: projects, error }] = await Promise.all([
      admin.from("profiles").select("is_admin, subscription_status, subscription_plan, access_source, access_until").eq("id", userId).maybeSingle(),
      admin.from("projects").select("id,trilha").eq("user_id", userId),
    ]);
    if (error) return json({ error: "Não foi possível carregar a trilha" }, 500);

    if (accessState(profile) === "none") return json({ error: "Acesso não liberado" }, 403);
    // Sofia nova: abertura nova e Produto Próprio começando na Aya, para quem já está nela.
    // Conta de teste (e-mail do token verificado): entra na Sofia nova e no pacote de melhorias enquanto estão em teste.
    const contaTeste = contaDeTestePonte(claimsData.claims.email);
    const nova = sofiaNovaAtiva(Deno.env.get("SOFIA_NOVA"), veSofiaNovaComoTeste(Deno.env.get("MELHORIAS"), profile?.is_admin === true, contaTeste));
    // Pacote de melhorias em teste: a tela só recebe "sim" ou "não" para a conta logada.
    const melhorias = melhoriasAtivas(Deno.env.get("MELHORIAS"), profile?.is_admin === true, contaTeste);
    const [progress, diag] = await Promise.all([
      admin.from("user_progress").select("project_id,agent_id,completed,skipped").eq("user_id", userId),
      admin.from("sofia_diagnostics").select("project_id,confirmed_at").eq("user_id", userId),
    ]);
    if (progress.error || diag.error) throw progress.error || diag.error;
    // Pacote de melhorias: projeto de Produto Próprio sem conversa com a Talia segue sem ela (a Aya fecha formato e preço).
    const talia = melhorias && (projects ?? []).some((p) => p.trilha === "pp")
      ? await lerTaliaEFormato(supabaseUrl, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, userId)
      : null;
    // Quem já respondeu à Sofia antiga num projeto ainda sem trilha continua com ela.
    const comDiag = new Set((diag.data ?? []).map((r) => r.project_id));
    const antiga = nova
      ? await projetosComSofiaAntiga(admin, userId, (projects ?? []).filter((p) => !p.trilha && !comDiag.has(p.id)).map((p) => p.id))
      : new Set<string>();
    const projectTrilhas: Record<string, unknown> = {};
    const resetProjects: string[] = [];
    for (const p of projects ?? []) {
      const rows = (progress.data ?? []).filter((r) => r.project_id === p.id);
      const d = (diag.data ?? []).filter((r) => r.project_id === p.id);
      const novaEtapa = usaEtapasNovas(rows, d.some((r) => !!r.confirmed_at));
      if (isTrilhaId(p.trilha)) {
        const t = talia?.get(p.id);
        const semTalia = semTaliaNoProjeto({
          melhorias, trilha: p.trilha, temConversaTalia: t?.temTalia === true,
          taliaFeita: rows.some((r) => r.agent_id === "talia" && (r.completed || r.skipped)),
        });
        // Sem o pacote, semTalia é sempre falso e as etapas são exatamente as de sempre.
        projectTrilhas[p.id] = trilhaDoProjeto(p.trilha, {
          nova: novaEtapa, semTalia, formato: t?.formato ?? null,
          feitos: new Set(rows.filter((r) => r.completed || r.skipped).map((r) => r.agent_id)),
        });
      }
      if (nova && !d.some((r) => !!r.confirmed_at) && precisaSofiaNova(p.trilha, rows, d.length > 0, antiga.has(p.id))) resetProjects.push(p.id);
    }
    return json({
      trilhas: trilhasFor((projects ?? []).map((p) => p.trilha), profile?.is_admin === true, nova),
      projectTrilhas, resetProjects, sofiaNova: nova,
      // especialistas com prompt-ponte para esta conta (vazio para quem não tem)
      promptPonte: ponteAgentes(Deno.env.get("PROMPT_PONTE"), profile?.is_admin === true, contaTeste),
      melhorias,
      // Com o pacote ligado, a abertura fixa de reserva é a nova (a Aya não diz que está sem internet).
      welcomes: { ...AGENT_WELCOMES, ...(melhorias ? ABERTURAS_FIXAS : {}), ...(nova ? { sofia: SOFIA_ABERTURA } : {}) },
    });
  } catch (e) {
    console.error("get-trilhas error:", e);
    return json({ error: "Não foi possível carregar a trilha" }, 500);
  }
});
