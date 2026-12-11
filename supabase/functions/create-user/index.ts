import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { strongPassword } from "../_shared/passwords.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });

  try {
    const authHeader = req.headers.get("Authorization");
    if (!authHeader) {
      return new Response(JSON.stringify({ error: "Unauthorized" }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Verify caller is admin
    const supabaseUser = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!, {
      global: { headers: { Authorization: authHeader } },
    });

    const {
      data: { user },
      error: userError,
    } = await supabaseUser.auth.getUser();

    if (userError || !user) {
      return new Response(JSON.stringify({ error: "Unauthorized" }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const { data: profile, error: profileError } = await supabaseUser
      .from("profiles")
      .select("is_admin")
      .eq("id", user.id)
      .maybeSingle();

    if (profileError || !profile?.is_admin) {
      return new Response(JSON.stringify({ error: "Forbidden" }), {
        status: 403,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Admin client with service_role
    const supabaseAdmin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);

    const body = await req.json();

    // === Ação de admin: editar dados / ativar / desativar uma aluna ===
    if (body?.action === "update") {
      const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
      const targetId = String(body.user_id || "");
      if (!UUID_RE.test(targetId)) {
        return new Response(JSON.stringify({ error: "user_id inválido" }), {
          status: 400,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
      const status = body.subscription_status;
      if (status !== "active" && status !== "inactive") {
        return new Response(JSON.stringify({ error: "status inválido" }), {
          status: 400,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
      const clean = (v: unknown, max = 200) => {
        const s = typeof v === "string" ? v.trim().slice(0, max) : "";
        return s || null;
      };
      const { data: updated, error: upError } = await supabaseAdmin
        .from("profiles")
        .update({
          name: clean(body.name),
          phone: clean(body.phone, 40),
          instagram_handle: clean(body.instagram_handle, 60),
          niche: clean(body.niche),
          target_audience: clean(body.target_audience, 500),
          subscription_plan: clean(body.subscription_plan, 40) || "mensal",
          subscription_status: status,
        })
        .eq("id", targetId)
        .select("id");
      if (upError) {
        return new Response(JSON.stringify({ error: upError.message }), {
          status: 400,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
      if (!updated || updated.length === 0) {
        return new Response(JSON.stringify({ error: "Aluna não encontrada" }), {
          status: 404,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
      return new Response(JSON.stringify({ success: true }), {
        status: 200,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const { email, full_name, phone, niche, instagram_handle, subscription_plan } = body;

    if (!email || !full_name) {
      return new Response(JSON.stringify({ error: "email e full_name são obrigatórios" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // SECURITY: a senha temporária nasce aqui no servidor, com gerador criptográfico.
    // Se a administradora digitar uma senha própria, ela precisa ter pelo menos 8 caracteres.
    const typedPassword = typeof body.password === "string" ? body.password : "";
    if (typedPassword && (typedPassword.length < 8 || typedPassword.length > 72)) {
      return new Response(JSON.stringify({ error: "A senha precisa ter entre 8 e 72 caracteres" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }
    const generated = !typedPassword;
    const password = typedPassword || strongPassword();

    // Create user in Auth
    let userId: string | null = null;
    const { data: authData, error: authError } = await supabaseAdmin.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      user_metadata: { name: full_name },
    });

    if (authError) {
      // Recupera login "órfão": existe no Auth mas não tem perfil (cadastro que falhou no meio)
      const { data: list } = await supabaseAdmin.auth.admin.listUsers({ page: 1, perPage: 1000 });
      const existing = list?.users?.find((u) => (u.email || "").toLowerCase() === String(email).toLowerCase());
      if (!existing) {
        return new Response(JSON.stringify({ error: authError.message }), {
          status: 400,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
      const { data: existingProfile } = await supabaseAdmin
        .from("profiles")
        .select("id")
        .eq("id", existing.id)
        .maybeSingle();
      if (existingProfile) {
        return new Response(JSON.stringify({ error: authError.message }), {
          status: 400,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
      const { error: pwError } = await supabaseAdmin.auth.admin.updateUserById(existing.id, {
        password,
        email_confirm: true,
        user_metadata: { name: full_name },
      });
      if (pwError) {
        return new Response(JSON.stringify({ error: pwError.message }), {
          status: 400,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
      userId = existing.id;
    } else {
      userId = authData.user.id;
    }

    // Cria ou atualiza o perfil (upsert garante que a aluna sempre tenha perfil)
    const { error: updateError } = await supabaseAdmin.from("profiles").upsert(
      {
        id: userId,
        email,
        name: full_name,
        phone: phone || null,
        niche: niche || null,
        instagram_handle: instagram_handle || null,
        subscription_plan: subscription_plan || "mensal",
        subscription_status: "active",
      },
      { onConflict: "id" },
    );

    if (updateError) {
      return new Response(
        JSON.stringify({ error: "Usuária criada mas perfil não atualizado: " + updateError.message }),
        { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    }

    // A senha gerada volta uma única vez, só para a administradora que criou a conta repassar à aluna.
    return new Response(JSON.stringify({ success: true, user_id: userId, ...(generated ? { temp_password: password } : {}) }), {
      status: 200,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (err) {
    return new Response(JSON.stringify({ error: err.message }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
