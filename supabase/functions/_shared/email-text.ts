// Regras puras dos e-mails de app (sem imports do Deno), usadas pelas funções, pelos modelos e pelos testes.

export function firstName(name: unknown): string {
  return typeof name === "string" ? name.trim().split(/\s+/)[0] || "" : "";
}

// Troca {nome} pelo primeiro nome. Sem nome, "Oi, {nome}!" vira "Oi!".
export function personalize(text: string, name: unknown): string {
  const first = firstName(name);
  if (first) return text.replace(/\{nome\}/g, first);
  return text.replace(/,?[ \t]*\{nome\}/g, "");
}

export type TextBlock = { type: "p"; text: string } | { type: "ul"; items: string[] };

// Texto simples: cada linha é um parágrafo; linhas seguidas começando com "-" viram uma lista.
export function parseBlocks(text: string): TextBlock[] {
  const blocks: TextBlock[] = [];
  for (const raw of text.replace(/\r/g, "").split("\n")) {
    const line = raw.trim();
    if (!line) continue;
    const item = /^-\s+(.*)$/.exec(line);
    const last = blocks[blocks.length - 1];
    if (item) {
      if (last && last.type === "ul") last.items.push(item[1]);
      else blocks.push({ type: "ul", items: [item[1]] });
    } else {
      blocks.push({ type: "p", text: line });
    }
  }
  return blocks;
}

// Data no horário de Brasília, DD/MM/AAAA.
export function formatDateBr(iso: unknown): string | null {
  if (typeof iso !== "string" || !iso) return null;
  const d = new Date(iso);
  if (isNaN(d.getTime())) return null;
  const b = new Date(d.getTime() - 3 * 3600 * 1000);
  const p = (n: number) => String(n).padStart(2, "0");
  return `${p(b.getUTCDate())}/${p(b.getUTCMonth() + 1)}/${b.getUTCFullYear()}`;
}

export type SendRow = { user_id: string; status: string; attempted_at: string };

// Quem ainda falta receber um aviso: nunca quem já recebeu ou está bloqueada;
// tentativas com erro só voltam se forem anteriores ao início desta rodada.
export function pendingRecipients<T extends { id: string }>(audience: T[], sends: SendRow[], runStartedAt: string): T[] {
  const byUser = new Map(sends.map((s) => [s.user_id, s]));
  const limit = new Date(runStartedAt).getTime();
  return audience.filter((p) => {
    const s = byUser.get(p.id);
    if (!s) return true;
    if (s.status === "sent" || s.status === "suppressed") return false;
    return new Date(s.attempted_at).getTime() < limit;
  });
}
