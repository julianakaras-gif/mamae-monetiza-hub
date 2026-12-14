// Regras puras (sem imports do Deno) do resultado da Sofia: pontuação das respostas, trilha
// calculada e o texto da revelação. Ficam fora de sofia.ts para os pesos não irem para a tela.
import { readSofiaLetter, sofiaAnswersComplete, sofiaOpenQuestion, parseSofiaAnswers, type SofiaAnswer } from "./sofia.ts";

// ===== Lógica da Sofia (cálculo de trilha) =====
export const PERGUNTAS_SOFIA = [
  {
    id: 1,
    opcoes: {
      a: {
        pontos: { pp: 3 },
        motivo: "Você já tem um assunto que as pessoas te procuram — isso é matéria-prima de produto.",
      },
      b: {
        pontos: { pp: 1, af: 1 },
        motivo: "Você tem alguma bagagem, mas ainda sem forma. Aqui é melhor começar vendendo antes de criar.",
      },
      c: {
        pontos: { af: 2, ugc: 2, dk: 2 },
        motivo: "Você não precisa ter o que ensinar pra começar a faturar. Essa trilha não depende disso.",
      },
    },
  },
  {
    id: 2,
    opcoes: {
      a: {
        pontos: { pp: 3, ugc: 1, af: 1 },
        motivo: "Você aparece sem travar, e rosto na tela encurta muito o caminho até a venda.",
      },
      b: {
        pontos: { ugc: 3, af: 1, dk: 1 },
        motivo: "Você grava sem mostrar o rosto — e existe um mercado inteiro que paga exatamente por isso.",
      },
      c: {
        pontos: { dk: 4, af: 1 },
        motivo: "Você não quer aparecer, então a trilha foi montada pra funcionar sem a sua imagem.",
      },
    },
  },
  {
    id: 3,
    opcoes: {
      a: {
        pontos: { af: 2, dk: 1 },
        motivo: "Seu tempo é curto e picado, então a trilha precisa render em sessões de poucos minutos.",
      },
      b: {
        pontos: { af: 2, ugc: 1, dk: 2, pp: 1 },
        motivo: "Com até uma hora por dia dá pra manter constância sem virar segunda jornada.",
      },
      c: {
        pontos: { pp: 2, dk: 2, ugc: 1 },
        motivo: "Você consegue um bloco de tempo inteiro, e isso permite construir algo mais denso.",
      },
    },
  },
  {
    id: 4,
    opcoes: {
      a: {
        pontos: { pp: 3 },
        motivo: "Você quer algo seu, com o seu nome — e não adianta te empurrar produto dos outros.",
      },
      b: {
        pontos: { af: 3, ugc: 1 },
        motivo: "Você prefere trabalhar com o que já está pronto, sem gastar meses criando.",
      },
      c: { pontos: { ugc: 3 }, motivo: "Você funciona melhor com prazo, entrega e cliente do outro lado." },
    },
  },
  {
    id: 5,
    opcoes: {
      a: {
        pontos: { dk: 3, pp: 2 },
        motivo: "Você aguenta construir sem retorno imediato, e é isso que essa trilha exige.",
      },
      b: {
        pontos: { af: 1, ugc: 1, dk: 1 },
        motivo: "Sua constância oscila, então a trilha foi ordenada pra você ver avanço mesmo nos dias ruins.",
      },
      c: {
        pontos: { af: 2, ugc: 2 },
        motivo: "Você precisa ver retorno logo no começo, e essa trilha coloca dinheiro perto do início.",
      },
    },
  },
  {
    id: 6,
    opcoes: {
      a: {
        pontos: { af: 3, pp: 2 },
        motivo: "Você consegue conversar pra vender, e conversa é o atalho mais barato que existe.",
      },
      b: {
        pontos: { ugc: 3 },
        motivo: "Você prefere o tom profissional: proposta, prazo e orçamento no lugar de papo de venda.",
      },
      c: {
        pontos: { dk: 3 },
        motivo: "Você não quer negociar com ninguém, então a venda precisa acontecer sem você na conversa.",
      },
    },
  },
] as const;

export function calcularTrilhaSofia(respostas: Record<number, "a" | "b" | "c">) {
  const total: Record<string, number> = { pp: 0, af: 0, ugc: 0, dk: 0 };
  for (const p of PERGUNTAS_SOFIA) {
    const escolha = respostas[p.id];
    if (!escolha) continue;
    const opcao = (p.opcoes as any)[escolha];
    for (const [k, v] of Object.entries(opcao.pontos as Record<string, number>)) {
      total[k] += v ?? 0;
    }
  }
  const max = Math.max(...Object.values(total));
  const vencedores = Object.keys(total).filter((k) => total[k] === max);
  let trilha = vencedores[0];
  if (vencedores.length > 1) {
    const desempate: Record<string, string> = { a: "pp", b: "af", c: "ugc" };
    const p4 = respostas[4];
    const escolhida = p4 ? desempate[p4] : undefined;
    trilha = escolhida && vencedores.includes(escolhida) ? escolhida : "af";
  }
  const motivos = PERGUNTAS_SOFIA.map((p) => {
    const escolha = respostas[p.id];
    if (!escolha) return null;
    const opcao = (p.opcoes as any)[escolha];
    const peso = (opcao.pontos as Record<string, number>)[trilha] ?? 0;
    return peso > 0 ? { peso, motivo: opcao.motivo as string } : null;
  })
    .filter(Boolean)
    .sort((a: any, b: any) => b.peso - a.peso)
    .slice(0, 3)
    .map((i: any) => i.motivo as string);
  return { trilha, motivos };
}

export type SofiaTrilha = "pp" | "af" | "ugc" | "dk";

const TRILHA_TEXTO: Record<SofiaTrilha, { nome: string; robo: string; resumo: string }> = {
  af: { nome: "Afiliação", robo: "a **Bia**", resumo: "Nela você busca a primeira comissão vendendo o produto de outra pessoa, sem criar nada." },
  ugc: { nome: "UGC", robo: "a **Manu**", resumo: "Nela você busca o primeiro trabalho pago gravando vídeo caseiro de produto pra marcas, sem precisar de seguidores." },
  pp: { nome: "Produto Próprio", robo: "a **Clara**", resumo: "Nela você busca a primeira venda de um produto criado por você." },
  dk: { nome: "Canal Dark", robo: "o **Bill**", resumo: "Nela você busca a primeira monetização de um canal sem aparecer, com vídeo gerado por IA." },
};
const ORDEM: SofiaTrilha[] = ["af", "ugc", "pp", "dk"];

// A revelação da trilha é escrita pelo sistema, não pelo modelo: com as seis respostas
// registradas ela sai sempre, na mesma mensagem. [[RESULTADO:xx]] marca que já foi mostrada.
export function sofiaReveal(answers: Record<number, SofiaAnswer>): string {
  const { trilha, motivos } = calcularTrilhaSofia(answers) as { trilha: SofiaTrilha; motivos: string[] };
  const t = TRILHA_TEXTO[trilha];
  const outras = ORDEM.filter((k) => k !== trilha).map((k) => TRILHA_TEXTO[k].nome);
  const lista = motivos.map((m) => `- ${m.replace(/\s*—\s*/g, ", ")}`).join("\n");
  return [
    `Pronto, eram essas as seis perguntas. Pelas suas respostas, a trilha que mais combina com o seu momento agora é **${t.nome}**.`,
    t.resumo,
    lista ? `Por quê:\n${lista}` : "",
    `As outras trilhas do desperta são ${outras[0]}, ${outras[1]} e ${outras[2]}.`,
    "Essa trilha faz sentido pra você, ou quer entender melhor alguma das outras antes de decidir?",
    `[[RESULTADO:${trilha}]]`,
  ].filter(Boolean).join("\n\n");
}

type Msg = { role?: string; content?: unknown };

// A revelação já foi mostrada nesta conversa? Vale o marcador [[RESULTADO:xx]]; nas conversas
// de antes dele, vale o robô ter citado uma trilha pelo nome depois da sexta resposta.
export function sofiaRevealed(history: Msg[]): boolean {
  let seen = "";
  let complete = false;
  for (const m of history) {
    const text = String(m?.content ?? "");
    if (/\[\[\s*RESULTADO\s*:/i.test(text)) return true;
    seen += "\n" + text;
    if (!complete) complete = sofiaAnswersComplete(parseSofiaAnswers(seen));
    if (complete && m?.role === "assistant" && /Afiliação|UGC|Produto Próprio|Canal Dark/i.test(text)) return true;
  }
  return false;
}

// Resposta que o sistema dá sozinho, sem o modelo:
// - a sexta resposta chegou como letra: registra e revela na mesma mensagem;
// - as seis já estão registradas e a revelação ainda não saiu (conversa que travou): revela.
// Devolve null quando a vez é do modelo (perguntas 1 a 5, sexta resposta em texto, depois da revelação).
export function sofiaDirectReply(answers: Record<number, SofiaAnswer>, message: string, revealed: boolean): string | null {
  if (sofiaAnswersComplete(answers)) return revealed ? null : sofiaReveal(answers);
  if (sofiaOpenQuestion(answers) !== 6) return null;
  const letter = readSofiaLetter(message);
  if (!letter) return null;
  return `[[Q6:${letter}]]\n\n${sofiaReveal({ ...answers, 6: letter })}`;
}

// "Sim" claro e curto para a pergunta "essa trilha faz sentido pra você?". Qualquer coisa além
// disso (dúvida, outra trilha, "sim, mas...") devolve false e fica com o modelo.
export function readSofiaYes(message: string): boolean {
  const t = String(message || "").trim().toLowerCase().replace(/[\s.!,]+$/g, "");
  return /^(sim|s|ss|isso|isso mesmo|faz sentido|faz sim|faz sentido sim|sim,? faz sentido|pode ser|confirmo|confirmado|quero|quero essa|quero essa trilha|quero sim|sim,? quero|vamos|vamos nessa|bora|ok|okay|fechado|claro|com certeza|perfeito|combinado)$/.test(t);
}

// A aluna respondeu "sim" logo depois da revelação do sistema: o próprio sistema confirma a
// trilha revelada e indica o primeiro robô. A trilha só entra no projeto pelo marcador
// [[TRILHA_CONFIRMADA:xx]], então a confirmação também não pode depender do modelo.
export function sofiaConfirmReply(history: Msg[], message: string): string | null {
  const last = [...history].reverse().find((m) => m?.role === "assistant");
  const m = String(last?.content ?? "").match(/\[\[\s*RESULTADO\s*:\s*(af|ugc|pp|dk)\s*\]\]/i);
  if (!m || !readSofiaYes(message)) return null;
  const t = TRILHA_TEXTO[m[1].toLowerCase() as SofiaTrilha];
  return `Fechado: sua trilha é **${t.nome}**.\n\nAgora você segue com ${t.robo}, que é o primeiro passo dessa trilha.\n\n[[TRILHA_CONFIRMADA:${m[1].toLowerCase()}]]`;
}
