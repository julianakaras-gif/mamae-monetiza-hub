import { supabase } from "@/integrations/supabase/client";
import { PONTE_MENSAGEM_DIRETA } from "../../supabase/functions/_shared/prompt-ponte";

export type BridgePrompt = {
  id: string;
  session_id: string;
  project_id: string | null;
  agent_id: string;
  delivery_type: string;
  content: string;
  created_at: string;
  copied_at: string | null;
};

export const BRIDGE_PROMPT_COLUMNS = "id, session_id, project_id, agent_id, delivery_type, content, created_at, copied_at";

export const bridgePromptKeys = {
  all: ["bridge-prompts"] as const,
  session: (sessionId: string | null) => ["bridge-prompts", "session", sessionId] as const,
  mine: (userId: string | undefined) => ["bridge-prompts", "mine", userId] as const,
};

// A aluna só altera o texto e a data de cópia dos próprios registros (o banco recusa o resto).
export async function saveBridgePrompt(id: string, patch: { content?: string; copied_at?: string }) {
  const { error } = await supabase.from("bridge_prompts").update(patch).eq("id", id);
  if (error) throw error;
}

type Msg = { role: string; content: string };

// A aluna pediu a entrega aqui dentro (botão "Prefiro receber aqui dentro") depois da mensagem de índice `after`.
export function askedDirect(messages: Msg[], after: number): boolean {
  return messages.slice(after + 1).some((m) => m.role === "user" && m.content.trim() === PONTE_MENSAGEM_DIRETA);
}

// Respostas da especialista depois do primeiro pedido de entrega aqui dentro: é quando há conteúdo escrito.
export function repliesAfterDirect(messages: Msg[]): number {
  const i = messages.findIndex((m) => m.role === "user" && m.content.trim() === PONTE_MENSAGEM_DIRETA);
  return i < 0 ? 0 : messages.slice(i + 1).filter((m) => m.role === "assistant" && m.content.trim()).length;
}
