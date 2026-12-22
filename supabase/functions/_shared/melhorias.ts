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

/** Formato fechado com a aluna (pela Aya; em projeto antigo, pela Talia): qual especialista constrói o produto. Só estes três valores valem. */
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
 * Numa etapa com opções (Lira, Noa ou Eron) só abre direto a opção do formato fechado e que não está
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
/** Nome de uma especialista como aparece na tela. É a ÚNICA fonte do nome da próxima etapa: botão e texto usam esta. */
export const nomeDoRobo = (id: string): string => (id ? id.charAt(0).toUpperCase() + id.slice(1).toLowerCase() : "");
export const artigoDoRobo = (id: string): "a" | "o" => (ROBOS_NO_MASCULINO.includes(id) ? "o" : "a");
/** "a Alice", "o Eron"; null quando não há uma próxima especialista definida. */
export function quemEAProxima(p: Proxima): string | null {
  return p.tipo === "robo" ? `${artigoDoRobo(p.agentId)} ${nomeDoRobo(p.agentId)}` : null;
}
export function rotuloConcluir(p: Proxima, _nome?: string | null): string {
  if (p.tipo === "fim") return "Concluir minha trilha";
  const quem = quemEAProxima(p);
  return quem ? `Concluir e seguir para ${quem}` : "Concluir e escolher o próximo passo";
}

/**
 * O texto de quem encerra a etapa nunca cita outra especialista como a próxima: se a mensagem de encerramento
 * disser "seguir pra X" com um nome diferente do que o botão mostra, entra o nome do botão.
 * `robos` são as especialistas da trilha do projeto.
 */
export function corrigirProxima(texto: string, p: Proxima, robos: readonly string[]): string {
  if (p.tipo !== "robo") return texto;
  const outros = robos.filter((id) => id !== p.agentId && /^[a-z]+$/.test(id)).map(nomeDoRobo);
  if (!outros.length) return texto;
  const masc = artigoDoRobo(p.agentId) === "o";
  const re = new RegExp(`(seguir|avan[cç]ar|continuar)(\\s+)(pra|pro|para\\s+[ao]|com\\s+[ao])(\\s+)(${outros.join("|")})(?![A-Za-zÀ-ú])`, "g");
  return texto.replace(re, (_m, verbo: string, e1: string, prep: string, e2: string) => {
    const base = prep.toLowerCase();
    const nova = base === "pra" || base === "pro" ? (masc ? "pro" : "pra") : `${base.split(/\s+/)[0]} ${masc ? "o" : "a"}`;
    return `${verbo}${e1}${nova}${e2}${nomeDoRobo(p.agentId)}`;
  });
}

// ---------- Talia fora da trilha ----------

/**
 * Com o pacote ligado, a Talia não aparece em projeto de Produto Próprio que nunca conversou com ela:
 * quem fecha formato e preço é a Aya. Projeto que já tem conversa (ou etapa) da Talia continua com ela.
 */
export function semTaliaNoProjeto(input: { melhorias: boolean; trilha: unknown; temConversaTalia: boolean; taliaFeita: boolean }): boolean {
  return input.melhorias === true && input.trilha === "pp" && !input.temConversaTalia && !input.taliaFeita;
}

// ---------- Botões ----------

/** Respostas da aluna a partir das quais o "Concluir" discreto aparece no topo, mesmo sem o sinal. */
export const MIN_RESPOSTAS_CONCLUIR = 3;

type Msg = { role: string; content: string; pronta?: boolean; ponteId?: string | null };

/** A entrega terminou: o robô sinalizou, ou (Lira) o prompt-ponte já foi gerado. */
export function entregaPronta(messages: Msg[]): boolean {
  return messages.some((m) => m.role === "assistant" && (m.pronta === true || !!m.ponteId));
}

/**
 * Depois de "Prefiro receber aqui dentro", a entrega só volta a estar pronta quando o material foi escrito
 * (novo sinal da especialista) ou quando um prompt-ponte novo foi gerado. Antes desse pedido, vale a regra de cima.
 */
export function entregaProntaNaConversa(messages: Msg[], mensagemAquiDentro?: string | null): boolean {
  let i = -1;
  if (mensagemAquiDentro) messages.forEach((m, k) => { if (m.role === "user" && m.content.trim() === mensagemAquiDentro) i = k; });
  return i < 0 ? entregaPronta(messages) : entregaPronta(messages.slice(i + 1));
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

// ---------- Exibição ----------

/** Marcador de negrito sem par não aparece: numa linha com número ímpar de "**", o último sai. */
export function semNegritoSolto(text: string): string {
  let emCodigo = false;
  return String(text ?? "").split("\n").map((linha) => {
    if (/^\s*```/.test(linha)) { emCodigo = !emCodigo; return linha; }
    if (emCodigo) return linha;
    const n = (linha.match(/\*\*/g) ?? []).length;
    if (n % 2 === 0) return linha;
    const i = linha.lastIndexOf("**");
    return (linha.slice(0, i) + linha.slice(i + 2)).replace(/[ \t]+$/, "");
  }).join("\n");
}

// ---------- Exibição ----------

/** Marcador de negrito sem par não aparece: numa linha com número ímpar de "**", o último sai. */
export function semNegritoSolto(text: string): string {
  let emCodigo = false;
  return String(text ?? "").split("\n").map((linha) => {
    if (/^\s*```/.test(linha)) { emCodigo = !emCodigo; return linha; }
    if (emCodigo) return linha;
    const n = (linha.match(/\*\*/g) ?? []).length;
    if (n % 2 === 0) return linha;
    const i = linha.lastIndexOf("**");
    return (linha.slice(0, i) + linha.slice(i + 2)).replace(/[ \t]+$/, "");
  }).join("\n");
}

/** Sem o sinal de entrega (quando a etapa ainda não pode ser dada como pronta). */
export const semEtapaPronta = (content: string): string => content.replace(/\n?[ \t]*\[\[\s*ETAPA_PRONTA\s*\]\]/gi, "");
