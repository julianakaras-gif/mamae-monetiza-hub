// Regra única de acesso, usada pelo app e pelas funções do servidor.
// Sem imports do Deno, para o Vitest exercitar o mesmo código.

export type AccessProfile = {
  subscription_status?: string | null;
  access_until?: string | null;
  access_source?: string | null;
  subscription_plan?: string | null;
};

// Acesso ativo: assinatura ativa e, se houver data de fim, ainda dentro do prazo.
export function hasActiveAccess(profile: AccessProfile | null | undefined, now: number = Date.now()): boolean {
  if (!profile || profile.subscription_status !== "active") return false;
  if (profile.access_until && new Date(profile.access_until).getTime() <= now) return false;
  return true;
}

// "active": usa o app normalmente.
// "ended": já teve acesso (plano, origem ou data de fim registrados) e ele acabou: só vê e copia o que é dela.
// "none": conta que nunca foi liberada.
export function accessState(
  profile: AccessProfile | null | undefined,
  now: number = Date.now(),
): "active" | "ended" | "none" {
  if (hasActiveAccess(profile, now)) return "active";
  if (!profile) return "none";
  const hadAccess = !!(profile.subscription_plan || profile.access_source || profile.access_until);
  return hadAccess ? "ended" : "none";
}

// Telas que continuam abertas, só para leitura, depois que o acesso termina.
export function isReadOnlyPath(pathname: string): boolean {
  return (
    pathname === "/projetos" ||
    pathname.startsWith("/projetos/") ||
    pathname.startsWith("/chat/") ||
    pathname === "/configuracoes"
  );
}
