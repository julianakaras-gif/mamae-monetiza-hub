import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { corsHeaders } from "npm:@supabase/supabase-js@2/cors";
import { z } from "npm:zod@3.25.76";
import { accessState, hasActiveAccess } from "../_shared/access.ts";
import { perguntaEmAberto, RETOMADA, SOFIA_ABERTURA, sofiaNovaAtiva } from "../_shared/sofia-diag.ts";
import { precisaSofiaNova } from "../_shared/sofia-lifecycle.ts";
import { projetosComSofiaAntiga } from "../_shared/sofia-antiga-db.ts";
import { contaDeTestePonte } from "../_shared/ponte-teste.ts";
import { veSofiaNovaComoTeste } from "../_shared/melhorias.ts";

const json = (x: unknown, status = 200) => new Response(JSON.stringify(x), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });
const bodySchema = z.object({ project_id: z.string().uuid(), session_id: z.string().uuid().optional() });
Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  try {
    const authorization = req.headers.get("Authorization");
    if (!authorization?.startsWith("Bearer ")) return json({ error: "Não autorizado" }, 401);
    const url = Deno.env.get("SUPABASE_URL")!;
    const user = createClient(url, Deno.env.get("SUPABASE_ANON_KEY")!, { global: { headers: { Authorization: authorization } } });
    const { data, error } = await user.auth.getClaims(authorization.slice(7));
    if (error || !data?.claims?.sub) return json({ error: "Não autorizado" }, 401);
    const uid = data.claims.sub;
    const parsed = bodySchema.safeParse(await req.json());
    if (!parsed.success) return json({ error: "Requisição inválida" }, 400);
    const admin = createClient(url, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
    const { project_id, session_id } = parsed.data;
    const [pr, proj, progress, diagnostics] = await Promise.all([
      admin.from("profiles").select("is_admin,subscription_status,subscription_plan,access_source,access_until").eq("id", uid).single(),
      admin.from("projects").select("id,trilha").eq("id", project_id).eq("user_id", uid).single(),
      admin.from("user_progress").select("agent_id,completed,skipped").eq("user_id", uid).eq("project_id", project_id),
      admin.from("sofia_diagnostics").select("session_id,state,confirmed_at").eq("user_id", uid).eq("project_id", project_id).order("created_at", { ascending: false }).limit(1),
    ]);
    if (proj.error || !proj.data || accessState(pr.data) === "none") return json({ error: "Acesso negado" }, 403);
    if (progress.error || diagnostics.error) return json({ error: "Não foi possível abrir a Sofia" }, 500);
    const nova = sofiaNovaAtiva(Deno.env.get("SOFIA_NOVA"), veSofiaNovaComoTeste(Deno.env.get("MELHORIAS"), pr.data?.is_admin === true, contaDeTestePonte(data.claims.email)));
    if (!nova) return json({ nova: false });
    const temDiag = !!diagnostics.data?.length;
    // Projeto sem trilha em que ela já respondeu à Sofia antiga: continua com a antiga.
    const antiga = !temDiag && !proj.data.trilha && (await projetosComSofiaAntiga(admin, uid, [project_id])).has(project_id);
    if (!precisaSofiaNova(proj.data.trilha, progress.data ?? [], temDiag, antiga)) return json({ nova: false });

    let atual = diagnostics.data?.[0];
    // Só abre conversa nova para quem tem acesso ativo; uma conta encerrada vê as antigas.
    if (!atual && hasActiveAccess(pr.data)) {
      const opened = await admin.rpc("sofia_open", { p_project: project_id, p_user: uid, p_opening: SOFIA_ABERTURA });
      if (opened.error) throw opened.error;
      const d = await admin.from("sofia_diagnostics").select("session_id,state,confirmed_at").eq("session_id", opened.data).single();
      if (d.error) throw d.error;
      atual = d.data;
    }
    if (!atual) return json({ nova: false });
    // Todas as conversas anteriores ficam acessíveis, por ID, para a própria dona.
    const anteriores: { id: string; started_at: string }[] = [];
    for (let offset = 0; ; ) {
      const p = await admin.from("agent_sessions").select("id,started_at").eq("user_id", uid).eq("project_id", project_id).eq("agent_id", "sofia").neq("id", atual.session_id).order("started_at", { ascending: false }).range(offset, offset + 199);
      if (p.error) throw p.error;
      if (!p.data.length) break;
      anteriores.push(...p.data); offset += p.data.length;
    }
    const sid = session_id && anteriores.some((s) => s.id === session_id) ? session_id : atual.session_id;
    const msgs = await admin.from("messages").select("id,role,content").eq("session_id", sid).order("created_at", { ascending: true });
    if (msgs.error) throw msgs.error;
    const historico = sid !== atual.session_id;
    const pergunta = !historico && perguntaEmAberto(atual.state as import("../_shared/sofia-diag.ts").EstadoSofia);
    return json({ nova: true, session_id: sid, current_session_id: atual.session_id, historico, anteriores, confirmed: !!atual.confirmed_at, messages: msgs.data, retomada: pergunta ? `${RETOMADA}\n\n${pergunta}` : null });
  } catch (e) {
    console.error("open-sofia:", e);
    return json({ error: "Não foi possível abrir a Sofia" }, 500);
  }
});
