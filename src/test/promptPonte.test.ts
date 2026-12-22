import { describe, expect, it, vi } from "vitest";
import {
  concluirPonte, contarPalavras, extrairPonte, historicoSemPonte, IDENTIDADE_PADRAO, lerBriefing, montarPromptPonte,
  ponteAgentes, ponteAtiva, ponteContextoNome, ponteDaMensagem, ponteFrasePronta, ponteMarca, ponteModo, PonteStreamFilter, PONTE_FRASE_DIRETA,
  PONTE_INSTRUCOES, PONTE_MAX_PALAVRAS_LINHA, PONTE_MENSAGEM_DIRETA, PONTE_META_PALAVRAS, PONTE_NOTA_HISTORICO, PONTE_PEDIDO_DE_NOVO, primeiroNome, semTravessao,
} from "../../supabase/functions/_shared/prompt-ponte";
import { askedDirect, repliesAfterDirect } from "@/lib/bridgePrompts";
import { contaDeTestePonte, PONTE_CONTAS_TESTE } from "../../supabase/functions/_shared/ponte-teste";
import { writerCallPlan } from "../../supabase/functions/_shared/ai-messages";
import { bloco, BLOCO_EBOOK, BLOCO_PLANILHA, BLOCO_PLANNER, BLOCO_TEMPLATE } from "./ponteExemplos";

vi.mock("@/integrations/supabase/client", () => ({ supabase: {} }));

const ID = "3f2b1c9e-8a47-4d21-9b6e-0c5d7e1f2a34";
const RESPOSTA = `Lista aprovada.\n\n${bloco(BLOCO_PLANNER)}\n\nSe preferir que eu escreva o material aqui dentro, toque em Prefiro receber aqui dentro.`;
const montar = (campos: string) => montarPromptPonte({ briefing: lerBriefing(campos)! });
const FRASE_PLANNER = "Seu planner está desenhado, Marina. Agora copia o texto abaixo e cola no seu Muse. Ele monta o PDF com as suas cores e a sua estrutura. Se travar em alguma parte, volta aqui que eu te ajudo.";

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
    expect(PONTE_INSTRUCOES).toContain("Não escreva o texto dos capítulos nem das páginas.");
  });
  it("propõe tudo junto para aprovar: lista com título e linha curta, tamanho e uso, número de páginas, estilo e rodapé", () => {
    expect(PONTE_INSTRUCOES).toContain("Proponha TUDO JUNTO, numa resposta só, para ela aprovar ou trocar, sem virar interrogatório");
    expect(PONTE_INSTRUCOES).toContain("TÍTULO E UMA LINHA CURTA dizendo o que entra ali (até 25 palavras)");
    expect(PONTE_INSTRUCOES).toContain("Páginas com o mesmo desenho podem ser agrupadas");
    for (const parte of ["o tamanho da página e o uso", "o número aproximado de páginas", "o estilo visual em poucas palavras", "o texto do rodapé"]) expect(PONTE_INSTRUCOES).toContain(parte);
  });
  it("itens já definidos só entram se a conversa definiu; cores com função, no máximo duas fontes, sem inventar", () => {
    expect(PONTE_INSTRUCOES).toContain("JÁ DEFINIDOS leva TODOS os itens que a aluna aprovou");
    expect(PONTE_INSTRUCOES).toContain("deixe o campo vazio e não invente: o Muse cria");
    expect(PONTE_INSTRUCOES).toContain("dizendo a função de cada cor (principal, fundo, detalhes, texto)");
    expect(PONTE_INSTRUCOES).toContain("use as cores e as fontes que a aluna disse nesta conversa");
    expect(PONTE_INSTRUCOES).toContain("Nunca mais de duas fontes.");
  });
  it("frase antes do cartão: com o nome da aluna e sem falar de tempo", () => {
    expect(PONTE_INSTRUCOES).toContain(FRASE_PLANNER);
    expect(PONTE_INSTRUCOES).toContain("NÃO diga que leva poucos minutos, que é rápido nem quanto tempo demora.");
    expect(PONTE_INSTRUCOES).toContain("Depois do bloco, não escreva nada.");
    expect(ponteFrasePronta({ tipo: "planner", nome: "Marina" })).toBe(FRASE_PLANNER);
    expect(ponteFrasePronta({ tipo: "ebook", nome: "" })).toMatch(/^Seu e-book está desenhado\. Agora copia/);
    expect(ponteFrasePronta({ tipo: "planilha", nome: "Ana" })).toContain("Sua planilha está desenhada, Ana. ");
    for (const t of ["ebook", "planner", "template", "planilha"] as const) expect(ponteFrasePronta({ tipo: t, nome: "Ana" })).not.toMatch(/minuto|rápid|rapid/i);
  });
  it("o nome vem do cadastro, só o primeiro, e só entra no contexto quando existe", () => {
    expect(primeiroNome("marina alves")).toBe("Marina");
    expect(primeiroNome("  ")).toBe("");
    expect(primeiroNome(null)).toBe("");
    expect(ponteContextoNome("Marina Alves")).toContain("NOME DA ALUNA: Marina\n");
    expect(ponteContextoNome("")).toBe("");
  });
  it("mãe: nunca como vocativo, mas pode no nome do produto e na descrição do público", () => {
    expect(PONTE_INSTRUCOES).toContain('Nunca use "mãe" como vocativo para a leitora; no nome do produto ou na descrição do público a palavra pode aparecer.');
  });
  it("mudança depois do prompt: ajusta e gera um prompt atualizado", () => {
    expect(PONTE_INSTRUCOES).toContain("gere o bloco de novo, completo e atualizado");
  });
  it("entrega aqui dentro: segue para a escrita sem perguntar tudo de novo", () => {
    expect(PONTE_INSTRUCOES).toContain("siga a partir da ETAPA 3 como você sempre fez");
    expect(PONTE_INSTRUCOES).toContain("Não refaça o recorte, não reapresente a estrutura");
    expect(PONTE_INSTRUCOES).toContain("Não pergunte de novo o que já foi decidido.");
  });
  it("não tem travessão", () => {
    expect(PONTE_INSTRUCOES).not.toMatch(/[—–]/);
    expect(PONTE_PEDIDO_DE_NOVO).not.toMatch(/[—–]/);
  });
});

describe("detecção do bloco", () => {
  it("bloco completo: tira os delimitadores e o texto do bloco da conversa", () => {
    const r = extrairPonte(RESPOSTA);
    expect(r.estado).toBe("completo");
    expect(r.corpo).toContain("Rotina Leve");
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
      expect(t).not.toMatch(/PROMPT-|\[\/|Rotina Leve|TIPO:|LISTA:|QUEM SOU|#8FA998/);
      expect(t.endsWith("[")).toBe(false);
    }
    expect(tela.replace(/\n{3,}/g, "\n\n")).toBe("Lista aprovada.\n\nSe preferir que eu escreva o material aqui dentro, toque em Prefiro receber aqui dentro.");
  });
  it("bloco cortado: a tela fica só com o texto de antes", () => {
    const { tela, telas } = transmitir(`Aqui vai.\n\n[PROMPT-PONTE]\n${BLOCO_PLANNER.slice(0, 300)}`, 5);
    for (const t of telas) expect(t).not.toMatch(/PROMPT|Rotina|Marina/);
    expect(tela.trim()).toBe("Aqui vai.");
  });
  it("colchetes comuns da Lira continuam aparecendo", () => {
    const texto = "Deixe [ESPAÇO PARA O SEU CASO: sua história] e [REVISÃO DA AUTORA: porção]. Fim [";
    expect(transmitir(texto, 1).tela).toBe(texto);
    expect(transmitir(texto, 4).tela).toBe(texto);
  });
});

describe("leitura do briefing", () => {
  it("lê os campos e a lista com título e linha curta, na ordem, guardando os agrupamentos", () => {
    const b = lerBriefing(BLOCO_PLANNER)!;
    expect(b.tipo).toBe("planner");
    expect(b.nome).toBe("Marina");
    expect(b.quemSou).toBe("professora de educação infantil");
    expect(b.titulo).toBe("Rotina Leve");
    expect(b.itens).toHaveLength(8);
    expect(b.itens[0]).toBe("1. Capa: título, subtítulo e meu nome");
    expect(b.itens[4]).toMatch(/^5 a 11\. Uma página por dia, com a missão do dia/);
    expect(b.itens[7]).toMatch(/^18\. Quem fez este planner/);
    expect(b.total).toBe("18 páginas");
    expect(b.definidosTitulo).toBe("As missões dos 7 dias, já definidas");
    expect(b.definidos).toHaveLength(7);
    expect(b.definidos[1]).toBe("Dia 2: escolher um horário âncora, só um, para repetir todos os dias");
  });
  it("aceita nomes de campo em negrito, com ou sem acento, e os nomes da lista por tipo", () => {
    const b = lerBriefing("**Tipo:** Planilha\n**TITULO:** Controle do Mês\n**ABAS:**\n- Instruções\n- **Lançamentos**\n- Resumo do mês")!;
    expect(b.tipo).toBe("planilha");
    expect(b.titulo).toBe("Controle do Mês");
    expect(b.itens).toEqual(["1. Instruções", "2. Lançamentos", "3. Resumo do mês"]);
  });
  it("texto pronto não passa: fica o título e uma linha curta, e o que passar é cortado", () => {
    const longo = "a criança escolhe entre duas opções na véspera e isso muda tudo porque ela sente que decide. ".repeat(4);
    const comTexto = `TIPO: e-book\nTÍTULO: Lancheira sem Briga\nLISTA:\n1. Por que a lancheira volta cheia: os motivos mais comuns\nVocê já abriu a lancheira no fim do dia e encontrou tudo lá? Neste capítulo você vai entender os três motivos.\n\nCampos: Fruta, Proteína, Lanche seco.\n2. A regra das duas escolhas: ${longo}\n3. Como montar tudo no domingo\n4. ${"Capítulo sem dois-pontos e comprido demais para ser só um título ".repeat(6)}`;
    const b = lerBriefing(comTexto)!;
    expect(b.itens[0]).toBe("1. Por que a lancheira volta cheia: os motivos mais comuns");
    expect(b.itens[1].startsWith("2. A regra das duas escolhas: a criança escolhe entre duas opções na véspera")).toBe(true);
    expect(b.itens[2]).toBe("3. Como montar tudo no domingo");
    const palavrasDaLinha = (item: string) => contarPalavras(item.includes(": ") ? item.slice(item.indexOf(": ") + 2) : item.replace(/^\S+\s/, ""));
    for (const item of b.itens) expect(palavrasDaLinha(item)).toBeLessThanOrEqual(PONTE_MAX_PALAVRAS_LINHA + 4);
    expect(palavrasDaLinha(b.itens[1])).toBeLessThanOrEqual(PONTE_MAX_PALAVRAS_LINHA);
    const texto = montarPromptPonte({ briefing: b });
    expect(texto).not.toContain("Você já abriu a lancheira");
    expect(texto).not.toContain("Campos: Fruta");
    expect(texto.split("ela sente que decide").length - 1).toBeLessThanOrEqual(1);
  });
  it("itens já definidos: uma linha cada, cortada se passar; sem itens, a lista não aparece", () => {
    const b = lerBriefing(`TÍTULO: X\nLISTA:\n1. A\n2. B\nJÁ DEFINIDOS: Os desafios\n- Desafio 1: ${"beber água ao acordar ".repeat(20)}\n- Desafio 2: dormir cedo`)!;
    expect(b.definidos).toHaveLength(2);
    expect(contarPalavras(b.definidos[0])).toBeLessThanOrEqual(PONTE_MAX_PALAVRAS_LINHA);
    expect(montarPromptPonte({ briefing: b })).toContain("Os desafios (já definido):\n- Desafio 1: beber água");
    expect(montar(BLOCO_EBOOK)).not.toMatch(/já definid/i);
    expect(montar(BLOCO_EBOOK)).not.toContain("O que já está definido acima, mantenha.");
    expect(montar("TÍTULO: X\nLISTA:\n1. A\n2. B\nJÁ DEFINIDOS: não foram definidos")).not.toMatch(/já definid/i);
  });
  it("não é briefing válido sem título ou com menos de dois itens", () => {
    expect(lerBriefing("TIPO: e-book\nLISTA:\n1. A\n2. B")).toBeNull();
    expect(lerBriefing("TIPO: e-book\nTÍTULO: X\nLISTA:\n1. Só um")).toBeNull();
    expect(lerBriefing("Texto corrido sem campo nenhum.")).toBeNull();
  });
  it("campo vazio ou 'não definido' não entra no texto", () => {
    const texto = montar("TIPO: e-book\nTÍTULO: X\nSUBTÍTULO:\nLISTA:\n1. A\n2. B\nFORMATO: não foi definido\nTOTAL:\nRODAPÉ: vazio\nPREFERÊNCIAS: nenhuma");
    expect(texto).not.toMatch(/Rodapé:|Pedidos meus|não foi definido/);
    expect(texto).toContain("Estrutura, nesta ordem:\n1. A\n2. B");
    expect(texto).toContain('O produto se chama "X".');
  });
});

describe("texto final do prompt", () => {
  it("é escrito em primeira pessoa, como a aluna falando com o Muse, no formato de referência", () => {
    const texto = montar(BLOCO_PLANNER);
    expect(texto.startsWith("Oi! Sou a Marina, professora de educação infantil, e quero que você crie para mim um planner digital completo, pronto para vender, em PDF.\n\n")).toBe(true);
    expect(texto).toContain('O produto se chama "Rotina Leve: planner de 7 dias para mães de crianças de 2 a 5 anos". É para mães de crianças de 2 a 5 anos que querem uma rotina sem rigidez. Ele ajuda a organizar manhã, tarde e noite da criança sem rigidez, com blocos de tempo flexíveis e uma missão simples por dia.');
    expect(texto).toContain("Formato e identidade:\n- Tamanho A5, retrato, margens confortáveis para imprimir em casa ou usar no celular\n- Cores: verde sálvia #8FA998 como cor principal, creme #FAF6EF como fundo, terracota suave #C97C5D só nos detalhes, texto em marrom escuro #3E342E\n- Fontes: uma arredondada e acolhedora nos títulos, uma limpa e legível no texto\n- Cantos arredondados, bastante espaço em branco, visual calmo e organizado\n- Rodapé: \"Rotina Leve, por Marina\" e o número da página");
    expect(texto).toContain("Estrutura, nesta ordem, 18 páginas:\n1. Capa: título, subtítulo e meu nome\n2. Boas-vindas:");
    expect(texto).toContain("As missões dos 7 dias, já definidas:\n- Dia 1: observar antes de mudar, anotar como o dia realmente acontece\n- Dia 2:");
    expect(texto).not.toMatch(/a autora|PEDIDO|O MATERIAL/);
  });
  it("sem nome ou sem 'quem sou', a abertura continua natural, e o caso real entra quando ela contou", () => {
    expect(montar(BLOCO_PLANILHA).startsWith("Oi! Quero que você crie para mim uma planilha completa, pronta para vender, com as fórmulas funcionando e um guia de uso em PDF.")).toBe(true);
    expect(montar(BLOCO_TEMPLATE).startsWith("Oi! Sou a Bia e quero que você crie para mim um conjunto de templates completo")).toBe(true);
    expect(montar(BLOCO_EBOOK)).toContain("Um caso real meu, que você pode usar: uma paciente minha de 6 anos");
    expect(montar(BLOCO_PLANNER)).not.toContain("Um caso real meu");
  });
  it("pede ao Muse que ESCREVA o conteúdo, ajustado por tipo", () => {
    const e = montar(BLOCO_EBOOK), p = montar(BLOCO_PLANNER), t = montar(BLOCO_TEMPLATE), s = montar(BLOCO_PLANILHA);
    expect(e).toContain("escreva o texto completo de cada capítulo, seguindo a estrutura acima, na ordem, com explicações práticas, exemplos e exercícios quando fizer sentido");
    expect(e).toContain("Depois monte o material final.");
    expect(p).toContain("crie cada página");
    expect(p).toContain("os campos que a pessoa preenche e as instruções de uso");
    expect(t).toContain("os campos que a pessoa troca e as instruções de uso");
    expect(s).toContain("crie cada aba");
    expect(s).toContain("as fórmulas funcionando");
    for (const x of [e, p, t, s]) expect(x).toContain("O conteúdo ainda não está escrito");
    expect(p).toContain("O que já está definido acima, mantenha.");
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
    expect(texto).toContain("Não invente fatos sobre mim, casos, depoimentos, números, estatísticas nem resultados. Se faltar um dado desses, me pergunte antes de escrever.");
    expect(texto).toContain("Em tema de saúde, dinheiro ou lei, evite afirmação sem fonte e me diga na conversa o que eu preciso revisar.");
    expect(texto).not.toContain("sinalize, no próprio texto");
    expect(texto).toContain("- Não diga que eu testei, uso ou aplico algo se eu não contei isso. Na página sobre mim, use só o que está neste texto.");
    expect(texto).toContain("- Não deixe recado para mim dentro do PDF. O que eu precisar revisar ou completar, me diga na conversa. Se faltar meu @ ou contato, pergunte antes; se eu não quiser informar, tire essa parte.");
  });
  it("todo prompt leva as regras fixas de escrita e de entrega, com a página apertada dividida em duas", () => {
    for (const c of [BLOCO_EBOOK, BLOCO_PLANNER, BLOCO_TEMPLATE, BLOCO_PLANILHA]) {
      const texto = montar(c);
      expect(texto).toContain("Português brasileiro");
      expect(texto).toContain("amiga acolhedora");
      expect(texto).toContain('Trate a leitora por "você", no feminino');
      expect(texto).toContain('Nunca chame a leitora de "mãe" como vocativo');
      expect(texto).toContain("No nome do produto e na descrição do público a palavra pode aparecer.");
      expect(texto).toContain("Sem promessa de faturamento, de prazo ou de resultado garantido");
      expect(texto).toContain("Não use travessão longo");
      expect(texto).toContain("conferência visual de todas as páginas");
      expect(texto).toContain("encostar no rodapé nem sair da margem");
      expect(texto).toContain("- Se alguma página ficar apertada, divida em duas em vez de diminuir a letra.");
      expect(texto).toContain("capa separada, em imagem");
      expect(texto).not.toMatch(/[—–]/);
    }
  });
  it("sem cores da Alice nem da conversa: entra o padrão provisório, com a função de cada cor e o aviso", () => {
    const texto = montar(BLOCO_EBOOK);
    for (const cor of ["#7A2E43", "#4F1D2C", "#FBF6F3", "#C98B86", "#B8925A", "#3D2A2E"]) expect(texto).toContain(cor);
    expect(texto).toContain(IDENTIDADE_PADRAO);
    expect(IDENTIDADE_PADRAO).toContain("vinho #7A2E43 como cor principal");
    expect(IDENTIDADE_PADRAO).toContain("marfim #FBF6F3 como fundo");
    expect(IDENTIDADE_PADRAO).toContain("dourado #B8925A só nos detalhes");
    expect(IDENTIDADE_PADRAO).toContain("Cormorant Garamond nos títulos, Montserrat no texto");
    expect(texto).toMatch(/provisóri/i);
  });
  it("com cores definidas (da Alice ou ditas na conversa), o padrão provisório não entra", () => {
    const texto = montar(BLOCO_PLANNER);
    expect(texto).toContain("verde sálvia #8FA998 como cor principal");
    expect(texto).not.toContain("#7A2E43");
    expect(texto).not.toMatch(/provisóri/i);
    const semCodigo = montar("TÍTULO: X\nCORES: verde claro como principal, branco no fundo\nLISTA:\n1. A\n2. B");
    expect(semCodigo).toContain("- Cores: verde claro como principal, branco no fundo");
    expect(semCodigo).toContain("- Fontes: escolha no máximo duas");
    expect(semCodigo).not.toContain("#7A2E43");
  });
  it("no máximo duas fontes", () => {
    const b = lerBriefing("TÍTULO: X\nCORES: azul #112233 como principal\nFONTES:\n- Playfair Display nos títulos\n- Lato no texto\n- Pacifico nos destaques\nLISTA:\n1. A\n2. B")!;
    expect(b.fontes).toBe("Playfair Display nos títulos, Lato no texto");
    expect(lerBriefing("TÍTULO: X\nFONTES: Playfair; Lato; Pacifico; Roboto\nLISTA:\n1. A\n2. B")!.fontes).toBe("Playfair, Lato");
  });
  it("o briefing é curto: os exemplos ficam dentro da meta de palavras", () => {
    for (const c of [BLOCO_EBOOK, BLOCO_PLANNER, BLOCO_TEMPLATE, BLOCO_PLANILHA]) expect(contarPalavras(montar(c))).toBeLessThanOrEqual(PONTE_META_PALAVRAS);
  });
  it("troca travessão por vírgula ou hífen", () => {
    expect(semTravessao("Rotina — sem culpa. 3–5 itens—ok")).toBe("Rotina, sem culpa. 3-5 itens-ok");
    expect(montar("TIPO: e-book\nTÍTULO: Rotina — sem culpa\nLISTA:\n1. A\n2. B")).toContain('O produto se chama "Rotina, sem culpa".');
  });
});

describe("fechamento da resposta", () => {
  it("briefing válido vira prompt-ponte sem pedir de novo", async () => {
    const pedirDeNovo = vi.fn();
    const r = await concluirPonte({ raw: RESPOSTA, pedirDeNovo });
    expect(pedirDeNovo).not.toHaveBeenCalled();
    expect(r.ponte?.tipo).toBe("planner");
    expect(r.ponte?.texto).toContain('O produto se chama "Rotina Leve');
    expect(r.visivel).not.toMatch(/PROMPT-PONTE|Rotina Leve/);
    expect(r.acrescimo).toBe("");
  });
  it("aluna que chegou com tudo decidido e aprovou: vale mesmo na primeira resposta, com a frase do sistema antes do cartão", async () => {
    const r = await concluirPonte({ raw: bloco(BLOCO_PLANNER), pedirDeNovo: vi.fn() });
    expect(r.ponte?.tipo).toBe("planner");
    expect(r.visivel).toBe(FRASE_PLANNER);
    expect(r.acrescimo).toBe(FRASE_PLANNER);
  });
  it("sem o campo NOME, entra o primeiro nome do cadastro", async () => {
    const r = await concluirPonte({ raw: bloco(BLOCO_PLANILHA), nomeAluna: "juliana karas", pedirDeNovo: vi.fn() });
    expect(r.ponte?.texto.startsWith("Oi! Sou a Juliana e quero que você crie para mim uma planilha completa")).toBe(true);
    expect(r.visivel).toContain("Sua planilha está desenhada, Juliana.");
    const comNome = await concluirPonte({ raw: bloco(BLOCO_PLANNER), nomeAluna: "juliana karas", pedirDeNovo: vi.fn() });
    expect(comNome.ponte?.texto.startsWith("Oi! Sou a Marina,")).toBe(true);
  });
  it.each([
    ["cortado", `Aqui vai.\n[PROMPT-PONTE]\n${BLOCO_PLANNER.slice(0, 200)}`],
    ["fora do formato", `Aqui vai.\n${bloco("Um texto corrido sobre o planner, sem campos.")}`],
  ])("bloco %s: gera de novo uma vez e usa o segundo", async (_n, raw) => {
    const pedirDeNovo = vi.fn().mockResolvedValue(bloco(BLOCO_PLANNER));
    const r = await concluirPonte({ raw, pedirDeNovo });
    expect(pedirDeNovo).toHaveBeenCalledTimes(1);
    expect(pedirDeNovo).toHaveBeenCalledWith("Aqui vai.");
    expect(r.tentouDeNovo).toBe(true);
    expect(r.ponte?.texto).toContain("12. Revisão da semana");
    expect(r.visivel).toBe("Aqui vai.");
  });
  it.each([
    ["cortado de novo", () => Promise.resolve(`[PROMPT-PONTE]\n${BLOCO_PLANNER.slice(0, 200)}`)],
    ["erro da IA", () => Promise.reject(new Error("529"))],
  ])("segunda tentativa falha (%s): segue a entrega direta, sem erro e sem salvar", async (_n, impl) => {
    const pedirDeNovo = vi.fn(impl);
    const r = await concluirPonte({ raw: `Aqui vai.\n[PROMPT-PONTE]\n${BLOCO_PLANNER.slice(0, 200)}`, pedirDeNovo });
    expect(pedirDeNovo).toHaveBeenCalledTimes(1);
    expect(r.ponte).toBeNull();
    expect(r.visivel).toBe(`Aqui vai.\n\n${PONTE_FRASE_DIRETA}`);
    expect(r.acrescimo).toBe(`\n\n${PONTE_FRASE_DIRETA}`);
  });
  it("sem bloco, nada muda na resposta", async () => {
    const pedirDeNovo = vi.fn();
    const r = await concluirPonte({ raw: "Proponho este título. Aprova?", pedirDeNovo });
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
