// Regra de acesso do app: a mesma que as funções do servidor aplicam.
export { accessState, hasActiveAccess, isReadOnlyPath } from "../../supabase/functions/_shared/access";

// Aviso mostrado quando o acesso terminou e o app fica só para leitura.
export function accessEndedMessage(accessUntil: string | null | undefined): string {
  const date = accessUntil ? new Date(accessUntil) : null;
  const when =
    date && !Number.isNaN(date.getTime()) && date.getTime() <= Date.now()
      ? ` em ${date.toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" })}`
      : "";
  return `Seu acesso terminou${when}. Você continua podendo ver e copiar suas conversas e projetos, mas não pode enviar mensagens novas, concluir etapas nem montar o e-book.`;
}
