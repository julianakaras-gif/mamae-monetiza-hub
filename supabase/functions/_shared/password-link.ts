import type { SupabaseClient } from "npm:@supabase/supabase-js@2";

// Link de "Criar minha senha" que vai dentro do e-mail de boas-vindas da migração.
// O mesmo tipo de link que a importação já gera; só o servidor chama.
export async function createPasswordLink(admin: SupabaseClient, to: string, redirectTo: string): Promise<string> {
  const { data: linkData, error: linkError } = await admin.auth.admin.generateLink({
    type: "recovery",
    email: to,
    options: { redirectTo },
  });
  const link = linkData?.properties?.action_link;
  if (linkError || !link) throw new Error("não foi possível gerar o link de criar senha: " + (linkError?.message || ""));
  return link;
}
