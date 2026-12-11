// Regras de exibição de "Meu plano" em Configurações.

const PLAN_NAMES: Record<string, string> = {
  vitalicia: "Vitalícia",
  "vitalícia": "Vitalícia",
  anual: "Anual",
  mensal: "Mensal",
};

export function planLabel(plan: string | null | undefined): string {
  const raw = (plan ?? "").trim();
  if (!raw) return "Mensal";
  return PLAN_NAMES[raw.toLowerCase()] ?? raw.charAt(0).toUpperCase() + raw.slice(1);
}

// "Acesso até DD/MM/AAAA" no horário de Brasília; sem data de fim, não mostra nada.
export function accessUntilLabel(accessUntil: string | null | undefined): string | null {
  if (!accessUntil) return null;
  const date = new Date(accessUntil);
  if (Number.isNaN(date.getTime())) return null;
  return `Acesso até ${date.toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" })}`;
}

// Só assinantes da Kiwify veem a orientação de cancelamento; alunas migradas não têm o que cancelar.
export function cancelMode(accessSource: string | null | undefined): "kiwify" | "none" {
  return accessSource === "kiwify" ? "kiwify" : "none";
}
