// Regras puras (sem imports do Deno) da pontuação da Sofia nova: quem decide a trilha é o
// sistema, nunca a IA. Fica só no servidor (os pesos não vão para a tela).

export type TrilhaSofia = "produto_proprio" | "servicos_ia" | "meu_negocio_digital" | "afiliacao" | "ugc" | "canal_dark";

export interface TrilhaSofiaDef {
  id: TrilhaSofia;
  nome: string;
  /** Trilha desligada não entra na pontuação nem pode ser escolhida. */
  ativa: boolean;
  /** Código gravado no projeto (projects.trilha). */
  projeto: string;
  especialista: string;
  artigo: "a" | "o";
  /** Completa "que vai ...". */
  faz: string;
  /** Frase reserva de "O que esse caminho pede de você" (sem prazo). */
  pede: string;
}

export const SOFIA_TRILHAS: Record<TrilhaSofia, TrilhaSofiaDef> = {
  produto_proprio: {
    id: "produto_proprio", nome: "Produto Próprio", ativa: true, projeto: "pp", especialista: "Aya", artigo: "a",
    faz: "te guiar na pesquisa do seu primeiro produto, com fonte e link",
    pede: "Mais trabalho no começo, pra criar o produto antes de vender.",
  },
  servicos_ia: {
    id: "servicos_ia", nome: "Serviços com IA", ativa: false, projeto: "si", especialista: "Aya", artigo: "a",
    faz: "pesquisar com você quem contrata o seu primeiro serviço",
    pede: "Combinar a entrega com a cliente e cumprir o combinado.",
  },
  meu_negocio_digital: {
    id: "meu_negocio_digital", nome: "Meu Negócio no Digital", ativa: false, projeto: "nd", especialista: "Zélia", artigo: "a",
    faz: "levar pro digital o negócio que você já tem",
    pede: "Organizar o que você já faz pra aparecer e vender pelo digital.",
  },
  afiliacao: {
    id: "afiliacao", nome: "Afiliação", ativa: true, projeto: "af", especialista: "Bia", artigo: "a",
    faz: "escolher com você o produto pra indicar e montar a sua divulgação",
    pede: "Constância pra divulgar e disposição pra conversar com quem se interessa.",
  },
  ugc: {
    id: "ugc", nome: "UGC", ativa: true, projeto: "ugc", especialista: "Manu", artigo: "a",
    faz: "definir com você o seu nicho de produtos e a sua tabela de preços",
    pede: "Gravar com capricho e mandar proposta pra marcas, mesmo ouvindo alguns nãos.",
  },
  canal_dark: {
    id: "canal_dark", nome: "Canal Dark", ativa: true, projeto: "dk", especialista: "Bill", artigo: "o",
    faz: "montar o seu canal com você: plataforma, nicho, nome e identidade",
    pede: "Constância: postar com frequência, mesmo quando ainda não tem retorno.",
  },
};

export const ORDEM_TRILHAS: TrilhaSofia[] = ["produto_proprio", "afiliacao", "ugc", "canal_dark", "servicos_ia", "meu_negocio_digital"];

export function isTrilhaSofia(v: unknown): v is TrilhaSofia {
  return typeof v === "string" && Object.prototype.hasOwnProperty.call(SOFIA_TRILHAS, v);
}

export function trilhasAtivas(): TrilhaSofia[] {
  return ORDEM_TRILHAS.filter((t) => SOFIA_TRILHAS[t].ativa);
}

type L3 = "a" | "b" | "c";
export interface RespostasSofia {
  P1?: L3; P2?: L3; P3?: L3; P4?: L3; P5?: L3;
  P6?: L3 | "d";
  P7?: L3;
  /** Letras marcadas na P9. */
  P9?: string[];
  P10?: L3;
  P12?: L3;
  /** P8/P8.1 trouxeram um assunto claro. */
  assuntoClaro?: boolean;
  /** Trilha em que a ideia da P12.1 se encaixa (classificada pela IA; o sistema decide o que fazer com isso). */
  ideia?: TrilhaSofia | null;
  /** Trilhas que a P11 rejeita. */
  rejeita?: TrilhaSofia[];
}

export interface Motivo { pergunta: string; texto: string }

const HABILIDADES_SERVICO: Record<string, string> = { a: "escrever", b: "organizar", c: "criar artes", e: "mexer em aplicativos" };

// Pontos e motivos de cada trilha. Cada motivo aponta a resposta que o gerou.
function avaliar(r: RespostasSofia): Record<TrilhaSofia, { pontos: number; motivos: (Motivo & { peso: number })[] }> {
  const out = Object.fromEntries(ORDEM_TRILHAS.map((t) => [t, { pontos: 0, motivos: [] as (Motivo & { peso: number })[] }])) as Record<
    TrilhaSofia,
    { pontos: number; motivos: (Motivo & { peso: number })[] }
  >;
  const add = (t: TrilhaSofia, peso: number, pergunta?: string, texto?: string) => {
    out[t].pontos += peso;
    if (pergunta && texto) out[t].motivos.push({ pergunta, texto, peso });
  };
  const p9 = new Set((r.P9 ?? []).map((l) => l.toLowerCase()));
  const servico = ["a", "b", "c", "e"].filter((l) => p9.has(l));
  const tempoCurto = r.P1 === "a" && r.P2 === "a";

  // P1 e P2: tempo
  if (r.P1 === "a") { add("afiliacao", 1); add("servicos_ia", 1); add("meu_negocio_digital", 1); }
  if (r.P1 === "c") { add("produto_proprio", 1); add("canal_dark", 1); }
  if (r.P1 === "b" || r.P1 === "c") add("canal_dark", 1, "P1", "Você tem tempo na semana pra manter a constância que um canal pede.");
  if (r.P2 === "a") add("afiliacao", 1);
  if (tempoCurto) {
    add("servicos_ia", 2, "P2", "Seu tempo é curto e picado, e um serviço pequeno cabe nele.");
    add("meu_negocio_digital", 2, "P2", "Seu tempo é curto e picado, e aqui você parte do que já existe.");
    add("afiliacao", 0, "P2", "Seu tempo é curto e picado, e divulgar um produto pronto cabe em pedaços pequenos.");
  }

  // P3: urgência
  if (r.P3 === "a") {
    add("servicos_ia", 2, "P3", "Você precisa de dinheiro entrando logo, e serviço é pago na entrega.");
    add("afiliacao", 1, "P3", "Você precisa de dinheiro entrando logo, e aqui não tem produto pra criar antes.");
    add("ugc", 1); add("meu_negocio_digital", 1);
  }
  if (r.P3 === "b") { add("produto_proprio", 1, "P3", "Você pode construir com calma, e produto próprio pede construção antes da venda."); add("afiliacao", 1); add("ugc", 1); }
  if (r.P3 === "c") {
    add("produto_proprio", 2, "P3", "Você quer construir no longo prazo, e produto próprio pede construção antes da venda.");
    add("canal_dark", 2, "P3", "Você quer construir algo no longo prazo, e canal é construção.");
  }

  // P4: aparecer
  if (r.P4 === "a") { add("produto_proprio", 1, "P4", "Você aparece em vídeo sem travar, e isso ajuda a vender o que é seu."); add("afiliacao", 1); }
  if (r.P4 === "b") add("ugc", 2, "P4", "Você topa gravar mostrando a mão, a voz ou o produto, e é isso que as marcas pedem.");
  if (r.P4 === "c") { add("canal_dark", 3, "P4", "Você não quer aparecer, e esse caminho funciona sem a sua imagem."); add("servicos_ia", 1); }

  // P5: venda por conversa
  if (r.P5 === "a") {
    add("afiliacao", 2, "P5", "Você consegue conversar pra vender, e afiliação vende muito por conversa.");
    add("produto_proprio", 1); add("meu_negocio_digital", 1);
  }
  if (r.P5 === "b") {
    add("servicos_ia", 2, "P5", "Você prefere conversa profissional, com proposta e orçamento, que é como se fecha serviço.");
    add("ugc", 1, "P5", "Você prefere conversa profissional, com proposta e orçamento, que é como se fala com marca.");
  }
  if (r.P5 === "c") add("canal_dark", 2, "P5", "Você prefere não conversar pra vender, e aqui a venda acontece sem você na conversa.");

  // P6: o que anima
  if (r.P6 === "a") add("produto_proprio", 3, "P6", "Você quer criar algo seu, com o seu nome.");
  if (r.P6 === "b") add("servicos_ia", 3, "P6", "Você se anima em ajudar o negócio de outras pessoas e ser paga por isso.");
  if (r.P6 === "c") {
    add("afiliacao", 2, "P6", "Você gosta de indicar e mostrar produtos que usa.");
    add("ugc", 2, "P6", "Você gosta de mostrar produtos que usa.");
  }

  // P7: já tem negócio ou profissão (sinal forte)
  if (r.P7 === "a") {
    add("meu_negocio_digital", 15, "P7", "Você já tem um negócio seu, então o caminho é levar ele pro digital.");
    add("produto_proprio", 2, "P7", "Você já tem um negócio seu, e o que você faz nele pode virar um produto seu no digital.");
  }
  if (r.P7 === "b") {
    add("meu_negocio_digital", 15, "P7", "Você já tem uma profissão e gente que te procura fora da internet.");
    add("produto_proprio", 2, "P7", "Você tem uma profissão, e o que você sabe dela pode virar produto.");
  }

  // P8 / P8.1: assunto claro
  if (r.assuntoClaro) add("produto_proprio", 2, "P8", "As pessoas já te procuram por um assunto, e isso é matéria-prima de produto.");

  // P9: habilidades
  if (servico.length) {
    add("servicos_ia", Math.min(servico.length, 2), "P9", `Você já faz bem coisas que negócios pagam pra alguém fazer: ${servico.map((l) => HABILIDADES_SERVICO[l]).join(", ")}.`);
  }
  if (p9.has("d")) add("produto_proprio", 1, "P9", "Você tem facilidade pra ensinar e explicar.");
  if (p9.has("f")) { add("ugc", 1, "P9", "Você faz bem com as mãos, e isso rende vídeo de produto."); add("meu_negocio_digital", 1); }
  if (p9.has("g")) { add("servicos_ia", 1); add("meu_negocio_digital", 1); }

  // Combinações (os sinais do diagnóstico)
  if (r.P3 === "a" && (r.P6 === "b" || servico.length > 0)) add("servicos_ia", 4);
  if (r.assuntoClaro && r.P6 === "a" && (r.P3 === "b" || r.P3 === "c")) add("produto_proprio", 4);
  if (r.P6 === "c" && r.P5 === "a") add("afiliacao", 4);
  if (r.P4 === "b" && r.P6 === "c") add("ugc", 4);
  if (r.P4 === "c" && r.P3 === "c" && (r.P1 === "b" || r.P1 === "c")) add("canal_dark", 4);

  return out;
}

export interface ResultadoSofia {
  principal: TrilhaSofia;
  segunda: TrilhaSofia | null;
  pontos: Record<TrilhaSofia, number>;
  /** Motivos de cada trilha, do mais forte para o mais fraco, ligados às respostas dela. */
  motivos: Record<TrilhaSofia, Motivo[]>;
}

/**
 * Trilha principal e segunda opção. `ativas` são as trilhas ligadas: as desligadas são ignoradas.
 * Regras: P11 descarta a trilha rejeitada; P3 = a nunca dá Canal Dark como principal;
 * P12 = c com ideia que se encaixa numa trilha ativa dá prioridade a ela.
 */
export function pontuarSofia(r: RespostasSofia, ativas: TrilhaSofia[] = trilhasAtivas()): ResultadoSofia {
  const av = avaliar(r);
  const pontos = Object.fromEntries(ORDEM_TRILHAS.map((t) => [t, av[t].pontos])) as Record<TrilhaSofia, number>;
  const motivos = Object.fromEntries(
    ORDEM_TRILHAS.map((t) => [t, [...av[t].motivos].sort((a, b) => b.peso - a.peso).map(({ pergunta, texto }) => ({ pergunta, texto }))]),
  ) as Record<TrilhaSofia, Motivo[]>;

  const rejeita = new Set(r.rejeita ?? []);
  let candidatas = ORDEM_TRILHAS.filter((t) => ativas.includes(t) && !rejeita.has(t));
  // Se ela rejeitou tudo o que está ligado, a rejeição deixa de valer (sempre existe um caminho).
  if (candidatas.length === 0) candidatas = ORDEM_TRILHAS.filter((t) => ativas.includes(t));
  if (candidatas.length === 0) candidatas = [...ORDEM_TRILHAS];

  // Empate: primeiro o que a P6 aponta, depois Afiliação para quem precisa de dinheiro logo, depois a ordem fixa.
  const preferidas: TrilhaSofia[] = [
    ...(r.P6 === "a" ? ["produto_proprio"] : r.P6 === "b" ? ["servicos_ia"] : r.P6 === "c" ? ["afiliacao", "ugc"] : []),
    ...(r.P3 === "a" ? ["afiliacao"] : []),
  ] as TrilhaSofia[];
  const ordem = (t: TrilhaSofia) => (preferidas.includes(t) ? preferidas.indexOf(t) - 10 : ORDEM_TRILHAS.indexOf(t));
  let rank = [...candidatas].sort((a, b) => pontos[b] - pontos[a] || ordem(a) - ordem(b));

  // P12 = c com ideia que cabe numa trilha: essa trilha vai para a frente.
  if (r.P12 === "c" && r.ideia && rank.includes(r.ideia)) rank = [r.ideia, ...rank.filter((t) => t !== r.ideia)];
  // Precisa de dinheiro logo: Canal Dark nunca é a principal.
  if (r.P3 === "a" && rank[0] === "canal_dark" && rank.length > 1) rank = [rank[1], "canal_dark", ...rank.slice(2)];

  return { principal: rank[0], segunda: rank[1] ?? null, pontos, motivos };
}
