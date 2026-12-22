import { describe, expect, it, vi } from "vitest";
import {
  concluirPonte, contarPalavras, extrairPonte, historicoSemPonte, IDENTIDADE_PADRAO, lerBriefing, montarPromptPonte,
  ponteAgentes, ponteAtiva, ponteDaMensagem, ponteMarca, ponteModo, PonteStreamFilter, PONTE_FRASE_DIRETA, PONTE_FRASE_PRONTA,
  PONTE_INSTRUCOES, PONTE_MENSAGEM_DIRETA, PONTE_META_PALAVRAS, PONTE_NOTA_HISTORICO, semTravessao,
} from "../../supabase/functions/_shared/prompt-ponte";
import { askedDirect, repliesAfterDirect } from "@/lib/bridgePrompts";
import { contaDeTestePonte, PONTE_CONTAS_TESTE } from "../../supabase/functions/_shared/ponte-teste";
import { writerCallPlan } from "../../supabase/functions/_shared/ai-messages";
import { bloco, BLOCO_EBOOK, BLOCO_PLANILHA, BLOCO_PLANNER, BLOCO_TEMPLATE } from "./ponteExemplos";

vi.mock("@/integrations/supabase/client", () => ({ supabase: {} }));

const ID = "3f2b1c9e-8a47-4d21-9b6e-0c5d7e1f2a34";
const RESPOSTA = `Lista aprovada.\n\n${bloco(BLOCO_PLANNER)}\n\nSe preferir que eu escreva o material aqui dentro, toque em Prefiro receber aqui dentro.`;
const montar = (campos: string, temIdentidade = false) => montarPromptPonte({ briefing: lerBriefing(campos)!, temIdentidade });

describe("quem vê o prompt-ponte", () => {
  it("começa em teste: só administradora, só na Lira", () => {
    expect(ponteModo(undefined)).toBe("teste");
    expect(ponteModo("")).toBe("teste");
    expect(ponteAtiva(undefined, true, "lira")).toBe(true);
    expect(ponteAtiva(undefined, false, "lira")).toBe(false);
    expect(ponteAtiva("teste", false, "lira")).toBe(false);
  });
  it("em teste, a conta da lista de teste também vê, sem virar administradora", () => {
    expect(contaDeTestePonte("juskaras@hotmail.com")).toBe(true);
    expect(contaDeTestePonte(" JusKaras@Hotmail.com ")).toBe(true);
    expect(ponteAgentes("teste", false, contaDeTestePonte("juskaras@hotmail.com"))).toEqual(["lira"]);
    expect(ponteAtiva(undefined, false, "lira", true)).toBe(true);
    expect(ponteAtiva("teste", false, "noa", true)).toBe(false);
    expect(ponteAgentes("off", false, true)).toEqual([]);
    expect(PONTE_CONTAS_TESTE).toEqual(["juskaras@hotmail.com"]);
  });
  it("outra aluna, e-mail parecido ou valor que não é texto não entram na lista", () => {
    for (const e of ["outra@exemplo.com", "juskaras@hotmail.com.br", "xjuskaras@hotmail.com", "juskaras+1@hotmail.com", "", null, undefined, ["juskaras@hotmail.com"], true]) {
      expect(contaDeTestePonte(e)).toBe(false);
      expect(ponteAgentes("teste", false, contaDeTestePonte(e))).toEqual([]);
    }
  });
  it("a lista de teste fica só no servidor: nenhum arquivo da tela a importa nem traz o e-mail", () => {
    const arquivos = Object.entries(import.meta.glob("/src/**/*.{ts,tsx}", { query: "?raw", import: "default", eager: true }) as Record<string, string>)
      .filter(([caminho]) => !caminho.startsWith("/src/test/"));
    expect(arquivos.length).toBeGreaterThan(20);
    for (const [caminho, texto] of arquivos) {
      expect(texto.includes("ponte-teste"), caminho).toBe(false);
      expect(texto.toLowerCase().includes("juskaras"), caminho).toBe(false);
    }
    // o módulo que a tela importa também não leva a lista
    const compartilhado = import.meta.glob("/supabase/functions/_shared/prompt-ponte.ts", { query: "?raw", import: "default", eager: true }) as Record<string, string>;
    const textoCompartilhado = Object.values(compartilhado)[0];
    expect(textoCompartilhado.length).toBeGreaterThan(1000);
    expect(textoCompartilhado.toLowerCase().includes("juskaras")).toBe(false);
    expect(/from\s+["'][^"']*ponte-teste/.test(textoCompartilhado)).toBe(false);
  });
  it("aluna comum não recebe nada em teste nem em off", () => {
    expect(ponteAgentes("teste", false)).toEqual([]);
    expect(ponteAgentes("off", false)).toEqual([]);
    expect(ponteAgentes("off", true)).toEqual([]);
  });
  it("todas libera para as alunas, e valor desconhecido desliga", () => {
    expect(ponteAgentes("todas", false)).toEqual(["lira"]);
    expect(ponteAgentes(" Todas ", false)).toEqual(["lira"]);
    expect(ponteModo("ligado")).toBe("off");
    expect(ponteAtiva("ligado", true, "lira")).toBe(false);
  });
  it("só a Lira está ligada na lista de especialistas", () => {
    expect(ponteAgentes("todas", true)).toEqual(["lira"]);
    for (const id of ["noa", "eron", "sofia", "serena", "aya", "toString", "__proto__"]) expect(ponteAtiva("todas", true, id)).toBe(false);
  });
  it("o limite de resposta da Lira é o de sempre, com a chave ligada ou não", () => {
    expect(writerCallPlan({ agentId: "lira", isAdmin: true, baseModel: "claude-haiku-5-5", writerMode: "off" })).toEqual([
      { model: "claude-haiku-5-5", maxTokens: 4096, effort: "low", writer: false },
    ]);
  });
});

describe("quando a Lira gera o prompt (instruções acrescentadas só com a chave ligada)", () => {
  it("gera assim que a aluna aprova a lista, nunca antes, e não escreve os capítulos antes disso", () => {
    expect(PONTE_INSTRUCOES).toContain("Assim que ela APROVAR a lista, gere o prompt-ponte nessa mesma resposta. Nunca antes da aprovação.");
    expect(PONTE_INSTRUCOES).toContain("Se ela já chegar com título e lista decididos e disser que aprova, gere direto.");
    expect(PONTE_INSTRUCOES).toContain("NÃO escreve capítulos, páginas, modelos ou abas");
    expect(PONTE_INSTRUCOES).toContain("SOMENTE OS TÍTULOS");
  });
  it("mudança depois do prompt: ajusta e gera um prompt atualizado", () => {
    expect(PONTE_INSTRUCOES).toContain("gere o bloco de novo, completo e atualizado");
  });
  it("entrega aqui dentro: segue para a escrita sem perguntar tudo de novo", () => {
    expect(PONTE_INSTRUCOES).toContain("siga a partir da ETAPA 3 como você sempre fez");
    expect(PONTE_INSTRUCOES).toContain("Não refaça o recorte, não reapresente a estrutura");
    expect(PONTE_INSTRUCOES).toContain("Não pergunte de novo o que já foi decidido.");
  });
  it("não tem travessão", () => expect(PONTE_INSTRUCOES).not.toMatch(/[—–]/));
});

describe("detecção do bloco", () => {
  it("bloco completo: tira os delimitadores e o texto do bloco da conversa", () => {
    const r = extrairPonte(RESPOSTA);
    expect(r.estado).toBe("completo");
    expect(r.corpo).toContain("Planner Semana Leve");
    expect(r.visivel).toBe("Lista aprovada.\n\nSe preferir que eu escreva o material aqui dentro, toque em Prefiro receber aqui dentro.");
  });
  it("aceita minúsculas, espaços e bloco de código em volta", () => {
    const r = extrairPonte(`Pronto.\n\`\`\`\n[ prompt-ponte ]\n${BLOCO_PLANNER}\n[ / Prompt-Ponte ]\n\`\`\``);
    expect(r.estado).toBe("completo");
    expect(r.visivel).toBe("Pronto.");
  });
  it("bloco cortado (sem fechamento): não devolve texto do bloco", () => {
    expect(extrairPonte(`Aqui vai.\n\n[PROMPT-PONTE]\n${BLOCO_PLANNER.slice(0, 200)}`)).toEqual({ estado: "cortado", visivel: "Aqui vai.", corpo: null });
    expect(extrairPonte("Aqui vai.\n\n[PROMPT-PO")).toEqual({ estado: "cortado", visivel: "Aqui vai.", corpo: null });
  });
  it("bloco ausente: a resposta passa igual", () => {
    const texto = "Proponho este título. Use [ESPAÇO PARA O SEU CASO: sua história] depois.\n\nAprova?";
    expect(extrairPonte(texto)).toEqual({ estado: "ausente", visivel: texto, corpo: null });
  });
});

describe("nada do bloco aparece enquanto a resposta chega", () => {
  const transmitir = (texto: string, tamanho: number) => {
    const f = new PonteStreamFilter();
    const telas: string[] = [];
    let tela = "";
    for (let i = 0; i < texto.length; i += tamanho) {
      tela += f.push(texto.slice(i, i + tamanho));
      telas.push(tela);
    }
    tela += f.flush();
    telas.push(tela);
    return { tela, telas };
  };
  it.each([1, 2, 3, 7, 50, 4000])("trechos de %i caracteres", (tamanho) => {
    const { tela, telas } = transmitir(RESPOSTA, tamanho);
    for (const t of telas) {
      expect(t).not.toMatch(/PROMPT-|\[\/|Planner Semana Leve|TIPO:|LISTA:/);
      expect(t.endsWith("[")).toBe(false);
    }
    expect(tela.replace(/\n{3,}/g, "\n\n")).toBe("Lista aprovada.\n\nSe preferir que eu escreva o material aqui dentro, toque em Prefiro receber aqui dentro.");
  });
  it("bloco cortado: a tela fica só com o texto de antes", () => {
    const { tela, telas } = transmitir(`Aqui vai.\n\n[PROMPT-PONTE]\n${BLOCO_PLANNER.slice(0, 300)}`, 5);
    for (const t of telas) expect(t).not.toMatch(/PROMPT|Planner/);
    expect(tela.trim()).toBe("Aqui vai.");
  });
  it("colchetes comuns da Lira continuam aparecendo", () => {
    const texto = "Deixe [ESPAÇO PARA O SEU CASO: sua história] e [REVISÃO DA AUTORA: porção]. Fim [";
    expect(transmitir(texto, 1).tela).toBe(texto);
    expect(transmitir(texto, 4).tela).toBe(texto);
  });
});

describe("leitura do briefing", () => {
  it("lê os campos e a lista de títulos, na ordem", () => {
    const b = lerBriefing(BLOCO_EBOOK)!;
    expect(b.tipo).toBe("ebook");
    expect(b.titulo).toBe("Lancheira sem Briga");
    expect(b.subtitulo).toBe("20 combinações para a lancheira da escola, montadas em 10 minutos");
    expect(b.itens).toHaveLength(7);
    expect(b.itens[0]).toBe("Por que a lancheira volta cheia");
    expect(b.itens[6]).toBe("Quem escreveu");
    expect(b.autora).toContain("nutricionista infantil há 9 anos");
    expect(b.autora).toContain("uma paciente de 6 anos");
    expect(b.tamanho).toBe("cerca de 24 páginas");
  });
  it("aceita nomes de campo em negrito, com ou sem acento, e os nomes da lista por tipo", () => {
    const b = lerBriefing("**Tipo:** Planilha\n**TITULO:** Controle do Mês\n**ABAS:**\n- Instruções\n- **Lançamentos**\n- Resumo do mês")!;
    expect(b.tipo).toBe("planilha");
    expect(b.titulo).toBe("Controle do Mês");
    expect(b.itens).toEqual(["Instruções", "Lançamentos", "Resumo do mês"]);
  });
  it("prompt sem texto de capítulo: o que vier além do título é descartado", () => {
    const comTexto = `TIPO: e-book\nTÍTULO: Lancheira sem Briga\nLISTA:\n1. Por que a lancheira volta cheia\nVocê já abriu a lancheira no fim do dia e encontrou tudo lá? Neste capítulo você vai entender os três motivos.\n\n- Promessa: entender o motivo\n2. A regra das duas escolhas: ${"a criança escolhe entre duas opções na véspera e isso muda tudo porque ela sente que decide. ".repeat(4)}\nCampos: Fruta, Proteína, Lanche seco.\n3. Como montar tudo no domingo`;
    const b = lerBriefing(comTexto)!;
    expect(b.itens[0]).toBe("Por que a lancheira volta cheia");
    expect(b.itens).toContain("A regra das duas escolhas");
    expect(b.itens).toContain("Como montar tudo no domingo");
    const texto = montarPromptPonte({ briefing: b, temIdentidade: false });
    expect(texto).not.toContain("Você já abriu a lancheira");
    expect(texto).not.toContain("ela sente que decide");
    expect(texto).not.toContain("Campos: Fruta");
    for (const t of b.itens) expect(t.length).toBeLessThanOrEqual(110);
  });
  it("não é briefing válido sem título ou com menos de dois itens", () => {
    expect(lerBriefing("TIPO: e-book\nLISTA:\n1. A\n2. B")).toBeNull();
    expect(lerBriefing("TIPO: e-book\nTÍTULO: X\nLISTA:\n1. Só um")).toBeNull();
    expect(lerBriefing("Texto corrido sem campo nenhum.")).toBeNull();
  });
  it("campo vazio ou 'não definido' não entra no texto", () => {
    const texto = montar("TIPO: e-book\nTÍTULO: X\nSUBTÍTULO:\nLISTA:\n1. A\n2. B\nTAMANHO: não foi definido\nPREFERÊNCIAS: nenhuma");
    expect(texto).not.toMatch(/Subtítulo:|Tamanho aproximado|Preferências e restrições|TAMANHO E PREFERÊNCIAS/);
  });
});

describe("texto final do prompt", () => {
  it("leva o que foi decidido: tipo, título, subtítulo, tema, público, problema, resultado, autora, lista, tamanho e preferências", () => {
    const texto = montar(BLOCO_EBOOK, true);
    for (const parte of [
      "Tipo: E-book", "Título: Lancheira sem Briga", "Subtítulo: 20 combinações", "Tema: lanche escolar", "Para quem é: mulheres que montam",
      "Problema que resolve: a lancheira volta cheia", "O que a leitora consegue com ele: montar a lancheira", "QUEM É A AUTORA\nCarla Menezes",
      "CAPÍTULOS, NESTA ORDEM\n1. Por que a lancheira volta cheia\n2. A regra das duas escolhas", "7. Quem escreveu",
      "Tamanho aproximado: cerca de 24 páginas", "Preferências e restrições da autora: sem receitas com açúcar refinado",
    ]) expect(texto).toContain(parte);
  });
  it("pede ao Muse que ESCREVA o conteúdo, ajustado por tipo", () => {
    const e = montar(BLOCO_EBOOK), p = montar(BLOCO_PLANNER), t = montar(BLOCO_TEMPLATE), s = montar(BLOCO_PLANILHA);
    expect(e).toContain("escreva o texto completo de cada capítulo, seguindo os títulos abaixo, na ordem, com explicações práticas, exemplos e exercícios quando fizer sentido");
    expect(e).toContain("Depois monte o material final.");
    expect(p).toContain("crie cada página");
    expect(p).toContain("os campos que a pessoa preenche e as instruções de uso");
    expect(p).toContain("PÁGINAS, NESTA ORDEM");
    expect(t).toContain("os campos que a pessoa troca e as instruções de uso");
    expect(t).toContain("MODELOS, NESTA ORDEM");
    expect(s).toContain("crie cada aba");
    expect(s).toContain("as fórmulas funcionando");
    expect(s).toContain("ABAS, NESTA ORDEM");
    for (const x of [e, p, t, s]) expect(x).toContain("O conteúdo ainda não está escrito");
  });
  it("os quatro tipos saem com o tipo e a entrega certos", () => {
    expect(montar(BLOCO_EBOOK)).toContain("- Entregue o e-book em PDF.");
    expect(montar(BLOCO_PLANNER)).toContain("- Entregue o planner em PDF, pronto para imprimir ou preencher.");
    expect(montar(BLOCO_TEMPLATE)).toContain("- Entregue os templates em PDF.");
    expect(montar(BLOCO_PLANILHA)).toContain("- Entregue o arquivo de planilha, com as fórmulas funcionando, e também um guia de uso em PDF.");
    expect(montar(BLOCO_PLANNER)).not.toContain("arquivo de planilha");
    expect([BLOCO_EBOOK, BLOCO_PLANNER, BLOCO_TEMPLATE, BLOCO_PLANILHA].map((c) => lerBriefing(c)!.tipo)).toEqual(["ebook", "planner", "template", "planilha"]);
  });
  it("o Muse escreve o tema, mas não inventa fatos; em saúde, dinheiro ou lei, sinaliza o que revisar", () => {
    const texto = montar(BLOCO_EBOOK);
    expect(texto).toContain("Você tem liberdade para escrever o conteúdo sobre o tema.");
    expect(texto).toContain("Não invente fatos sobre a autora, casos, depoimentos, números, estatísticas nem resultados. Se faltar um dado desses, pergunte para mim antes de escrever.");
    expect(texto).toContain("Em tema de saúde, dinheiro ou lei, evite afirmação sem fonte e sinalize, no próprio texto, o que a autora precisa revisar.");
  });
  it("todo prompt leva as regras fixas de tom e de entrega", () => {
    const texto = montar(BLOCO_PLANNER);
    expect(texto).toContain("Português brasileiro");
    expect(texto).toContain("amiga acolhedora");
    expect(texto).toContain('Trate a leitora por "você", no feminino');
    expect(texto).toContain('Nunca chame a leitora de "mãe" como vocativo');
    expect(texto).toContain("Sem promessa de faturamento, de prazo ou de resultado garantido");
    expect(texto).toContain("Não use travessão longo");
    expect(texto).toContain("conferência visual de todas as páginas");
    expect(texto).toContain("encostar no rodapé nem sair da margem");
    expect(texto).toContain("capa separada, em imagem");
    expect(texto).not.toMatch(/[—–]/);
  });
  it("sem identidade visual definida: entra o padrão provisório, com o aviso", () => {
    const texto = montar(BLOCO_PLANNER);
    for (const cor of ["#7A2E43", "#4F1D2C", "#FBF6F3", "#C98B86", "#B8925A", "#3D2A2E"]) expect(texto).toContain(cor);
    expect(texto).toContain(IDENTIDADE_PADRAO);
    expect(texto).toMatch(/provisóri/i);
  });
  it("com a identidade da Alice, o padrão provisório não entra", () => {
    const texto = montar(BLOCO_EBOOK, true);
    expect(texto).toContain("IDENTIDADE VISUAL\nVerde #2F5D50");
    expect(texto).toContain("Playfair Display");
    expect(texto).not.toContain("#7A2E43");
    expect(texto).not.toMatch(/PROVISÓRIA/);
  });
  it("cores sem a etapa da Alice no projeto não valem: usa o padrão provisório", () => {
    expect(montar(BLOCO_EBOOK, false)).toContain("#7A2E43");
    expect(montar(BLOCO_EBOOK, false)).not.toContain("#2F5D50");
  });
  it("o briefing é curto: os exemplos ficam dentro da meta de palavras", () => {
    for (const c of [BLOCO_EBOOK, BLOCO_PLANNER, BLOCO_TEMPLATE, BLOCO_PLANILHA]) {
      expect(contarPalavras(montar(c, true))).toBeLessThanOrEqual(PONTE_META_PALAVRAS);
      expect(contarPalavras(montar(c, false))).toBeLessThanOrEqual(PONTE_META_PALAVRAS);
    }
  });
  it("troca travessão por vírgula ou hífen", () => {
    expect(semTravessao("Rotina — sem culpa. 3–5 itens—ok")).toBe("Rotina, sem culpa. 3-5 itens-ok");
    expect(montar("TIPO: e-book\nTÍTULO: Rotina — sem culpa\nLISTA:\n1. A\n2. B")).toContain("Título: Rotina, sem culpa");
  });
});

describe("fechamento da resposta", () => {
  it("briefing válido vira prompt-ponte sem pedir de novo", async () => {
    const pedirDeNovo = vi.fn();
    const r = await concluirPonte({ temIdentidade: false, raw: RESPOSTA, pedirDeNovo });
    expect(pedirDeNovo).not.toHaveBeenCalled();
    expect(r.ponte?.tipo).toBe("planner");
    expect(r.ponte?.texto).toContain("Título: Planner Semana Leve");
    expect(r.visivel).not.toMatch(/PROMPT-PONTE|Planner Semana Leve/);
    expect(r.acrescimo).toBe("");
  });
  it("aluna que chegou com tudo decidido e aprovou: vale mesmo na primeira resposta da Lira", async () => {
    const r = await concluirPonte({ temIdentidade: false, raw: bloco(BLOCO_EBOOK), pedirDeNovo: vi.fn() });
    expect(r.ponte?.tipo).toBe("ebook");
    expect(r.visivel).toBe(PONTE_FRASE_PRONTA);
    expect(r.acrescimo).toBe(PONTE_FRASE_PRONTA);
  });
  it.each([
    ["cortado", `Aqui vai.\n[PROMPT-PONTE]\n${BLOCO_PLANNER.slice(0, 200)}`],
    ["fora do formato", `Aqui vai.\n${bloco("Um texto corrido sobre o planner, sem campos.")}`],
  ])("bloco %s: gera de novo uma vez e usa o segundo", async (_n, raw) => {
    const pedirDeNovo = vi.fn().mockResolvedValue(bloco(BLOCO_PLANNER));
    const r = await concluirPonte({ temIdentidade: false, raw, pedirDeNovo });
    expect(pedirDeNovo).toHaveBeenCalledTimes(1);
    expect(pedirDeNovo).toHaveBeenCalledWith("Aqui vai.");
    expect(r.tentouDeNovo).toBe(true);
    expect(r.ponte?.texto).toContain("6. Revisão da sexta");
    expect(r.visivel).toBe("Aqui vai.");
  });
  it.each([
    ["cortado de novo", () => Promise.resolve(`[PROMPT-PONTE]\n${BLOCO_PLANNER.slice(0, 200)}`)],
    ["erro da IA", () => Promise.reject(new Error("529"))],
  ])("segunda tentativa falha (%s): segue a entrega direta, sem erro e sem salvar", async (_n, impl) => {
    const pedirDeNovo = vi.fn(impl);
    const r = await concluirPonte({ temIdentidade: false, raw: `Aqui vai.\n[PROMPT-PONTE]\n${BLOCO_PLANNER.slice(0, 200)}`, pedirDeNovo });
    expect(pedirDeNovo).toHaveBeenCalledTimes(1);
    expect(r.ponte).toBeNull();
    expect(r.visivel).toBe(`Aqui vai.\n\n${PONTE_FRASE_DIRETA}`);
    expect(r.acrescimo).toBe(`\n\n${PONTE_FRASE_DIRETA}`);
  });
  it("sem bloco, nada muda na resposta", async () => {
    const pedirDeNovo = vi.fn();
    const r = await concluirPonte({ temIdentidade: false, raw: "Proponho este título. Aprova?", pedirDeNovo });
    expect(r).toEqual({ visivel: "Proponho este título. Aprova?", acrescimo: "", ponte: null, tentouDeNovo: false });
    expect(pedirDeNovo).not.toHaveBeenCalled();
  });
});

describe("conversa salva, memória e entrega aqui dentro", () => {
  it("a conversa guarda só um marcador curto, que a tela reconhece ao reabrir", () => {
    const salvo = `Lista aprovada.\n\n${ponteMarca(ID)}`;
    expect(ponteDaMensagem(salvo)).toBe(ID);
    expect(ponteDaMensagem("Proponho este título.")).toBeNull();
  });
  it("o histórico enviado à IA leva uma nota no lugar do marcador, nunca o texto do prompt", () => {
    expect(historicoSemPonte(`Lista aprovada.\n\n${ponteMarca(ID)}`)).toBe(`Lista aprovada.\n\n${PONTE_NOTA_HISTORICO}`);
    expect(historicoSemPonte("Mensagem comum [[Q1:a]]")).toBe("Mensagem comum [[Q1:a]]");
  });
  it("o pedido do botão fica na conversa, e o e-book só conta o que foi escrito depois dele", () => {
    const conversa = [
      { role: "assistant", content: "Oi." }, { role: "user", content: "Quero um e-book." },
      { role: "assistant", content: "Proponho esta lista." }, { role: "user", content: "Aprovo." },
      { role: "assistant", content: "Lista aprovada." },
    ];
    expect(askedDirect(conversa, 4)).toBe(false);
    expect(repliesAfterDirect(conversa)).toBe(0);
    const depois = [...conversa, { role: "user", content: PONTE_MENSAGEM_DIRETA }, { role: "assistant", content: "Me conta um caso seu." }];
    expect(askedDirect(depois, 4)).toBe(true);
    expect(repliesAfterDirect(depois)).toBe(1);
    expect(repliesAfterDirect([...depois, { role: "user", content: "Caso." }, { role: "assistant", content: "Capítulo 1." }, { role: "assistant", content: "Capítulo 2." }])).toBe(3);
    // pedido feito antes de um prompt atualizado não vale para o prompt novo
    expect(askedDirect([...depois, { role: "user", content: "Troca o título." }, { role: "assistant", content: "Atualizado." }], 8)).toBe(false);
  });
});
