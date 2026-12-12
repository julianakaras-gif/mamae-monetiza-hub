import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { corsHeaders } from "npm:@supabase/supabase-js@2/cors";
import { AGENT_WELCOMES } from "../_shared/agent-welcomes.ts";
import { accessState } from "../_shared/access.ts";
import { trilhasFor } from "../_shared/trilhas.ts";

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
      admin.from("projects").select("trilha").eq("user_id", userId),
    ]);
    if (error) return json({ error: "Não foi possível carregar a trilha" }, 500);

    if (accessState(profile) === "none") return json({ error: "Acesso não liberado" }, 403);
    return json({ trilhas: trilhasFor((projects ?? []).map((p) => p.trilha), profile?.is_admin === true), welcomes: AGENT_WELCOMES });
  } catch (e) {
    console.error("get-trilhas error:", e);
    return json({ error: "Não foi possível carregar a trilha" }, 500);
  }
});
