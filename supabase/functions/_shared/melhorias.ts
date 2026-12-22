// Pacote de melhorias em teste (nome nas conversas, abertura com contexto, resumo da conversa inteira,
// Aya com busca, botões de concluir, teclado do celular). Regras puras, sem imports do Deno e sem
// texto de prompt: a tela importa este arquivo. Os textos ficam em melhorias-prompts.ts, só no servidor.

export type MelhoriasModo = "off" | "teste" | "todas";

// Chave do servidor MELHORIAS: "off", "teste" (padrão: administradora ou conta da lista de teste) ou "todas".
// Valor que não é reconhecido desliga, para nunca liberar por engano.
export function melhoriasModo(setting: string | null | undefined): MelhoriasModo {
  const s = (setting ?? "").trim().toLowerCase();
  if (!s) return "teste";
  return s === "teste" || s === "todas" ? s : "off";
}

// contaDeTeste: resultado de contaDeTestePonte (_shared/ponte-teste.ts), conferido no servidor pela conta logada.
export function melhoriasAtivas(setting: string | null | undefined, isAdmin: boolean, contaDeTeste = false): boolean {
  const modo = melhoriasModo(setting);
  return modo === "todas" || (modo === "teste" && (isAdmin === true || contaDeTeste === true));
}

// Sofia nova: além da administradora, a conta de teste entra enquanto o pacote está em teste.
// Não transforma a conta em administradora: só responde quem vê a Sofia nova.
export function veSofiaNovaComoTeste(setting: string | null | undefined, isAdmin: boolean, contaDeTeste = false): boolean {
  return isAdmin === true || (contaDeTeste === true && melhoriasModo(setting) !== "off");
}

// ---------- Sinais internos na resposta do robô (nunca aparecem na tela) ----------

/** O robô terminou a entrega da etapa. */
export const ETAPA_PRONTA = "[[ETAPA_PRONTA]]";
const PRONTA_RE = /\[\[\s*ETAPA_PRONTA\s*\]\]/i;
export const temEtapaPronta = (content: unknown): boolean => typeof content === "string" && PRONTA_RE.test(content);

/** Formato fechado pela Talia: qual especialista constrói o produto. Só estes três valores valem. */
export type Formato = "lira" | "noa" | "eron";
const FORMATO_RE = /\[\[\s*FORMATO\s*:\s*(lira|noa|eron)\s*\]\]/gi;
export function lerFormato(content: unknown): Formato | null {
  if (typeof content !== "string") return null;
  let ultimo: Formato | null = null;
  for (const m of content.matchAll(FORMATO_RE)) ultimo = m[1].toLowerCase() as Formato;
  return ultimo;
}

// ---------- Próxima etapa ----------

export type Proxima =
  | { tipo: "fim" } // último robô da trilha
  | { tipo: "robo"; agentId: string } // abre direto
  | { tipo: "escolha" }; // etapa com opções e nenhuma escolha conhecida: a aluna escolhe na Trilha

/**
 * Para onde o botão "Concluir e seguir" leva. `nodes` são as etapas agrupadas da trilha do projeto.
 * Numa etapa com opções (Lira, Noa ou Eron) só abre direto a opção que a Talia fechou e que não está
 * bloqueada por outra opção já feita ou pulada. Nunca libera nada: quem libera é a conclusão no servidor.
 */
export function proximaEtapa(nodes: string[][], agentId: string, formato: string | null, feitos: ReadonlySet<string> = new Set()): Proxima {
  const i = nodes.findIndex((n) => n.includes(agentId));
  if (i < 0) return { tipo: "escolha" };
  const next = nodes[i + 1];
  if (!next) return { tipo: "fim" };
  if (next.length === 1) return { tipo: "robo", agentId: next[0] };
  const outraFeita = next.some((id) => id !== formato && feitos.has(id));
  if (formato && next.includes(formato) && !outraFeita) return { tipo: "robo", agentId: formato };
  return { tipo: "escolha" };
}

const ROBOS_NO_MASCULINO: readonly string[] = ["eron", "bill", "lucca"];
export function rotuloConcluir(p: Proxima, nomeDaProxima?: string | null): string {
  if (p.tipo === "fim") return "Concluir minha trilha";
  if (p.tipo === "robo" && nomeDaProxima) return `Concluir e seguir para ${ROBOS_NO_MASCULINO.includes(p.agentId) ? "o" : "a"} ${nomeDaProxima}`;
  return "Concluir e escolher o próximo passo";
}

// ---------- Botões ----------

/** Respostas da aluna a partir das quais o "Concluir" discreto aparece no topo, mesmo sem o sinal. */
export const MIN_RESPOSTAS_CONCLUIR = 3;

type Msg = { role: string; content: string; pronta?: boolean; ponteId?: string | null };

/** A entrega terminou: o robô sinalizou, ou (Lira) o prompt-ponte já foi gerado. */
export function entregaPronta(messages: Msg[]): boolean {
  return messages.some((m) => m.role === "assistant" && (m.pronta === true || !!m.ponteId));
}

export function mostraConcluirDiscreto(messages: Msg[]): boolean {
  return entregaPronta(messages) || messages.filter((m) => m.role === "user").length >= MIN_RESPOSTAS_CONCLUIR;
}

/**
 * "Baixar meu e-book em PDF" com o pacote ligado: só depois de "Prefiro receber aqui dentro", com o
 * material escrito, e só para e-book. Sem prompt-ponte na conversa (entrega direta), vale o sinal de entrega.
 */
export function mostraEbook(input: { temPonte: boolean; tipo: string | null | undefined; pediuAqui: boolean; respostasDepois: number; respostas: number; pronta: boolean; minimo: number }): boolean {
  if (input.temPonte) return input.tipo === "ebook" && input.pediuAqui && input.respostasDepois >= input.minimo;
  return input.pronta && input.respostas >= input.minimo;
}

// ---------- Teclado ----------

/** No celular (toque) Enter pula linha e só o botão envia; no computador Enter envia e Shift+Enter pula linha. */
export function enterEnvia(e: { key: string; shiftKey: boolean; isComposing?: boolean }, toque: boolean): boolean {
  if (e.key !== "Enter" || e.shiftKey || e.isComposing) return false;
  return !toque;
}
