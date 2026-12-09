// Links de e-mail de autenticação que caem fora de /reset-password
// (por exemplo na raiz do site) devem ser levados para a tela de criar senha.
export function isPasswordLinkLanding(search: string, hash: string): boolean {
  const query = new URLSearchParams(search);
  const fragment = new URLSearchParams(hash.replace(/^#/, ""));
  if (query.get("type") === "recovery" || fragment.get("type") === "recovery") return true;
  if (query.has("code") || query.has("token_hash")) return true;
  if (query.has("error_code") || fragment.has("error_code")) return true;
  return false;
}
