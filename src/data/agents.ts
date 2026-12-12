export interface Agent {
  id: string;
  name: string;
  role: string;
  desc: string;
}

export type {
  TrilhaId,
  TrilhaAlternativa,
  TrilhaStep,
  TrilhaDef,
} from "../../supabase/functions/_shared/trilha-rules";
import type { TrilhaId } from "../../supabase/functions/_shared/trilha-rules";

export const AGENTS: Record<string, Agent> = {
  clara: {
    id: "clara",
    name: "Clara",
    role: "Reveladora de Negócios",
    desc: "Descobre qual negócio está escondido na sua história e define o primeiro produto que você vai vender.",
  },
  aya: {
    id: "aya",
    name: "Aya",
    role: "Pesquisa de Mercado",
    desc: "Te guia numa pesquisa de mercado de verdade e organiza o que você encontrar.",
  },
  talia: {
    id: "talia",
    name: "Talia",
    role: "Preço e Formato",
    desc: "Define o formato que você cria primeiro e por quanto vende.",
  },
  alice: {
    id: "alice",
    name: "Alice",
    role: "Identidade de Marca",
    desc: "Suas cores, fontes, jeito de falar, e gera a sua logo.",
  },
  lira: {
    id: "lira",
    name: "Lira",
    role: "E-book, Planner, Template e Planilha",
    desc: "Cria seu produto escrito, do índice à entrega.",
  },
  noa: {
    id: "noa",
    name: "Noa",
    role: "Curso Online",
    desc: "Monta seu curso e escreve os roteiros de teleprompter.",
  },
  eron: {
    id: "eron",
    name: "Eron",
    role: "Mentoria e Consultoria",
    desc: "Estrutura seu programa e os roteiros de cada sessão.",
  },
  bia: {
    id: "bia",
    name: "Bia",
    role: "Afiliação",
    desc: "Escolhe o produto pra afiliar e monta seu kit de divulgação.",
  },
  manu: {
    id: "manu",
    name: "Manu",
    role: "UGC pra Marcas",
    desc: "Nicho, preço, lista de marcas, roteiros de portfólio e a proposta.",
  },
  kaia: {
    id: "kaia",
    name: "Kaia",
    role: "Posicionamento",
    desc: "O que você defende, o que contesta, e 10 temas prontos.",
  },
  lumi: {
    id: "lumi",
    name: "Lumi",
    role: "Carrosséis",
    desc: "Transforma um tema em carrossel, com o texto e as artes.",
  },
  nara: {
    id: "nara",
    name: "Nara",
    role: "Stories",
    desc: "Escolhe uma das sequências testadas e adapta ao seu caso.",
  },
  kaena: {
    id: "kaena",
    name: "Kaena",
    role: "Roteiros de Vídeo",
    desc: "Roteiro dos seus Reels, TikToks e Shorts.",
  },
  malu: {
    id: "malu",
    name: "Malu",
    role: "Calendário de Publicação",
    desc: "Organiza o que você já criou num calendário que você consegue cumprir.",
  },
  maia: {
    id: "maia",
    name: "Maia",
    role: "Rotina",
    desc: "Corta o trabalho em pedaços que cabem nos seus tempinhos.",
  },
  nina: {
    id: "nina",
    name: "Nina",
    role: "Aquecimento",
    desc: "Aquece quem comentou ou mandou direct até virar conversa de venda.",
  },
  alana: {
    id: "alana",
    name: "Alana",
    role: "Oferta e Venda",
    desc: "Fecha sua oferta e escreve a conversa que vende.",
  },
  petra: {
    id: "petra",
    name: "Petra",
    role: "Página de Vendas",
    desc: "Transforma a oferta que você já vendeu numa página.",
  },
  liora: {
    id: "liora",
    name: "Liora",
    role: "Seus Números",
    desc: "Lê o que você publicou e vendeu, e mostra o que funcionou.",
  },
  lucca: {
    id: "lucca",
    name: "Lucca",
    role: "Plano de Crescimento",
    desc: "Mostra onde está seu gargalo e monta o plano de 4 semanas.",
  },
  luna: {
    id: "luna",
    name: "Luna",
    role: "Automação Simples",
    desc: "Automatiza o que você repete todo dia, pra sobrar tempo.",
  },
  elisa: {
    id: "elisa",
    name: "Elisa",
    role: "Quiz",
    desc: "Monta o quiz que qualifica quem chega e te devolve as palavras do seu público.",
  },
  vera: {
    id: "vera",
    name: "Vera",
    role: "Comunidade",
    desc: "Monta e mantém o grupo com as pessoas que já compraram de você.",
  },
  cora: {
    id: "cora",
    name: "Cora",
    role: "Conclusão",
    desc: "Faz quem comprou terminar, pra virar depoimento e não virar reembolso.",
  },
  luli: {
    id: "luli",
    name: "Luli",
    role: "Imagens",
    desc: "Monta o pedido pronto das imagens que você precisa: thumbnail, criativo, capa e imagem de apoio.",
  },
  bill: {
    id: "bill",
    name: "Bill",
    role: "Canal sem Aparecer",
    desc: "Monta seu canal sem rosto e escreve os roteiros.",
  },
};

// Nome, cor e emoji das trilhas: aparecem para todas as alunas.
// As etapas de cada trilha ficam só no servidor e chegam por useTrilhas.
export const TRILHA_LABELS: Record<TrilhaId, { id: TrilhaId; nome: string; cor: string; emoji: string }> = {
  af: { id: "af", nome: "Afiliação", cor: "hsl(var(--primary))", emoji: "🤝" },
  ugc: { id: "ugc", nome: "UGC", cor: "hsl(var(--primary))", emoji: "🎥" },
  pp: { id: "pp", nome: "Produto Próprio", cor: "hsl(var(--primary))", emoji: "📦" },
  dk: { id: "dk", nome: "Canal Dark", cor: "hsl(var(--primary))", emoji: "🌙" },
};

export const SERENA = {
  id: "serena",
  name: "Serena",
  role: "Desbloqueadora de Potencial",
  color: "hsl(var(--primary))",
};

export function findAgent(agentId: string): Agent | null {
  return AGENTS[agentId] ?? null;
}

export function getAllAgentIds(): string[] {
  return Object.keys(AGENTS);
}

/**
 * Progresso de um projeto na trilha dele: etapa conta quando foi concluída ou pulada,
 * do mesmo jeito que a página Trilha conta. `nodes` são as etapas da trilha (useTrilhas).
 */
export function countTrilhaProgress(
  nodes: string[][],
  rows: { agent_id: string; completed?: boolean | null; skipped?: boolean | null }[],
): { done: number; total: number } {
  const doneSet = new Set(rows.filter((r) => r.completed || r.skipped).map((r) => r.agent_id));
  return { done: nodes.filter((n) => n.some((id) => doneSet.has(id))).length, total: nodes.length };
}
