// Regras de exibição de "Meu plano" em Configurações.

const PLAN_NAMES: Record<string, string> = {
  anual: "Anual",
  mensal: "Mensal",
};

export function planLabel(plan: string | null | undefined): string {
  const raw = (plan ?? "").trim();
  if (!raw) return "Mensal";
  return PLAN_NAMES[raw.toLowerCase()] ?? raw.charAt(0).toUpperCase() + raw.slice(1);
}

// O que "Meu plano" mostra: título e, para alunas vindas da migração, uma linha de explicação.
// "Vitalícia" nunca aparece para a aluna, porque o acesso tem data de fim.
export function planDisplay(
  plan: string | null | undefined,
  accessSource: string | null | undefined,
): { title: string; note: string | null } {
  const raw = (plan ?? "").trim().toLowerCase();
  if (raw === "vitalicia" || raw === "vitalícia") {
    return {
      title: "Acesso Especial Mamãe Monetiza",
      note: "Presente para quem comprou o Método Mamãe Monetiza com acesso vitalício.",
    };
  }
  if (raw === "anual" && accessSource === "migracao") {
    return { title: "Plano anual Mamãe Monetiza", note: "Continuação do seu plano anual do Método." };
  }
  return { title: planLabel(plan), note: null };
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
