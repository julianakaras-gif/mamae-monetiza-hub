import { supabase } from "@/integrations/supabase/client";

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

const DIRECT_KEY = (id: string) => `desperta:ponte-direta:${id}`;

// Escolha "Prefiro receber aqui dentro", lembrada neste aparelho.
export function readPrefersDirect(id: string): boolean {
  try {
    return localStorage.getItem(DIRECT_KEY(id)) === "1";
  } catch {
    return false;
  }
}

export function writePrefersDirect(id: string, value: boolean) {
  try {
    if (value) localStorage.setItem(DIRECT_KEY(id), "1");
    else localStorage.removeItem(DIRECT_KEY(id));
  } catch {
    /* sem armazenamento: vale só nesta visita */
  }
}
