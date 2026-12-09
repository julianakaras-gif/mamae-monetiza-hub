import { createClient } from "npm:@supabase/supabase-js@2";
import { corsHeaders } from "npm:@supabase/supabase-js@2/cors";
import { z } from "npm:zod@3";
import { decideAccess, endOfDayBrasilia, normalizeEmail, type ExistingProfile } from "./logic.ts";

const SITE_URL = "https://sejadesperta.lovable.app";
const MAX_STUDENTS = 100;

const BodySchema = z.object({
  students: z.array(z.unknown()).min(1).max(MAX_STUDENTS),
  send_email: z.boolean().optional().default(false),
});

const StudentSchema = z.object({
  nome: z.string().trim().min(1, "nome obrigatório").max(200),
  email: z.string().email("e-mail inválido").max(255),
  tipo: z.enum(["vitalicia", "anual"], { errorMap: () => ({ message: "tipo deve ser vitalicia ou anual" }) }),
  acesso_ate: z.string(),
});

type Row = {
  email: string;
  resultado: "criada" | "atualizada" | "ja_assinante" | "erro";
  access_until: string | null;
  email_enviado: boolean;
  erro: string | null;
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });

function randomPassword(): string {
  const bytes = new Uint8Array(24);
  crypto.getRandomValues(bytes);
  return btoa(String.fromCharCode(...bytes)) + "Aa1!";
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "Método não permitido" }, 405);

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const anonKey = Deno.env.get("SUPABASE_ANON_KEY")!;

    // SECURITY: só administradora logada (mesma checagem do create-user). Qualquer outra pessoa recebe 403.
    const authHeader = req.headers.get("Authorization");
    if (!authHeader) return json({ error: "Forbidden" }, 403);
    const asCaller = createClient(supabaseUrl, anonKey, { global: { headers: { Authorization: authHeader } } });
    const { data: { user }, error: userError } = await asCaller.auth.getUser();
    if (userError || !user) return json({ error: "Forbidden" }, 403);
    const { data: callerProfile, error: callerError } = await asCaller
      .from("profiles")
      .select("is_admin")
      .eq("id", user.id)
      .maybeSingle();
    if (callerError || !callerProfile?.is_admin) return json({ error: "Forbidden" }, 403);

    let rawBody: unknown;
    try {
      rawBody = await req.json();
    } catch {
      return json({ error: "JSON inválido" }, 400);
    }
    const parsed = BodySchema.safeParse(rawBody);
    if (!parsed.success) {
      return json({ error: `Envie de 1 a ${MAX_STUDENTS} alunas por chamada`, fields: parsed.error.flatten().fieldErrors }, 400);
    }
    const { students, send_email: sendEmail } = parsed.data;

    const admin = createClient(supabaseUrl, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
    const anon = createClient(supabaseUrl, anonKey, { auth: { persistSession: false } });

    const processStudent = async (raw: unknown): Promise<Row> => {
      const input = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
      const email = normalizeEmail(input.email);
      const row: Row = { email, resultado: "erro", access_until: null, email_enviado: false, erro: null };
      try {
        const student = StudentSchema.safeParse({ ...input, email });
        if (!student.success) {
          row.erro = student.error.issues[0]?.message || "dados inválidos";
          return row;
        }
        const acessoAte = endOfDayBrasilia(student.data.acesso_ate);
        if (!acessoAte) {
          row.erro = "acesso_ate deve ser uma data válida no formato AAAA-MM-DD";
          return row;
        }
        const { nome, tipo } = student.data;

        // Procura a aluna pelo e-mail no perfil
        const cols = "id, name, subscription_status, access_until, access_source";
        const emailPattern = email.replace(/[\\%_]/g, (c) => "\\" + c);
        const { data: byEmail, error: findError } = await admin
          .from("profiles").select(cols).ilike("email", emailPattern).limit(1).maybeSingle();
        if (findError) throw new Error(findError.message);

        let userId: string | null = byEmail?.id ?? null;
        let existing: (ExistingProfile & { name: string | null }) | null = byEmail ?? null;
        let exists = !!byEmail;

        if (!userId) {
          const { data: created, error: createError } = await admin.auth.admin.createUser({
            email,
            password: randomPassword(),
            email_confirm: true,
            user_metadata: { name: nome },
          });
          if (created?.user) {
            userId = created.user.id;
          } else {
            // Já existe no login, mas sem perfil com esse e-mail: procura na lista
            for (let page = 1; page <= 20 && !userId; page++) {
              const { data: list } = await admin.auth.admin.listUsers({ page, perPage: 1000 });
              const found = list?.users?.find((u) => (u.email || "").toLowerCase() === email);
              if (found) userId = found.id;
              if (!list?.users?.length || list.users.length < 1000) break;
            }
            if (!userId) throw new Error("Não foi possível criar a conta: " + (createError?.message || ""));
            exists = true;
            const { data: byId } = await admin.from("profiles").select(cols).eq("id", userId).maybeSingle();
            existing = byId ?? null;
          }
        }

        const decision = decideAccess(exists, existing, acessoAte);
        row.access_until = decision.access_until;
        if (decision.resultado === "ja_assinante") {
          row.resultado = "ja_assinante";
          return row;
        }

        const update: Record<string, unknown> = {
          id: userId,
          email,
          subscription_status: "active",
          subscription_plan: tipo,
          access_until: decision.access_until,
          access_source: "migracao",
        };
        if (!exists || !existing?.name) update.name = nome;
        const { error: upError } = await admin.from("profiles").upsert(update, { onConflict: "id" });
        if (upError) throw new Error("Erro ao liberar acesso: " + upError.message);
        row.resultado = decision.resultado;

        if (sendEmail) {
          const { error: mailError } = await anon.auth.resetPasswordForEmail(email, {
            redirectTo: SITE_URL + "/reset-password",
          });
          if (mailError) {
            row.erro = "Acesso liberado, mas o e-mail não foi enviado: " + mailError.message;
          } else {
            row.email_enviado = true;
            await admin.from("profiles").update({ migration_email_sent_at: new Date().toISOString() }).eq("id", userId);
          }
        }
        return row;
      } catch (e) {
        row.erro = e instanceof Error ? e.message : "erro inesperado";
        return row;
      }
    };

    const results: Row[] = [];
    for (const s of students) results.push(await processStudent(s));
    return json({ results });
  } catch (e) {
    console.error("import-students", e);
    return json({ error: "Erro interno" }, 500);
  }
});
