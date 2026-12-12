// Regras puras (sem imports do Deno) para montar a conversa enviada à Anthropic.
// A API exige: começar por "user", alternar user/assistant e terminar em "user" (sem prefill).

export type Turn = { role: "user" | "assistant"; content: string };

export const CONVERSATION_START = "(início da conversa)";

export function buildAnthropicMessages(
  context: string,
  history: Turn[],
  userMessage: string,
  note?: string | null,
): Turn[] {
  const turns: Turn[] = [];
  // O contexto variável (projeto, etapas anteriores) vai aqui, depois do ponto de cache do system.
  if (context.trim()) turns.push({ role: "user", content: context.trim() });
  for (const h of history) {
    if (h.content.trim()) turns.push({ role: h.role, content: h.content });
  }
  turns.push({ role: "user", content: note ? `${userMessage}\n\n${note}` : userMessage });

  const merged: Turn[] = [];
  for (const t of turns) {
    const last = merged[merged.length - 1];
    if (last && last.role === t.role) last.content += `\n\n${t.content}`;
    else merged.push({ ...t });
  }
  if (merged[0].role === "assistant") merged.unshift({ role: "user", content: CONVERSATION_START });
  return merged;
}

// Qual provedor atende esta chamada. AI_PROVIDER: "anthropic" (padrão), "lovable" ou "teste"
// ("teste" = Anthropic só para contas de administradora; as demais seguem no Gemini).
export function pickProvider(setting: string | undefined, hasAnthropicKey: boolean, isAdmin: boolean): "anthropic" | "lovable" {
  const s = (setting || "anthropic").trim().toLowerCase();
  if (!hasAnthropicKey) return "lovable";
  if (s === "anthropic") return "anthropic";
  if (s === "teste" && isAdmin) return "anthropic";
  return "lovable";
}

export function describeAiError(e: unknown): string {
  const anyE = e as { status?: number; message?: string } | null;
  const status = anyE?.status ? `${anyE.status} ` : "";
  return (status + (anyE?.message || String(e))).slice(0, 300);
}

// "Dados do negócio" de Configurações, para entrar no contexto variável (nunca no system, que é cacheado).
// Sem nenhum campo preenchido, não manda nada.
export function businessContext(
  p: { company_name?: string | null; niche?: string | null; target_audience?: string | null } | null | undefined,
): string {
  const clean = (v: string | null | undefined, max: number) => String(v ?? "").trim().slice(0, max);
  const lines = [
    ["Nome da marca", clean(p?.company_name, 200)],
    ["Nicho principal", clean(p?.niche, 300)],
    ["Público-alvo", clean(p?.target_audience, 1000)],
  ].filter(([, v]) => v);
  if (lines.length === 0) return "";
  return `\n\n---\nDADOS DO NEGÓCIO (informados pela aluna em Configurações):\n${lines.map(([k, v]) => `${k}: ${v}`).join("\n")}\n---\n`;
}

export type AnthropicCallConfig = { model: string; maxTokens: number; effort: "low" | "medium"; writer: boolean };

// Só as respostas de Lira/Noa usam o teste. Resumos e montagem do PDF não usam esta escolha.
export function writerCallPlan(input: {
  agentId: string; isAdmin: boolean; baseModel: string;
  writerModel?: string; writerAgents?: string; writerMode?: string;
}): AnthropicCallConfig[] {
  const base: AnthropicCallConfig = { model: input.baseModel, maxTokens: 4096, effort: "low", writer: false };
  const mode = (input.writerMode ?? "off").trim().toLowerCase();
  const agents = (input.writerAgents ?? "").split(",").map((id) => id.trim().toLowerCase()).filter(Boolean);
  const enabled = (mode === "todas" || (mode === "teste" && input.isAdmin)) && agents.includes(input.agentId);
  if (!enabled || !input.writerModel?.trim() || input.writerModel.trim() === input.baseModel) return [base];
  return [{ model: input.writerModel.trim(), maxTokens: 8000, effort: "medium", writer: true }, base];
}

// A reserva só é tentada antes do primeiro texto. Depois dele, o chamador continua o MESMO gerador.
export async function startTextAttempt<T>(
  attempts: T[],
  create: (attempt: T) => AsyncGenerator<string>,
  onFailure: (attempt: T, error: unknown) => void,
): Promise<{ attempt: T; generator: AsyncGenerator<string>; first: IteratorResult<string> } | null> {
  for (const attempt of attempts) {
    const generator = create(attempt);
    try {
      const first = await generator.next();
      if (first.done) throw new Error("resposta vazia");
      return { attempt, generator, first };
    } catch (error) {
      await generator.return(undefined).catch(() => undefined);
      onFailure(attempt, error);
    }
  }
  return null;
}
