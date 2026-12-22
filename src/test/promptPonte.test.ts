import { describe, expect, it, vi } from "vitest";
import {
  concluirPonte, extrairPonte, historicoSemPonte, IDENTIDADE_PADRAO, montarPromptPonte, ponteAgentes, ponteAtiva,
  ponteDaMensagem, ponteMarca, ponteModo, PonteStreamFilter, PONTE_FRASE_DIRETA, PONTE_FRASE_PRONTA, PONTE_INSTRUCOES,
  PONTE_NOTA_HISTORICO, semTravessao, tipoEntrega,
} from "../../supabase/functions/_shared/prompt-ponte";
import { CORPO_PLANNER } from "./pontePlanner";

const ID = "3f2b1c9e-8a47-4d21-9b6e-0c5d7e1f2a34";
const RESPOSTA = `Sua checagem final fechou sem pendência.\n\n[PROMPT-PONTE]\n${CORPO_PLANNER}\n[/PROMPT-PONTE]\n\nSeu produto existe. Você pode clicar em Concluir esta etapa.`;

describe("quem vê o prompt-ponte", () => {
  it("começa em teste: só administradora, só na Lira", () => {
    expect(ponteModo(undefined)).toBe("teste");
    expect(ponteModo("")).toBe("teste");
    expect(ponteAtiva(undefined, true, "lira")).toBe(true);
    expect(ponteAtiva(undefined, false, "lira")).toBe(false);
    expect(ponteAtiva("teste", false, "lira")).toBe(false);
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
  it("as instruções do bloco não fazem parte do prompt das alunas (ficam num acréscimo separado)", () => {
    expect(PONTE_INSTRUCOES).toContain("[PROMPT-PONTE]");
    expect(PONTE_INSTRUCOES).toContain("Nunca antes, nunca no meio da conversa");
    expect(PONTE_INSTRUCOES).not.toMatch(/—/);
  });
});

describe("detecção do bloco", () => {
  it("bloco completo: tira os delimitadores e o texto do bloco da conversa", () => {
    const r = extrairPonte(RESPOSTA);
    expect(r.estado).toBe("completo");
    expect(r.corpo).toContain("Planner Semana Leve");
    expect(r.visivel).toBe("Sua checagem final fechou sem pendência.\n\nSeu produto existe. Você pode clicar em Concluir esta etapa.");
    expect(r.visivel).not.toMatch(/PROMPT-PONTE|Planner Semana Leve/);
  });
  it("aceita minúsculas, espaços e bloco de código em volta", () => {
    const r = extrairPonte(`Pronto.\n\`\`\`\n[ prompt-ponte ]\n${CORPO_PLANNER}\n[ / Prompt-Ponte ]\n\`\`\``);
    expect(r.estado).toBe("completo");
    expect(r.visivel).toBe("Pronto.");
  });
  it("bloco cortado (sem fechamento): não devolve texto do bloco", () => {
    const r = extrairPonte(`Aqui vai.\n\n[PROMPT-PONTE]\n${CORPO_PLANNER.slice(0, 900)}`);
    expect(r).toEqual({ estado: "cortado", visivel: "Aqui vai.", corpo: null });
  });
  it("resposta que termina no meio do delimitador também é bloco cortado", () => {
    expect(extrairPonte("Aqui vai.\n\n[PROMPT-PO")).toEqual({ estado: "cortado", visivel: "Aqui vai.", corpo: null });
  });
  it("bloco curto demais não vale como prompt", () => {
    expect(extrairPonte("Oi.\n[PROMPT-PONTE]\nmuito curto\n[/PROMPT-PONTE]").estado).toBe("cortado");
  });
  it("bloco ausente: a resposta passa igual", () => {
    const texto = "Capítulo 1 pronto. Use [ESPAÇO PARA O SEU CASO: sua história] e [PAUSA].\n\nPosso seguir?";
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
      expect(t).not.toMatch(/PROMPT|\[\/|Planner Semana Leve|TIPO:/);
      expect(t.endsWith("[")).toBe(false);
    }
    expect(tela.replace(/\n{3,}/g, "\n\n")).toBe("Sua checagem final fechou sem pendência.\n\nSeu produto existe. Você pode clicar em Concluir esta etapa.");
  });
  it("bloco cortado: a tela fica só com o texto de antes", () => {
    const { tela, telas } = transmitir(`Aqui vai.\n\n[PROMPT-PONTE]\n${CORPO_PLANNER.slice(0, 700)}`, 5);
    for (const t of telas) expect(t).not.toMatch(/PROMPT|Planner/);
    expect(tela.trim()).toBe("Aqui vai.");
  });
  it("colchetes comuns da Lira continuam aparecendo", () => {
    const texto = "Deixe [ESPAÇO PARA O SEU CASO: sua história] e [REVISÃO DA AUTORA: porção]. Fim [";
    expect(transmitir(texto, 1).tela).toBe(texto);
    expect(transmitir(texto, 4).tela).toBe(texto);
  });
});

describe("texto final do prompt", () => {
  const planner = () => {
    const t = tipoEntrega(extrairPonte(RESPOSTA).corpo!);
    return { tipo: t.tipo, texto: montarPromptPonte({ corpo: t.corpo, tipo: t.tipo, temIdentidade: false }) };
  };
  it("lê o tipo de entrega e tira a linha TIPO do texto", () => {
    expect(planner().tipo).toBe("planner");
    expect(planner().texto).not.toMatch(/^TIPO:/m);
    expect(tipoEntrega("TIPO: e-book\nabc").tipo).toBe("ebook");
    expect(tipoEntrega("**TIPO:** Planilha\nabc").tipo).toBe("planilha");
    expect(tipoEntrega("TIPO: template\nabc").tipo).toBe("template");
    expect(tipoEntrega("Você vai montar uma planilha de controle.").tipo).toBe("planilha");
    expect(tipoEntrega("sem pista nenhuma").tipo).toBe("ebook");
  });
  it("sem identidade visual definida: entra o padrão provisório, com o aviso", () => {
    const { texto } = planner();
    for (const cor of ["#7A2E43", "#4F1D2C", "#FBF6F3", "#C98B86", "#B8925A", "#3D2A2E"]) expect(texto).toContain(cor);
    expect(texto).toContain("Cormorant Garamond");
    expect(texto).toContain("Montserrat");
    expect(texto).toMatch(/provisóri/i);
    expect(texto).toContain(IDENTIDADE_PADRAO);
  });
  it("com a identidade da Alice no texto, o padrão provisório não entra", () => {
    const corpo = `${CORPO_PLANNER}\n\nIDENTIDADE VISUAL\nVerde #2F5D50, areia #F4EDE4. Fontes: Playfair Display e Lato.`;
    const texto = montarPromptPonte({ corpo, tipo: "planner", temIdentidade: true });
    expect(texto).toContain("#2F5D50");
    expect(texto).not.toContain("#7A2E43");
    expect(texto).not.toMatch(/PROVISÓRIA/);
  });
  it("identidade concluída mas sem cor em hexadecimal no texto: usa o padrão provisório", () => {
    expect(montarPromptPonte({ corpo: CORPO_PLANNER, tipo: "planner", temIdentidade: true })).toContain("#7A2E43");
  });
  it("todo prompt leva as regras fixas", () => {
    const { texto } = planner();
    expect(texto).toContain("Português brasileiro");
    expect(texto).toContain("amiga acolhedora");
    expect(texto).toContain('Trate a leitora por "você", no feminino');
    expect(texto).toContain('Nunca chame a leitora de "mãe" como vocativo');
    expect(texto).toContain("Sem promessa de faturamento, de prazo ou de resultado garantido");
    expect(texto).toContain("Não use travessão longo");
    expect(texto).toContain("conferência visual de todas as páginas");
    expect(texto).toContain("encostar no rodapé nem sair da margem");
    expect(texto).toContain("capa separada, em imagem");
    expect(texto).toContain("Pergunte para mim antes de inventar");
    expect(texto).not.toMatch(/[—–]/);
  });
  it("planilha pede o arquivo de planilha com as fórmulas, além do guia em PDF", () => {
    const texto = montarPromptPonte({ corpo: "x".repeat(400), tipo: "planilha", temIdentidade: false });
    expect(texto).toContain("arquivo de planilha, com as fórmulas funcionando, e também um guia de uso em PDF");
    expect(planner().texto).not.toContain("arquivo de planilha");
  });
  it("troca travessão por vírgula ou hífen", () => {
    expect(semTravessao("Rotina — sem culpa. 3–5 itens—ok")).toBe("Rotina, sem culpa. 3-5 itens-ok");
  });
});

describe("fechamento da resposta", () => {
  const base = { respostasAnteriores: 12, temIdentidade: false };
  it("bloco completo vira prompt-ponte sem pedir de novo", async () => {
    const pedirDeNovo = vi.fn();
    const r = await concluirPonte({ ...base, raw: RESPOSTA, pedirDeNovo });
    expect(pedirDeNovo).not.toHaveBeenCalled();
    expect(r.ponte?.tipo).toBe("planner");
    expect(r.ponte?.texto).toContain("Planner Semana Leve");
    expect(r.visivel).not.toMatch(/PROMPT-PONTE|Planner Semana Leve/);
    expect(r.acrescimo).toBe("");
  });
  it("só o bloco, sem frase nenhuma: a aluna recebe uma frase fixa", async () => {
    const r = await concluirPonte({ ...base, raw: `[PROMPT-PONTE]\n${CORPO_PLANNER}\n[/PROMPT-PONTE]`, pedirDeNovo: vi.fn() });
    expect(r.visivel).toBe(PONTE_FRASE_PRONTA);
    expect(r.acrescimo).toBe(PONTE_FRASE_PRONTA);
    expect(r.ponte).not.toBeNull();
  });
  it("bloco cortado: gera de novo uma vez e usa o segundo", async () => {
    const pedirDeNovo = vi.fn().mockResolvedValue(`[PROMPT-PONTE]\n${CORPO_PLANNER}\n[/PROMPT-PONTE]`);
    const r = await concluirPonte({ ...base, raw: `Aqui vai.\n[PROMPT-PONTE]\n${CORPO_PLANNER.slice(0, 500)}`, pedirDeNovo });
    expect(pedirDeNovo).toHaveBeenCalledTimes(1);
    expect(pedirDeNovo).toHaveBeenCalledWith("Aqui vai.");
    expect(r.tentouDeNovo).toBe(true);
    expect(r.ponte?.texto).toContain("Revisão da sexta");
    expect(r.visivel).toBe("Aqui vai.");
  });
  it.each([
    ["cortado de novo", () => Promise.resolve(`[PROMPT-PONTE]\n${CORPO_PLANNER.slice(0, 500)}`)],
    ["erro da IA", () => Promise.reject(new Error("529"))],
  ])("segunda tentativa falha (%s): segue só a entrega direta, sem erro e sem salvar", async (_n, impl) => {
    const pedirDeNovo = vi.fn(impl);
    const r = await concluirPonte({ ...base, raw: `Aqui vai.\n[PROMPT-PONTE]\n${CORPO_PLANNER.slice(0, 500)}`, pedirDeNovo });
    expect(pedirDeNovo).toHaveBeenCalledTimes(1);
    expect(r.ponte).toBeNull();
    expect(r.visivel).toBe(`Aqui vai.\n\n${PONTE_FRASE_DIRETA}`);
    expect(r.acrescimo).toBe(`\n\n${PONTE_FRASE_DIRETA}`);
    expect(r.visivel).not.toMatch(/PROMPT|Planner/);
  });
  it("sem bloco, nada muda na resposta", async () => {
    const pedirDeNovo = vi.fn();
    const r = await concluirPonte({ ...base, raw: "Capítulo 2 pronto. Posso seguir?", pedirDeNovo });
    expect(r).toEqual({ visivel: "Capítulo 2 pronto. Posso seguir?", acrescimo: "", ponte: null, tentouDeNovo: false });
    expect(pedirDeNovo).not.toHaveBeenCalled();
  });
  it("bloco antes da hora (começo da conversa) é descartado, sem pedir de novo", async () => {
    const pedirDeNovo = vi.fn();
    const r = await concluirPonte({ respostasAnteriores: 1, temIdentidade: false, raw: RESPOSTA, pedirDeNovo });
    expect(r.ponte).toBeNull();
    expect(pedirDeNovo).not.toHaveBeenCalled();
    expect(r.visivel).not.toMatch(/PROMPT|Planner Semana Leve/);
  });
});

describe("conversa salva e memória", () => {
  it("a conversa guarda só um marcador curto, que a tela reconhece ao reabrir", () => {
    const salvo = `Seu produto existe.\n\n${ponteMarca(ID)}`;
    expect(ponteDaMensagem(salvo)).toBe(ID);
    expect(ponteDaMensagem("Capítulo 1 pronto.")).toBeNull();
    expect(salvo).not.toContain("Planner Semana Leve");
  });
  it("o histórico enviado à IA leva uma nota no lugar do marcador, nunca o texto do prompt", () => {
    const paraIa = historicoSemPonte(`Seu produto existe.\n\n${ponteMarca(ID)}`);
    expect(paraIa).toBe(`Seu produto existe.\n\n${PONTE_NOTA_HISTORICO}`);
    expect(historicoSemPonte("Mensagem comum [[Q1:a]]")).toBe("Mensagem comum [[Q1:a]]");
  });
});
