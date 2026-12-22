import { describe, expect, it } from "vitest";
import { createHash } from "node:crypto";
import {
  enterEnvia, entregaPronta, ETAPA_PRONTA, lerFormato, melhoriasAtivas, melhoriasModo, MIN_RESPOSTAS_CONCLUIR, mostraConcluirDiscreto,
  mostraEbook, proximaEtapa, rotuloConcluir, temEtapaPronta, veSofiaNovaComoTeste,
} from "../../supabase/functions/_shared/melhorias";
import {
  aberturaFixa, aberturaValida, ABERTURAS_FIXAS, aplicarTrocas, AYA_PESQUISA_PROMPT, AYA_SEM_BUSCA_NOTA, contextoDasEtapas, conversaParaResumo,
  LINHA_NAO_CONCLUIDA, pedidoDeAbertura, pedidoDeResumo, pedidoDeResumoDeSempre, promptDaConta, resumoFinal, TROCAS,
} from "../../supabase/functions/_shared/melhorias-prompts";
import {
  BUSCA_MAX_POR_RESPOSTA, chaveDoLink, ColetorDeBusca, conferirLinks, ferramentaDeBusca, linksDaConversa, listaDeFontes, SEM_FONTE, STATUS_PREFIXO,
} from "../../supabase/functions/_shared/aya-busca";
import { etapasParaResumir } from "../../supabase/functions/_shared/resumos-parciais";
import { REGRAS_GERAIS, SYSTEM_PROMPTS } from "../../supabase/functions/chat/prompts";
import { AGENT_WELCOMES } from "../../supabase/functions/_shared/agent-welcomes";
import { contaDeTestePonte } from "../../supabase/functions/_shared/ponte-teste";
import { sofiaNovaAtiva } from "../../supabase/functions/_shared/sofia-diag";
import { SOFIA_TRILHAS } from "../../supabase/functions/_shared/sofia-score";
import { historicoSemPonte } from "../../supabase/functions/_shared/prompt-ponte";
import { TagStreamFilter } from "../../supabase/functions/_shared/sofia";
import { stripInternalMarkers } from "@/lib/messageText";
import { isTrailAgent } from "../../supabase/functions/_shared/trilhas";

const hash = (o: Record<string, string>) =>
  createHash("sha256").update(JSON.stringify(Object.keys(o).sort().map((k) => [k, o[k]]))).digest("hex");
// Texto dos prompts e das aberturas como estavam antes do pacote de melhorias (22/12/2026).
const PROMPTS_DE_HOJE = "8e3649d0fb4793e77ff22c040a22c01a36b8fe980d8ce4fb3c55b529885af0f3";
const ABERTURAS_DE_HOJE = "90b94472d4c63f1570f9bad4f3d6e982a33062f6ca2f9aab59128c5d43bd23f8";
const ROBOS = Object.keys(SYSTEM_PROMPTS);
// Só as correções do texto do robô, sem as regras novas do fim (que citam [nome] como exemplo do que não mostrar).
const corrigido = (id: string) => aplicarTrocas(id, SYSTEM_PROMPTS[id]);
const comPacote = (id: string) => promptDaConta(id, SYSTEM_PROMPTS[id], REGRAS_GERAIS, { on: true, trilha: isTrailAgent(id) });

describe("quem recebe o pacote de melhorias", () => {
  it("começa em teste: administradora ou conta da lista conferida no servidor", () => {
    expect(melhoriasModo(undefined)).toBe("teste");
    expect(melhoriasAtivas(undefined, true)).toBe(true);
    expect(melhoriasAtivas("teste", false, contaDeTestePonte("juskaras@hotmail.com"))).toBe(true);
    expect(melhoriasAtivas("teste", false, contaDeTestePonte("outra@exemplo.com"))).toBe(false);
    expect(melhoriasAtivas("teste", false)).toBe(false);
  });
  it("off desliga para todo mundo, todas liga para todas, valor estranho desliga", () => {
    expect(melhoriasAtivas("off", true, true)).toBe(false);
    expect(melhoriasAtivas("todas", false, false)).toBe(true);
    expect(melhoriasModo("sim")).toBe("off");
    expect(melhoriasAtivas("sim", true, true)).toBe(false);
  });
  it("Sofia nova: a conta de teste entra, as outras alunas não, e as trilhas novas seguem desligadas", () => {
    const ve = (admin: boolean, teste: boolean, chave?: string) => sofiaNovaAtiva(undefined, veSofiaNovaComoTeste(chave, admin, teste));
    expect(ve(true, false)).toBe(true);
    expect(ve(false, true)).toBe(true);
    expect(ve(false, false)).toBe(false);
    expect(ve(false, true, "off")).toBe(false);
    expect(SOFIA_TRILHAS.servicos_ia.ativa).toBe(false);
    expect(SOFIA_TRILHAS.meu_negocio_digital.ativa).toBe(false);
  });
  it("os textos do pacote ficam só no servidor: nenhum arquivo da tela os importa", () => {
    const arquivos = Object.entries(import.meta.glob("/src/**/*.{ts,tsx}", { query: "?raw", import: "default", eager: true }) as Record<string, string>)
      .filter(([caminho]) => !caminho.startsWith("/src/test/"));
    expect(arquivos.length).toBeGreaterThan(20);
    for (const [caminho, texto] of arquivos) {
      for (const proibido of ["melhorias-prompts", "chat/prompts", "aya-busca", "resumos-parciais", "aya-fechamento", "talia-db", "trilha-defs"]) expect(texto.includes(proibido), caminho).toBe(false);
    }
    const daTela = Object.values(import.meta.glob("/supabase/functions/_shared/melhorias.ts", { query: "?raw", import: "default", eager: true }) as Record<string, string>)[0];
    expect(/from\s+["']/.test(daTela)).toBe(false);
  });
});

describe("aluna fora da lista: tudo como hoje", () => {
  it("os prompts de hoje não mudaram de texto", () => {
    expect(ROBOS.length).toBe(28);
    expect(hash(SYSTEM_PROMPTS)).toBe(PROMPTS_DE_HOJE);
  });
  it("com o pacote desligado para a conta, cada robô recebe exatamente o prompt de hoje", () => {
    for (const id of ROBOS) {
      expect(promptDaConta(id, SYSTEM_PROMPTS[id], REGRAS_GERAIS, { on: false, trilha: true }), id).toBe(SYSTEM_PROMPTS[id]);
    }
  });
  it("as aberturas de hoje não mudaram de texto, e a Aya de hoje segue igual", () => {
    expect(hash(AGENT_WELCOMES)).toBe(ABERTURAS_DE_HOJE);
    expect(AGENT_WELCOMES.aya).toContain("Eu não tenho acesso à internet aqui");
  });
  it("o resumo de hoje segue com o mesmo pedido, só com as respostas do robô", () => {
    expect(pedidoDeResumoDeSempre("CLARA", "resposta 1\n\nresposta 2")).toBe(
      'Você é um assistente de síntese. Abaixo está a conversa que o agente "CLARA" teve com uma aluna. Crie um resumo estruturado em tópicos com os principais outputs e decisões tomadas. Este resumo será usado como contexto por outros agentes. Seja objetivo e preciso.\n\nCONVERSA:\nresposta 1\n\nresposta 2\n\nRESUMO ESTRUTURADO:',
    );
  });
});

describe("nome da aluna e colchetes", () => {
  it("cada correção acha, uma única vez, o trecho de hoje no prompt do robô", () => {
    for (const [id, trocas] of Object.entries(TROCAS)) {
      for (const [hoje] of trocas) expect(SYSTEM_PROMPTS[id].split(hoje).length - 1, `${id}: ${hoje.slice(0, 50)}`).toBe(1);
      expect(aplicarTrocas(id, SYSTEM_PROMPTS[id])).not.toBe(SYSTEM_PROMPTS[id]);
    }
  });
  it("os moldes que vazavam saem dos prompts", () => {
    expect(corrigido("clara")).not.toContain("[nome]");
    expect(corrigido("clara")).toContain('sem nome no contexto, comece só com "Pronto."');
    for (const m of ["[X]", "[N] vendas", "[meta que ela disser]"]) expect(corrigido("talia")).not.toContain(m);
    expect(corrigido("alice")).not.toContain("[nome do negócio]");
    for (const m of ["[quem]", "[resultado]", "[prática]"]) expect(corrigido("kaia")).not.toContain(m);
    for (const id of ["lira", "noa"]) expect(corrigido(id)).not.toContain("[problema único]");
    expect(corrigido("nina")).not.toContain("[o problema]");
    expect(corrigido("malu")).not.toContain("[título ou tema]");
    expect(corrigido("liora")).not.toContain("[X] publicações");
    expect(corrigido("sofia")).not.toContain("pergunta [n]");
    expect(corrigido("nara")).toContain("nunca aparecem na sua resposta");
  });
  it("Bill usa o contexto que recebe de verdade, sem variáveis que não existem", () => {
    for (const v of ["PUBLICO_ALVO", "DOR_RESOLVIDA", "PROMESSA_DO_PRODUTO", "TEMPO_DISPONIVEL"]) expect(comPacote("bill")).not.toContain(v);
    expect(comPacote("bill")).toContain("resumos das etapas anteriores");
  });
  it("as marcações de propósito continuam: Lira e Noa, Eron e os modelos da Vera", () => {
    for (const id of ["lira", "noa"]) {
      expect(comPacote(id)).toContain("[ESPAÇO PARA O SEU CASO");
      expect(comPacote(id)).toContain("[REVISÃO DA AUTORA");
    }
    for (const id of ["eron", "vera"]) expect(comPacote(id).startsWith(SYSTEM_PROMPTS[id])).toBe(true);
  });
  it("todos os robôs recebem a regra do nome e de nunca mostrar molde; só os das trilhas recebem a das etapas", () => {
    for (const id of ROBOS) {
      expect(comPacote(id), id).toContain("NOME DA ALUNA E COLCHETES");
      expect(comPacote(id).includes("SINAL DE ENTREGA CONCLUÍDA"), id).toBe(isTrailAgent(id));
    }
    expect(isTrailAgent("sofia")).toBe(false);
    expect(isTrailAgent("serena")).toBe(false);
  });
  it("nenhum texto novo usa travessão", () => {
    for (const id of ROBOS) expect(comPacote(id).slice(SYSTEM_PROMPTS[id].length).includes("\u2014"), id).toBe(false);
    expect(AYA_PESQUISA_PROMPT.includes("\u2014")).toBe(false);
  });
});

describe("prazo de produção", () => {
  it("Clara não fala mais em semanas ou meses para produzir", () => {
    const p = comPacote("clara");
    expect(p).not.toContain("em semanas, não em meses");
    expect(p).not.toContain("coloca no mundo em semanas");
    expect(p).not.toContain("30 a 60 minutos por dia");
    expect(p).toContain("Fale de tamanho, nunca de prazo");
  });
  it("Talia não pergunta tempo de produção e explica que a Lira monta com IA, sem prometer rapidez", () => {
    const p = comPacote("talia");
    expect(p).not.toContain("Se faltar saber quanto tempo por semana ela tem pra produzir, pergunte.");
    expect(p).toContain("Não pergunte em quantas semanas ela vai criar o produto");
    expect(p).toContain("a Lira ajuda a montar o material com IA");
    expect(p).toContain("sem prometer minutos, rapidez nem facilidade");
  });
  it("Noa pergunta a rotina só para a gravação, sem prazo em semanas", () => {
    const p = comPacote("noa");
    expect(p).not.toContain("no máximo 6 semanas");
    expect(p).not.toContain("em quantas semanas fica gravado");
    expect(p).not.toContain("grava a aula 1 essa semana");
    expect(p).toContain("Não imponha prazo em semanas");
    expect(ABERTURAS_FIXAS.noa).not.toMatch(/horas por semana/);
  });
});

describe("Aya pesquisa de verdade", () => {
  it("o prompt novo não diz que está sem internet nem manda a aluna pesquisar", () => {
    const p = comPacote("aya");
    expect(p.startsWith(AYA_PESQUISA_PROMPT)).toBe(true);
    expect(p).not.toContain("Você NÃO tem acesso à internet");
    expect(p).not.toContain("cola aqui o que achou");
    expect(p).not.toMatch(/Missão \d/);
    expect(p).toContain("quem pesquisa é VOCÊ");
    expect(p).toContain("Nunca peça que a aluna pesquise");
    for (const regra of ["NUNCA dê nota, score ou pontuação", "NUNCA bajule", "quem decide é a aluna", "não encontrei"]) expect(p).toContain(regra);
    expect(p).toContain(REGRAS_GERAIS);
    expect(aberturaFixa("aya", AGENT_WELCOMES)).not.toMatch(/internet/i);
  });
  it("Talia usa os preços com link da Aya e não inventa faixa", () => {
    const p = comPacote("talia");
    expect(p).not.toContain("Você não tem acesso à internet aqui");
    expect(p).toContain("Use os preços que a Aya encontrou, cada um com o link");
    expect(p).toContain("Sugira voltar à Aya");
    expect(p).toContain("Nunca invente faixa");
  });
  it("pede a busca direta, com até 3 usos por resposta e localizada no Brasil", () => {
    expect(ferramentaDeBusca()).toEqual({
      type: "web_search_20250305", name: "web_search", max_uses: 3,
      user_location: { type: "approximate", country: "BR", timezone: "America/Sao_Paulo" },
    });
    expect(BUSCA_MAX_POR_RESPOSTA).toBe(3);
    expect(ferramentaDeBusca(0).max_uses).toBe(1);
    expect(ferramentaDeBusca(9).max_uses).toBe(3);
  });
  const RESPOSTA_DA_API = [
    { type: "server_tool_use", id: "s1", name: "web_search", input: { query: "planner filhote" } },
    { type: "web_search_tool_result", tool_use_id: "s1", content: [
      { type: "web_search_result", url: "https://exemplo.com.br/planner/", title: "Planner do Filhote" },
      { type: "web_search_result", url: "https://loja.exemplo.com/curso?utm_source=x", title: "Curso" },
    ] },
    { type: "server_tool_use", id: "s2", name: "web_search", input: { query: "reclamações" } },
    { type: "web_search_tool_result", tool_use_id: "s2", content: { type: "web_search_tool_result_error", error_code: "max_uses_exceeded" } },
    { type: "text", text: "Achei.", citations: [{ type: "web_search_result_location", url: "https://loja.exemplo.com/curso?utm_source=x", title: "Curso" }] },
  ];
  it("conta as buscas, guarda os resultados, as citações e os erros que vêm dentro da resposta", () => {
    const b = new ColetorDeBusca();
    b.ler(RESPOSTA_DA_API);
    expect(b.buscas).toBe(2);
    expect(b.erros).toEqual(["max_uses_exceeded"]);
    expect(b.falhou).toBe(false);
    expect(b.conhece("https://www.exemplo.com.br/planner")).toBe(true);
    expect(b.conhece("https://inventado.com/")).toBe(false);
    const fontes = b.fontes("Veja o [Planner do Filhote](https://exemplo.com.br/planner/).");
    expect(fontes.map((f) => f.url)).toEqual(["https://exemplo.com.br/planner/", "https://loja.exemplo.com/curso?utm_source=x"]);
    expect(listaDeFontes(fontes)).toBe("\n\n**Fontes**\n- [Planner do Filhote](https://exemplo.com.br/planner/)\n- [Curso](https://loja.exemplo.com/curso?utm_source=x)");
    expect(listaDeFontes([])).toBe("");
  });
  it("quando todas as buscas falham, sabe que falhou", () => {
    const b = new ColetorDeBusca();
    b.ler([RESPOSTA_DA_API[2], RESPOSTA_DA_API[3]]);
    expect(b.falhou).toBe(true);
    expect(b.fontes("nada")).toEqual([]);
  });
  it("link que não veio da busca nem da conversa perde o endereço", () => {
    const b = new ColetorDeBusca();
    b.ler(RESPOSTA_DA_API);
    const daConversa = linksDaConversa([{ content: "achei esse: https://minha-indicacao.com/pagina." }]);
    const ok = (u: string) => b.conhece(u) || daConversa.has(chaveDoLink(u));
    const r = conferirLinks(
      "Tem o [Planner](https://exemplo.com.br/planner/), o [Outro](https://inventado.com/x), o que você trouxe (https://minha-indicacao.com/pagina) e https://tambem-inventado.com/y.",
      ok,
    );
    expect(r.removidos).toBe(2);
    expect(r.texto).toBe(`Tem o [Planner](https://exemplo.com.br/planner/), o Outro ${SEM_FONTE}, o que você trouxe (https://minha-indicacao.com/pagina) e ${SEM_FONTE}.`);
    expect(conferirLinks("Sem link nenhum.", ok)).toEqual({ texto: "Sem link nenhum.", removidos: 0 });
  });
  it("na reserva (Gemini) a Aya é avisada: diz que a pesquisa não funcionou e não inventa nem manda pesquisar", () => {
    expect(AYA_SEM_BUSCA_NOTA).toContain("SEM a ferramenta de busca");
    expect(AYA_SEM_BUSCA_NOTA).toContain("a pesquisa não funcionou agora");
    expect(AYA_SEM_BUSCA_NOTA).toContain("não peça que ela pesquise por conta própria");
  });
  it("o aviso de busca em andamento nunca se confunde com texto da resposta", () => {
    expect(STATUS_PREFIXO.startsWith("\u0000")).toBe(true);
  });
});

describe("abertura com contexto", () => {
  it("pede confirmação do que já foi decidido e proíbe perguntar de novo", () => {
    const p = pedidoDeAbertura("talia", AGENT_WELCOMES.talia);
    expect(p).toContain('"Vi que você vai criar X para Y"');
    expect(p).toContain("Nunca pergunte o que o contexto já responde");
    expect(p).toContain(AGENT_WELCOMES.talia);
    expect(pedidoDeAbertura("aya", "x")).toContain("ainda não pesquisa");
    expect(p).not.toContain("ainda não pesquisa");
  });
  it("sem contexto ou com falha, entra a abertura fixa: a de sempre, menos Aya, Noa e Alice", () => {
    for (const id of Object.keys(AGENT_WELCOMES)) {
      expect(aberturaFixa(id, AGENT_WELCOMES), id).toBe(["aya", "noa", "alice"].includes(id) ? ABERTURAS_FIXAS[id] : AGENT_WELCOMES[id]);
    }
  });
  it("texto gerado só vale se for curto e limpo", () => {
    const boa = "Oi, Marina, eu sou a Talia. Vi que você vai criar um planner de rotina para mães de crianças pequenas. **Você já pensou em preço?**";
    expect(aberturaValida(boa)).toBe(boa);
    expect(aberturaValida(`${boa}\n\n${ETAPA_PRONTA}`)).toBe(boa);
    expect(aberturaValida("Oi, [nome], eu sou a Talia. Vi que você vai criar um planner. **Qual o preço?**")).toBeNull();
    expect(aberturaValida("Oi {nome}, eu sou a Talia e vi que você vai criar um planner bem bonito.")).toBeNull();
    expect(aberturaValida("curta")).toBeNull();
    expect(aberturaValida("x".repeat(1600))).toBeNull();
    expect(aberturaValida(null)).toBeNull();
    expect(aberturaValida(`${boa} \u2014 vamos lá`)).toBeNull();
  });
});

describe("resumo da etapa", () => {
  const conversa = [
    { role: "assistant", content: "Oi, eu sou a Clara. **Qual é o seu caso?**" },
    { role: "user", content: "Quero vender um planner de rotina para mães." },
    { role: "assistant", content: `Fechado.\n\n${ETAPA_PRONTA}` },
    { role: "system", content: "ignorar" },
  ];
  it("lê a conversa inteira, com as respostas da aluna, sem os sinais internos", () => {
    const t = conversaParaResumo(conversa, "Clara", historicoSemPonte);
    expect(t).toContain("ALUNA: Quero vender um planner de rotina para mães.");
    expect(t).toContain("CLARA: Oi, eu sou a Clara.");
    expect(t).not.toContain("ETAPA_PRONTA");
    expect(t).not.toContain("ignorar");
  });
  it("separa o que a aluna decidiu do que ficou em aberto e leva as fontes com link", () => {
    const p = pedidoDeResumo("Aya", "ALUNA: oi", false);
    for (const s of ["DECIDIDO PELA ALUNA:", "EM ABERTO:", "FONTES (com link):", "Sugestão da especialista que a aluna não confirmou não é decisão", "Nunca altere, encurte ou invente um link", "Não registre prazo de produção"]) expect(p).toContain(s);
    expect(p).not.toContain("saiu desta etapa sem concluir");
    expect(pedidoDeResumo("Aya", "ALUNA: oi", true)).toContain("saiu desta etapa sem concluir");
  });
  it("etapa não concluída fica marcada no resumo e no contexto das próximas", () => {
    expect(resumoFinal(" texto ", false)).toBe("texto");
    expect(resumoFinal("texto", true)).toBe(`${LINHA_NAO_CONCLUIDA}\n\ntexto`);
    const ctx = contextoDasEtapas([{ agent_id: "clara", summary: "A", is_partial: false }, { agent_id: "aya", summary: "B", is_partial: true }]);
    expect(ctx).toContain("[Clara]\nA");
    expect(ctx).toContain("[Aya] (ETAPA NÃO CONCLUÍDA");
    expect(contextoDasEtapas([])).toBe("");
  });
  it("resumo parcial: só para conversa com fala da aluna, de etapa não concluída, e só quando há mensagem nova", () => {
    const conversas = [
      { agent_id: "clara", temFalaDaAluna: true, ultimaMensagem: "2026-12-22T10:00:00Z" },
      { agent_id: "aya", temFalaDaAluna: true, ultimaMensagem: "2026-12-22T11:00:00Z" },
      { agent_id: "talia", temFalaDaAluna: true, ultimaMensagem: "2026-12-22T12:00:00Z" },
      { agent_id: "alice", temFalaDaAluna: false, ultimaMensagem: "2026-12-22T12:00:00Z" },
      { agent_id: "lira", temFalaDaAluna: true, ultimaMensagem: "2026-12-22T13:00:00Z" },
      { agent_id: "serena", temFalaDaAluna: true, ultimaMensagem: "2026-12-22T13:00:00Z" },
    ];
    const resumos = [
      { agent_id: "clara", is_partial: false, covers_until: null }, // concluída: não refaz
      { agent_id: "aya", is_partial: true, covers_until: "2026-12-22T11:00:00Z" }, // parcial em dia
      { agent_id: "talia", is_partial: true, covers_until: "2026-12-22T11:30:00Z" }, // parcial com mensagem nova
    ];
    expect(etapasParaResumir({ agenteAtual: "noa", conversas, resumos })).toEqual(["talia", "lira"]);
    expect(etapasParaResumir({ agenteAtual: "lira", conversas, resumos })).toEqual(["talia"]);
  });
});

describe("sinais internos", () => {
  it("o sinal de entrega e o do formato nunca aparecem na tela", () => {
    const t = `Seu formato e seu preço estão definidos.\n\n[[FORMATO:lira]]\n${ETAPA_PRONTA}`;
    expect(temEtapaPronta(t)).toBe(true);
    expect(lerFormato(t)).toBe("lira");
    expect(stripInternalMarkers(t)).toBe("Seu formato e seu preço estão definidos.");
    const f = new TagStreamFilter();
    const tela = ["Pronto.\n\n[", "[ETAPA_", "PRONTA]", "]"].map((c) => f.push(c)).join("") + f.flush();
    expect(tela).toBe("Pronto.\n\n");
  });
  it("só os três formatos valem, e vale o último", () => {
    expect(lerFormato("[[FORMATO:admin]]")).toBeNull();
    expect(lerFormato("[[FORMATO:noa]] depois mudou [[ FORMATO : Eron ]]")).toBe("eron");
    expect(lerFormato(null)).toBeNull();
    expect(temEtapaPronta("etapa pronta")).toBe(false);
  });
});

describe("botões", () => {
  const PP = [["aya"], ["talia"], ["alice"], ["lira", "noa", "eron"], ["kaia"]];
  it("concluir e seguir abre a próxima etapa", () => {
    expect(proximaEtapa(PP, "aya", null)).toEqual({ tipo: "robo", agentId: "talia" });
    expect(rotuloConcluir({ tipo: "robo", agentId: "talia" }, "Talia")).toBe("Concluir e seguir para a Talia");
    expect(rotuloConcluir({ tipo: "robo", agentId: "eron" }, "Eron")).toBe("Concluir e seguir para o Eron");
  });
  it("na escolha de formato, só abre direto o que a Talia fechou e que não está bloqueado", () => {
    expect(proximaEtapa(PP, "alice", "noa")).toEqual({ tipo: "robo", agentId: "noa" });
    expect(proximaEtapa(PP, "alice", null)).toEqual({ tipo: "escolha" });
    expect(proximaEtapa(PP, "alice", "kaia")).toEqual({ tipo: "escolha" });
    expect(proximaEtapa(PP, "alice", "noa", new Set(["lira"]))).toEqual({ tipo: "escolha" });
    expect(rotuloConcluir({ tipo: "escolha" })).toBe("Concluir e escolher o próximo passo");
  });
  it("no último robô, conclui a trilha", () => {
    expect(proximaEtapa(PP, "kaia", null)).toEqual({ tipo: "fim" });
    expect(rotuloConcluir({ tipo: "fim" })).toBe("Concluir minha trilha");
    expect(proximaEtapa(PP, "lira", null)).toEqual({ tipo: "robo", agentId: "kaia" });
  });
  const aluna = (n: number) => Array.from({ length: n }, () => ({ role: "user", content: "oi" }));
  it("o botão grande só aparece com a entrega terminada; na Lira, também com o prompt-ponte gerado", () => {
    expect(entregaPronta([{ role: "assistant", content: "oi" }, ...aluna(5)])).toBe(false);
    expect(entregaPronta([{ role: "assistant", content: "fim", pronta: true }])).toBe(true);
    expect(entregaPronta([{ role: "assistant", content: "cartão", ponteId: "abc" }])).toBe(true);
  });
  it("o Concluir discreto aparece depois de algumas respostas, para ninguém ficar presa", () => {
    expect(MIN_RESPOSTAS_CONCLUIR).toBe(3);
    expect(mostraConcluirDiscreto(aluna(1))).toBe(false);
    expect(mostraConcluirDiscreto(aluna(2))).toBe(false);
    expect(mostraConcluirDiscreto(aluna(3))).toBe(true);
    expect(mostraConcluirDiscreto([{ role: "assistant", content: "fim", pronta: true }, ...aluna(1)])).toBe(true);
  });
  it("Baixar meu e-book: só depois de Prefiro receber aqui dentro, com o material escrito, e só para e-book", () => {
    const base = { temPonte: true, tipo: "ebook", pediuAqui: true, respostasDepois: 3, respostas: 9, pronta: true, minimo: 3 };
    expect(mostraEbook(base)).toBe(true);
    expect(mostraEbook({ ...base, pediuAqui: false })).toBe(false);
    expect(mostraEbook({ ...base, respostasDepois: 2 })).toBe(false);
    for (const tipo of ["planner", "planilha", "template", null]) expect(mostraEbook({ ...base, tipo })).toBe(false);
    // conversa sem prompt-ponte (entrega direta): vale o sinal de material escrito
    expect(mostraEbook({ ...base, temPonte: false, tipo: null, pediuAqui: false, respostasDepois: 0, pronta: false })).toBe(false);
    expect(mostraEbook({ ...base, temPonte: false, tipo: null, pediuAqui: false, respostasDepois: 0, pronta: true })).toBe(true);
  });
});

describe("teclado", () => {
  it("no celular (toque) Enter pula linha e só o botão envia", () => {
    expect(enterEnvia({ key: "Enter", shiftKey: false }, true)).toBe(false);
    expect(enterEnvia({ key: "Enter", shiftKey: true }, true)).toBe(false);
  });
  it("no computador Enter envia e Shift+Enter pula linha", () => {
    expect(enterEnvia({ key: "Enter", shiftKey: false }, false)).toBe(true);
    expect(enterEnvia({ key: "Enter", shiftKey: true }, false)).toBe(false);
    expect(enterEnvia({ key: "a", shiftKey: false }, false)).toBe(false);
    expect(enterEnvia({ key: "Enter", shiftKey: false, isComposing: true }, false)).toBe(false);
  });
});
