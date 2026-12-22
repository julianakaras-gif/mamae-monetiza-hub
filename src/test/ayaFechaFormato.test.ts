import { afterEach, describe, expect, it, vi } from "vitest";
import {
  corrigirProxima, entregaProntaNaConversa, nomeDoRobo, proximaEtapa, quemEAProxima, rotuloConcluir, semEtapaPronta, semNegritoSolto,
  semTaliaNoProjeto, ETAPA_PRONTA,
} from "../../supabase/functions/_shared/melhorias";
import {
  aberturaFixa, ABERTURAS_FIXAS, aplicarTrocas, AYA_FECHA_PROMPT, AYA_PESQUISA_PROMPT, contextoProxima, pedidoDeAbertura, pedidoDeResumo,
  promptDaConta, TROCAS_SEM_TALIA,
} from "../../supabase/functions/_shared/melhorias-prompts";
import {
  ayaPodeConcluir, fontesDaConversa, formatarReais, formatoFechado, linhaDeFechamento, notaDaAya, precoFechado, precosDaConversa, valorDaAluna, valoresEmReais,
} from "../../supabase/functions/_shared/aya-fechamento";
import { chaveDoLink, conferirLinks, linksDaConversa } from "../../supabase/functions/_shared/aya-busca";
import { AYA_FECHA_OQUE, FORMATO_AVISO, FORMATO_FECHADO_AVISO, TRILHAS, TRILHAS_SOFIA_NOVA, trilhaDoProjeto } from "../../supabase/functions/_shared/trilha-defs";
import { canUseAgent, isTrailAgent, trilhaNodes } from "../../supabase/functions/_shared/trilhas";
import { fetchProjectProgress } from "../../supabase/functions/_shared/progress-db";
import { REGRAS_GERAIS, SYSTEM_PROMPTS } from "../../supabase/functions/chat/prompts";
import { AGENT_WELCOMES } from "../../supabase/functions/_shared/agent-welcomes";
import { lerBriefing, montarPromptPonte, PONTE_INSTRUCOES, PONTE_MENSAGEM_DIRETA } from "../../supabase/functions/_shared/prompt-ponte";
import { AGENTS, countTrilhaProgress } from "@/data/agents";
import { formatAssistantOptions } from "@/lib/formatAssistantOptions";

const done = (id: string) => ({ agent_id: id, completed: true, skipped: false });
const SEM_TALIA = { nova: true, semTalia: true };
const robos = (v: Parameters<typeof trilhaNodes>[1]) => trilhaNodes("pp", v).flat();

describe("a Talia sai e a Aya fecha formato e preço (só nas contas de teste)", () => {
  it("trilha nova: Aya, Alice, depois Lira, Noa ou Eron, e o resto igual", () => {
    const nodes = trilhaNodes("pp", SEM_TALIA);
    expect(nodes.slice(0, 4)).toEqual([["aya"], ["alice"], ["lira", "noa", "eron"], ["kaia"]]);
    expect(robos(SEM_TALIA)).not.toContain("talia");
    expect(robos(SEM_TALIA).filter((id) => id !== "aya")).toEqual(robos(true).filter((id) => !["aya", "talia"].includes(id)));
    const def = trilhaDoProjeto("pp", SEM_TALIA);
    expect(def.passos.map((p) => p.ordem)).toEqual(def.passos.map((_, i) => i + 1));
    expect(JSON.stringify(def)).not.toContain("Talia");
    expect(def.passos[0].oque).toBe(AYA_FECHA_OQUE);
    expect(def.passos.find((p) => p.alternativas)!.textoAntes).toBe(FORMATO_AVISO);
  });
  it("trilha antiga: projeto que já conversou com a Talia (ou fez a etapa dela) continua com ela", () => {
    expect(semTaliaNoProjeto({ melhorias: true, trilha: "pp", temConversaTalia: false, taliaFeita: false })).toBe(true);
    expect(semTaliaNoProjeto({ melhorias: true, trilha: "pp", temConversaTalia: true, taliaFeita: false })).toBe(false);
    expect(semTaliaNoProjeto({ melhorias: true, trilha: "pp", temConversaTalia: false, taliaFeita: true })).toBe(false);
    expect(semTaliaNoProjeto({ melhorias: true, trilha: "af", temConversaTalia: false, taliaFeita: false })).toBe(false);
    expect(trilhaNodes("pp", { nova: true, semTalia: false })).toEqual(trilhaNodes("pp", true));
    expect(trilhaNodes("pp", { nova: false, semTalia: false }).flat()).toContain("talia");
    // a Talia e as conversas dela não são apagadas: ela segue existindo e respondendo
    expect(SYSTEM_PROMPTS.talia).toBeTruthy();
    expect(AGENT_WELCOMES.talia).toBeTruthy();
    expect(isTrailAgent("talia")).toBe(true);
  });
  it("as outras trilhas não mudam", () => {
    for (const id of ["af", "ugc", "dk"] as const) expect(trilhaDoProjeto(id, SEM_TALIA)).toBe(TRILHAS_SOFIA_NOVA[id]);
  });
  it("progresso: o total de etapas não conta a Talia onde ela não aparece", () => {
    const feitas = [done("aya"), done("alice")];
    expect(countTrilhaProgress(trilhaNodes("pp", SEM_TALIA), feitas)).toEqual({ done: 2, total: 17 });
    expect(countTrilhaProgress(trilhaNodes("pp", true), feitas)).toEqual({ done: 2, total: 18 });
    expect(countTrilhaProgress(trilhaNodes("pp", false), feitas)).toEqual({ done: 2, total: 19 });
    // sem a Talia, concluir a Aya libera a Alice
    expect(canUseAgent({ agentId: "alice", trilhaId: "pp", rows: [done("aya")], nova: true, variante: SEM_TALIA })).toBe(true);
    expect(canUseAgent({ agentId: "alice", trilhaId: "pp", rows: [done("aya")], nova: true })).toBe(false);
    expect(canUseAgent({ agentId: "talia", trilhaId: "pp", rows: [done("aya")], nova: true, variante: SEM_TALIA })).toBe(false);
  });
  it("ninguém cita a Talia para a aluna de teste em projeto sem ela", () => {
    for (const [id, trocas] of Object.entries(TROCAS_SEM_TALIA)) {
      for (const [hoje] of trocas) expect(SYSTEM_PROMPTS[id].split(hoje).length - 1, `${id}: ${hoje.slice(0, 40)}`).toBe(1);
    }
    for (const id of Object.keys(SYSTEM_PROMPTS).filter((x) => x !== "talia")) {
      const p = promptDaConta(id, SYSTEM_PROMPTS[id], REGRAS_GERAIS, { on: true, trilha: isTrailAgent(id), semTalia: true });
      expect(p.includes("Talia"), id).toBe(false);
    }
    expect(aplicarTrocas("lira", SYSTEM_PROMPTS.lira, true)).toContain("porque já confirmou o formato com a Aya");
    // em projeto que ainda tem a Talia, os outros robôs continuam falando dela
    expect(promptDaConta("lira", SYSTEM_PROMPTS.lira, REGRAS_GERAIS, { on: true, trilha: true, semTalia: false })).toContain("porque a Talia já definiu");
    for (const id of Object.keys(AGENT_WELCOMES).filter((x) => x !== "talia")) expect(aberturaFixa(id, AGENT_WELCOMES), id).not.toContain("Talia");
  });
  it("trilhas novas: o preço fica com a Aya em Serviços com IA e com a Zélia em Meu Negócio no Digital, e as duas seguem desligadas", async () => {
    const { SOFIA_TRILHAS } = await import("../../supabase/functions/_shared/sofia-score");
    expect([SOFIA_TRILHAS.servicos_ia.especialista, SOFIA_TRILHAS.servicos_ia.ativa]).toEqual(["Aya", false]);
    expect([SOFIA_TRILHAS.meu_negocio_digital.especialista, SOFIA_TRILHAS.meu_negocio_digital.ativa]).toEqual(["Zélia", false]);
  });
});

describe("o que a Aya faz agora", () => {
  const p = AYA_FECHA_PROMPT;
  it("ordem: abertura, pesquisa, relatório, formato, preço, e só então o encerramento", () => {
    const ordem = ["## A ORDEM DA CONVERSA", "## O RELATÓRIO FINAL", "## O FORMATO (depois do relatório)", "## O PREÇO (depois do formato confirmado)", "## O ENCERRAMENTO (só com formato E preço confirmados por ela)"];
    const pos = ordem.map((t) => p.indexOf(t));
    expect(pos.every((x) => x >= 0)).toBe(true);
    expect([...pos].sort((a, b) => a - b)).toEqual(pos);
    expect(p).toContain("O relatório NÃO encerra a etapa");
    expect(p).toContain("O sinal de entrega NUNCA sai antes de formato e preço confirmados por ela");
    expect(pedidoDeAbertura("aya", "x")).toContain("pergunte se pode começar");
  });
  it("formato: confirma o que a Sofia indicou e só mostra as opções se ela quiser mudar", () => {
    expect(p).toContain("Se ela confirmar, siga para o preço. Não mostre as outras opções.");
    expect(p).toContain("Só se ela quiser mudar");
    for (const o of ["a) E-book, planner, template ou planilha (quem constrói com você é a Lira)", "b) Curso (quem constrói com você é a Noa)", "c) Mentoria ou consultoria (quem constrói com você é o Eron)"]) expect(p).toContain(`\n${o}\n`);
  });
  it("preço: um valor com motivo, a pergunta fixa, e a decisão é dela", () => {
    expect(p).toContain("Sugira UM valor em reais, não uma faixa, com o motivo em 2 ou 3 frases");
    expect(p).toContain('"Quer ficar com esse valor ou prefere outro?"');
    expect(p).toContain("NO MÁXIMO uma observação honesta");
    expect(p).toContain("nunca registre um número diferente do que ela escolheu");
    expect(p).toContain("Não invente meta de faturamento. Só faça conta de quantidade de vendas se ELA disser quanto quer juntar.");
    expect(p).toContain('Não diga que um preço "converte", "trava"');
    expect(p).toContain("sugira um valor inicial como hipótese");
  });
  it("relatório: link ao lado de tudo, menor e maior de TODOS os preços, sugestões marcadas, sem tarefa e sem usar tentativa antiga", () => {
    for (const prompt of [AYA_FECHA_PROMPT, AYA_PESQUISA_PROMPT]) {
      expect(prompt).toContain("O link fica AO LADO de cada concorrente, inclusive dos que você encontrou em respostas anteriores");
      expect(prompt).toContain("O menor e o maior saem de TODOS os preços que apareceram na pesquisa");
      expect(prompt).toContain('"Sugestões minhas (não são resultado da pesquisa)"');
      expect(prompt).toContain("ofereça 3 lugares ou buscas");
      expect(prompt).toContain("Não use como sinal de atenção uma tentativa antiga dela");
      expect(prompt).toContain("Conversar com possíveis clientes pode aparecer só como ideia opcional, em UMA frase");
      expect(prompt).not.toContain("vale fazer o teste que eu sugeri");
      expect(prompt).not.toContain("cinco conversas");
      expect(prompt.includes("\u2014")).toBe(false);
    }
  });
  it("a etapa só fica pronta com formato e preço fechados na conversa", () => {
    const relatorio = { role: "assistant", content: `Relatório final...\n\n${ETAPA_PRONTA}` };
    expect(ayaPodeConcluir([relatorio])).toBe(false);
    expect(semEtapaPronta(relatorio.content)).toBe("Relatório final...\n");
    expect(ayaPodeConcluir([{ role: "assistant", content: "Fechado.\n[[FORMATO:lira]]" }])).toBe(false);
    expect(ayaPodeConcluir([{ role: "assistant", content: `Fechado com você.\n[[FORMATO:lira]]\n[[PRECO:47,00]]\n${ETAPA_PRONTA}` }])).toBe(true);
  });
});

describe("preço escolhido pela aluna", () => {
  const ate = [
    { role: "assistant", content: "Relatório... [Guia A](https://a.com/guia) por R$ 37,00 e [Guia B](https://b.com/x) por R$ 67,00." },
    { role: "user", content: "pode seguir, confirmo o e-book" },
    { role: "assistant", content: "Eu sugiro R$ 47,00, porque fica entre os dois guias que encontrei. Quer ficar com esse valor ou prefere outro?" },
  ];
  it("fica com o valor sugerido: grava o sugerido", () => {
    const c = [...ate, { role: "user", content: "pode ser esse" }, { role: "assistant", content: `Fechado com você.\n[[FORMATO:lira]]\n[[PRECO:47,00]]\n${ETAPA_PRONTA}` }];
    expect(precoFechado(c)).toEqual({ valor: 47, origem: "sinal" });
    expect(linhaDeFechamento(c)).toContain("- Preço escolhido pela aluna: R$ 47,00");
    expect(linhaDeFechamento(c)).toContain("- Formato: e-book, planner, template ou planilha (quem constrói é a Lira)");
  });
  it("escolhe outro valor: grava o dela, mesmo fora da faixa e mesmo que a Aya marque o sugerido", () => {
    const c = [...ate, { role: "user", content: "prefiro 19,90" }, { role: "assistant", content: `Fica abaixo do mais barato que achei, mas a decisão é sua.\n[[FORMATO:lira]]\n[[PRECO:47,00]]\n${ETAPA_PRONTA}` }];
    expect(precoFechado(c)).toEqual({ valor: 19.9, origem: "aluna" });
    expect(linhaDeFechamento(c)).toContain("- Preço escolhido pela aluna: R$ 19,90");
    expect(linhaDeFechamento(c)).not.toContain("47,00");
    const certo = [...ate, { role: "user", content: "quero R$ 197" }, { role: "assistant", content: `Anotado.\n[[FORMATO:noa]]\n[[PRECO:197,00]]\n${ETAPA_PRONTA}` }];
    expect(precoFechado(certo)).toEqual({ valor: 197, origem: "sinal" });
    expect(formatoFechado(certo)).toBe("noa");
  });
  it("meta que ela diz não vira preço, e sem fechamento nada é gravado", () => {
    const c = [...ate, { role: "user", content: "fico com esse, quero juntar 500 reais por mês" }, { role: "assistant", content: `Com R$ 47,00, são 11 vendas.\n[[FORMATO:lira]]\n[[PRECO:47,00]]\n${ETAPA_PRONTA}` }];
    expect(precoFechado(c)).toEqual({ valor: 47, origem: "sinal" });
    expect(valorDaAluna("quero juntar 500 reais")).toBeNull();
    expect(valorDaAluna("pode ser 29")).toBe(29);
    expect(valorDaAluna("R$ 1.200,50")).toBe(1200.5);
    expect(precoFechado(ate.slice(0, 2))).toBeNull();
    expect(linhaDeFechamento(ate.slice(0, 2))).toBe("");
  });
  it("o resumo leva em Decidido o formato e o preço escolhidos por ela", () => {
    const pedido = pedidoDeResumo("Aya", "ALUNA: oi", false);
    expect(pedido).toContain("entram o formato e o preço que ELA confirmou ou escolheu por último");
    expect(pedido).toContain("vale o da aluna, e o valor sugerido não entra como decisão");
  });
});

describe("relatório final da Aya", () => {
  const historico = [
    { role: "assistant", content: "Achei o [Kit Brincar](https://loja.com/kit) por R$ 1,99 e o [Guia Brincadeiras](https://guia.com.br/p) por R$ 27,00.\n\n**Fontes**\n- [Kit Brincar](https://loja.com/kit)\n- [Guia Brincadeiras](https://guia.com.br/p)" },
    { role: "user", content: "pode seguir. eu queria juntar R$ 900" },
    { role: "assistant", content: "Reclamações: [Reclame](https://reclame.com/x). Também vi um por R$ 5,00, em 3x de R$ 9,90 no outro, e R$ 1.297,00 no curso." },
  ];
  it("menor e maior preço saem de todos os preços encontrados", () => {
    expect(valoresEmReais("de R$ 5 a R$10,5 ou 12x de R$ 9,90")).toEqual([5, 10.5]);
    expect(precosDaConversa(historico)).toEqual([1.99, 5, 27, 1297]);
    const nota = notaDaAya(historico);
    expect(nota).toContain("Menor: R$ 1,99. Maior: R$ 1.297,00.");
    expect(nota).not.toContain("900");
    expect(formatarReais(5)).toBe("R$ 5,00");
  });
  it("os links das rodadas anteriores vão na nota e ficam no relatório final", () => {
    expect(fontesDaConversa(historico).map((f) => f.url)).toEqual(["https://loja.com/kit", "https://guia.com.br/p", "https://reclame.com/x"]);
    const nota = notaDaAya(historico);
    for (const l of ["- [Kit Brincar](https://loja.com/kit)", "- [Guia Brincadeiras](https://guia.com.br/p)", "- [Reclame](https://reclame.com/x)"]) expect(nota).toContain(l);
    expect(nota).toContain("o link fica ao lado de cada concorrente e de cada preço, inclusive os das rodadas anteriores");
    // no relatório final (resposta sem busca nova), o link de uma rodada anterior não é retirado
    const daConversa = linksDaConversa(historico as { content: string }[]);
    const final = "**1. Quem já vende isso**: [Kit Brincar](https://loja.com/kit), R$ 1,99. [Inventado](https://nao-veio.com/x), R$ 3,00.";
    const r = conferirLinks(final, (u) => daConversa.has(chaveDoLink(u)));
    expect(r.texto).toContain("[Kit Brincar](https://loja.com/kit)");
    expect(r.removidos).toBe(1);
    expect(notaDaAya([{ role: "user", content: "oi" }])).toBe("");
  });
});

describe("mesmo nome no texto de quem encerra e no botão", () => {
  it("o contexto da especialista traz a próxima etapa com o texto exato do botão", () => {
    const feitos = new Set<string>();
    for (const [v, formato] of [[SEM_TALIA, null], [{ ...SEM_TALIA, formato: "noa" }, "noa"], [true, null], [false, null]] as const) {
      const nodes = trilhaNodes("pp", v);
      for (const id of nodes.flat()) {
        const prox = proximaEtapa(nodes, id, formato, feitos);
        const ctx = contextoProxima(prox);
        expect(ctx, id).toContain(`"${rotuloConcluir(prox)}"`);
        if (prox.tipo === "robo") expect(ctx, id).toContain(`segue para ${quemEAProxima(prox)}.`);
      }
    }
    expect(rotuloConcluir(proximaEtapa(trilhaNodes("pp", SEM_TALIA), "aya", null))).toBe("Concluir e seguir para a Alice");
    expect(contextoProxima({ tipo: "escolha" })).toContain("não cite o nome de nenhuma especialista como a próxima");
    expect(contextoProxima({ tipo: "fim" })).toContain('"Concluir minha trilha"');
  });
  it("o nome vem de um lugar só e é o mesmo que a tela mostra", () => {
    for (const a of Object.values(AGENTS)) expect(nomeDoRobo(a.id), a.id).toBe(a.name);
    expect(rotuloConcluir({ tipo: "robo", agentId: "alice" }, "Talia")).toBe("Concluir e seguir para a Alice");
  });
  it("se o texto de encerramento citar outra especialista, entra a do botão", () => {
    const todos = robos(false);
    const alice = { tipo: "robo", agentId: "alice" } as const;
    expect(corrigirProxima("Você pode concluir esta etapa e seguir pra Talia, que define o preço.", alice, todos)).toBe("Você pode concluir esta etapa e seguir pra Alice, que define o preço.");
    expect(corrigirProxima("Pode seguir para a Talia agora.", { tipo: "robo", agentId: "eron" }, todos)).toBe("Pode seguir para o Eron agora.");
    expect(corrigirProxima("Pode avançar com a Maia.", { tipo: "robo", agentId: "lucca" }, todos)).toBe("Pode avançar com o Lucca.");
    expect(corrigirProxima("seguir pra Alice, e depois a Lira", alice, todos)).toBe("seguir pra Alice, e depois a Lira");
    expect(corrigirProxima("curso vai pra Noa", alice, todos)).toBe("curso vai pra Noa");
    expect(corrigirProxima("seguir pra Talia", { tipo: "escolha" }, todos)).toBe("seguir pra Talia");
  });
});

describe("o formato confirmado abre a especialista certa depois da Alice", () => {
  const antes = [done("aya"), done("alice")];
  it.each([["lira"], ["noa"], ["eron"]])("formato %s", (formato) => {
    const v = { ...SEM_TALIA, formato };
    const nodes = trilhaNodes("pp", { ...v, feitos: new Set(["aya", "alice"]) });
    expect(nodes[2]).toEqual([formato]);
    expect(proximaEtapa(nodes, "alice", formato)).toEqual({ tipo: "robo", agentId: formato });
    for (const id of ["lira", "noa", "eron"]) expect(canUseAgent({ agentId: id, trilhaId: "pp", rows: antes, nova: true, variante: v }), id).toBe(id === formato);
    expect(canUseAgent({ agentId: "kaia", trilhaId: "pp", rows: [...antes, done(formato)], nova: true, variante: v })).toBe(true);
    expect(trilhaDoProjeto("pp", v).passos.find((p) => p.alternativas)!.textoAntes).toBe(FORMATO_FECHADO_AVISO);
    expect(countTrilhaProgress(nodes, antes).total).toBe(17);
  });
  it("sem formato fechado, a aluna escolhe; opção já feita nunca é escondida", () => {
    expect(proximaEtapa(trilhaNodes("pp", SEM_TALIA), "alice", null)).toEqual({ tipo: "escolha" });
    for (const id of ["lira", "noa", "eron"]) expect(canUseAgent({ agentId: id, trilhaId: "pp", rows: antes, nova: true, variante: SEM_TALIA })).toBe(true);
    const comLira = [...antes, done("lira")];
    expect(canUseAgent({ agentId: "lira", trilhaId: "pp", rows: comLira, nova: true, variante: { ...SEM_TALIA, formato: "noa" } })).toBe(true);
    expect(trilhaNodes("pp", { ...SEM_TALIA, formato: "admin" })[2]).toEqual(["lira", "noa", "eron"]);
  });
});

describe("Lira", () => {
  it("abertura: usa o que está decidido e não pergunta de novo o problema", () => {
    const p = pedidoDeAbertura("lira", AGENT_WELCOMES.lira);
    expect(p).toContain("nome do produto, problema que ele resolve, público, formato, preço e cores");
    expect(p).toContain("NÃO pergunte de novo qual problema o produto resolve");
    expect(p).toContain("algo que ainda FALTA");
    expect(pedidoDeAbertura("kaia", "x")).not.toContain("problema que ele resolve");
  });
  it("fala com a aluna, nunca dela", () => {
    expect(PONTE_INSTRUCOES).toContain('nunca "um ponto que a Juliana precisa saber"');
    for (const id of ["lira", "aya", "alice", "serena"]) {
      expect(promptDaConta(id, SYSTEM_PROMPTS[id], REGRAS_GERAIS, { on: true, trilha: isTrailAgent(id) }), id).toContain("Nunca fale DELA em terceira pessoa");
    }
  });
  it("mostra o título de cada atividade antes do prompt, e a página de cuidados vem antes das atividades", () => {
    expect(PONTE_INSTRUCOES).toContain("o título de CADA atividade, missão, desafio, brincadeira, receita, exercício ou modelo");
    expect(PONTE_INSTRUCOES).toContain("Nunca mostre só a quantidade por grupo");
    expect(PONTE_INSTRUCOES).toContain("A lista inteira que ela aprovou vai no bloco");
    expect(PONTE_INSTRUCOES).toContain("vem ANTES das atividades");
    expect(PONTE_INSTRUCOES).toContain("O conteúdo de cada um continua sendo escrito pelo Muse");
  });
  it("o prompt-ponte leva todos os itens aprovados, um por um", () => {
    const nomes = Array.from({ length: 15 }, (_, i) => `Brincadeira ${i + 1} do Circo`);
    const bloco = [
      "TIPO: e-book", "NOME: Juliana", "TÍTULO: Brincar em Casa", "SUBTÍTULO: 15 brincadeiras para crianças de 1 a 6 anos",
      "LISTA:", "1. Capa: título e meu nome", "2. Como usar: explicação curta", "3. Cuidados e segurança: o que conferir antes de brincar",
      "4 a 8. Brincadeiras de 1 a 2 anos: uma por página", "9 a 13. Brincadeiras de 3 a 4 anos: uma por página", "14 a 18. Brincadeiras de 5 a 6 anos: uma por página",
      "JÁ DEFINIDOS: As 15 brincadeiras, já definidas", ...nomes.map((n, i) => `- ${n}: o que a criança faz e o que precisa ter em casa, opção ${i + 1}`),
    ].join("\n");
    const b = lerBriefing(bloco)!;
    expect(b.definidos).toHaveLength(15);
    const texto = montarPromptPonte({ briefing: b });
    for (const n of nomes) expect(texto).toContain(`- ${n}: o que a criança faz`);
    expect(texto.indexOf("Cuidados e segurança")).toBeLessThan(texto.indexOf("Brincadeiras de 1 a 2 anos"));
    expect(texto).toContain("Não deixe recado para mim dentro do PDF.");
  });
  it("depois de Prefiro receber aqui dentro, o Concluir e seguir some até o material estar escrito", () => {
    const cartao = { role: "assistant", content: "Seu e-book está desenhado.", ponteId: "p1" };
    const pedido = { role: "user", content: PONTE_MENSAGEM_DIRETA };
    expect(entregaProntaNaConversa([cartao], PONTE_MENSAGEM_DIRETA)).toBe(true);
    expect(entregaProntaNaConversa([cartao, pedido], PONTE_MENSAGEM_DIRETA)).toBe(false);
    expect(entregaProntaNaConversa([cartao, pedido, { role: "assistant", content: "Capítulo 1..." }], PONTE_MENSAGEM_DIRETA)).toBe(false);
    expect(entregaProntaNaConversa([cartao, pedido, { role: "assistant", content: "Seu produto existe.", pronta: true }], PONTE_MENSAGEM_DIRETA)).toBe(true);
    expect(entregaProntaNaConversa([cartao, pedido], null)).toBe(true);
  });
});

describe("Alice sem prazo", () => {
  it("não fala em essa semana no prompt nem na abertura", () => {
    const p = promptDaConta("alice", SYSTEM_PROMPTS.alice, REGRAS_GERAIS, { on: true, trilha: true });
    expect(p).not.toContain("vai começar a postar essa semana");
    expect(p).not.toContain("duas semanas sem publicar");
    expect(p).toContain('Não fale em "nesta semana", "essa semana"');
    expect(ABERTURAS_FIXAS.alice).not.toMatch(/semana/);
    expect(AGENT_WELCOMES.alice).toContain("essa semana");
  });
});

describe("exibição", () => {
  it("marcador de negrito sem par não aparece", () => {
    expect(semNegritoSolto("**Pergunta?**\n\nTexto com ** solto")).toBe("**Pergunta?**\n\nTexto com  solto");
    expect(semNegritoSolto("**Título")).toBe("Título");
    expect(semNegritoSolto("**a** e **b**")).toBe("**a** e **b**");
    expect(semNegritoSolto("fim**")).toBe("fim");
  });
  it("cada opção fica na sua linha, inclusive de e) a h)", () => {
    const p = "**Quais?**\n\na) Um\nb) Dois\nc) Três\nd) Quatro\ne) Cinco\nf) Seis\ng) Sete\nh) Oito";
    expect(formatAssistantOptions(p, true).split("  \n")).toHaveLength(8);
    // para as outras alunas, a exibição é a de sempre
    expect(formatAssistantOptions(p).split("  \n")).toHaveLength(4);
  });
});

describe("aluna fora da lista: nenhuma diferença", () => {
  afterEach(() => vi.unstubAllGlobals());
  it("as etapas são as de sempre, com a Talia no lugar", () => {
    expect(trilhaDoProjeto("pp", {})).toBe(TRILHAS.pp);
    expect(trilhaDoProjeto("pp", { nova: true })).toBe(TRILHAS_SOFIA_NOVA.pp);
    expect(semTaliaNoProjeto({ melhorias: false, trilha: "pp", temConversaTalia: false, taliaFeita: false })).toBe(false);
    expect(trilhaNodes("pp").map((n) => n.join("|")).slice(0, 5)).toEqual(["clara", "aya", "talia", "alice", "lira|noa|eron"]);
    expect(JSON.stringify(TRILHAS.pp)).toContain("A Talia já definiu o seu formato. Abra só o robô que ela indicou.");
    expect(canUseAgent({ agentId: "alice", trilhaId: "pp", rows: [done("clara"), done("aya")] })).toBe(false);
    expect(canUseAgent({ agentId: "talia", trilhaId: "pp", rows: [done("clara"), done("aya")] })).toBe(true);
  });
  it("o servidor nem procura a Talia ou o formato: lê só o que sempre leu", async () => {
    const chamadas: string[] = [];
    vi.stubGlobal("fetch", async (url: string) => {
      chamadas.push(url);
      const body = url.includes("/projects?") ? [{ trilha: "pp" }] : url.includes("/user_progress?") ? [done("clara")] : [];
      return { ok: true, json: async () => body } as Response;
    });
    const fora = await fetchProjectProgress("https://x", "k", "u", "p");
    expect(fora).toEqual({ found: true, trilhaId: "pp", rows: [done("clara")], nova: false });
    expect(chamadas).toHaveLength(3);
    expect(chamadas.some((u) => u.includes("agent_sessions") || u.includes("/messages"))).toBe(false);
    // com o pacote ligado, o mesmo projeto sem conversa com a Talia segue sem ela
    const dentro = await fetchProjectProgress("https://x", "k", "u", "p", { melhorias: true });
    expect(dentro.variante).toEqual({ nova: false, semTalia: true, formato: null });
  });
  it("prompts e aberturas de quem está fora não mudam (inclusive a Aya e os que citam a Talia)", () => {
    for (const id of Object.keys(SYSTEM_PROMPTS)) {
      expect(promptDaConta(id, SYSTEM_PROMPTS[id], REGRAS_GERAIS, { on: false, trilha: true, semTalia: true }), id).toBe(SYSTEM_PROMPTS[id]);
    }
    expect(SYSTEM_PROMPTS.aya).toContain("seguir pra Talia");
    expect(AGENT_WELCOMES.talia).toContain("Oi, eu sou a Talia.");
  });
});
