// Uma resposta de texto da IA, sem transmissão: Anthropic primeiro, reserva no Lovable AI Gateway.
// Só o servidor importa (usa o SDK). Serve à abertura com contexto e ao resumo de etapa não concluída.
import Anthropic from "npm:@anthropic-ai/sdk";
import { streamChatCompletion } from "npm:@lovable.dev/ai-gateway@0.3.7";
import type {} from "./ai-gateway/models.d.ts";
import { describeAiError, type Turn } from "./ai-messages.ts";

export type IaConfig = {
  useAnthropic: boolean;
  anthropicKey?: string | null;
  model: string;
  gatewayModel: string;
  log?: (provider: string, model: string, usage: unknown, extra: Record<string, unknown>) => void;
};

export async function textoIA(cfg: IaConfig, input: { system?: string; messages: Turn[]; maxTokens?: number; motivo: string }): Promise<string> {
  let fallback: string | null = null;
  if (cfg.useAnthropic && cfg.anthropicKey) {
    try {
      const client = new Anthropic({ apiKey: cfg.anthropicKey, maxRetries: 1 });
      const res: any = await client.messages.create({
        model: cfg.model,
        max_tokens: input.maxTokens ?? 2048,
        ...(input.system ? { system: [{ type: "text", text: input.system, cache_control: { type: "ephemeral" } }] } : {}),
        messages: input.messages,
        output_config: { effort: "low" },
      } as any);
      if (res.stop_reason === "refusal") throw new Error("refusal");
      const text = (res.content || []).filter((b: any) => b.type === "text").map((b: any) => b.text).join("");
      if (!text.trim()) throw new Error("resposta vazia");
      cfg.log?.("anthropic", res.model || cfg.model, res.usage, { motivo: input.motivo, stop_reason: res.stop_reason });
      return text;
    } catch (e) {
      fallback = describeAiError(e);
      console.error(`${input.motivo}: Anthropic falhou, usando a reserva:`, fallback);
    }
  }
  // Reserva: Lovable AI Gateway, pelo SDK, com o mesmo modelo de reserva das conversas.
  let text = "";
  let usage: unknown = null;
  const stream = await streamChatCompletion({
    model: "google/gemini-3-flash-preview",
    messages: [...(input.system ? [{ role: "system" as const, content: input.system }] : []), ...input.messages],
  });
  for await (const event of stream) {
    if ("usage" in event && event.usage) usage = event.usage;
    if ("choices" in event) for (const choice of event.choices) {
      const content = choice.delta?.content;
      if (typeof content === "string" && content) text += content;
    }
  }
  if (!text.trim()) throw new Error("resposta vazia");
  cfg.log?.("lovable", cfg.gatewayModel, usage, { motivo: input.motivo, ...(fallback ? { fallback_reason: fallback } : {}) });
  return text;
}
