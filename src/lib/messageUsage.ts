// Contador de mensagens do mês mostrado à aluna. A contagem e o início do mês
// espelham a regra que a função chat usa para bloquear (horário de Brasília).

export const MONTHLY_MESSAGE_LIMIT = 1500;
export const WARNING_REMAINING = 150;

// Dia 1º do mês corrente, à meia-noite de Brasília (UTC-3), em ISO.
export function monthStartBrasilia(now: Date = new Date()): string {
  const br = new Date(now.getTime() - 3 * 60 * 60 * 1000);
  return new Date(Date.UTC(br.getUTCFullYear(), br.getUTCMonth(), 1, 3, 0, 0)).toISOString();
}

const fmt = (n: number) => n.toLocaleString("pt-BR");

export function usageLabel(used: number): string {
  return `Mensagens este mês: ${fmt(used)} de ${fmt(MONTHLY_MESSAGE_LIMIT)}`;
}

export function usagePercent(used: number): number {
  return Math.max(0, Math.min(100, (used / MONTHLY_MESSAGE_LIMIT) * 100));
}

// Aviso do chat: só quando faltam 150 mensagens ou menos.
export function usageWarning(used: number | null | undefined): string | null {
  if (used == null) return null;
  if (MONTHLY_MESSAGE_LIMIT - used > WARNING_REMAINING) return null;
  return `Você já usou ${fmt(Math.min(used, MONTHLY_MESSAGE_LIMIT))} de ${fmt(MONTHLY_MESSAGE_LIMIT)} mensagens deste mês. O limite renova no dia 1º.`;
}
