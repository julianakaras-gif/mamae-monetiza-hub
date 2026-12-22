import { describe, expect, it } from "vitest";
import {
  ehNaoSei, ehRetorno, lerLetra, lerLetras, lerSim, limparFala, novoEstado, perguntaAberta, perguntaTexto, PERGUNTAS, planejar, reacao,
  resumoSalvo, umaPergunta, RETOMADA, SOFIA_ABERTURA, sofiaNovaAtiva, TRANSICAO_BLOCO_2, PERGUNTA_RESUMO, PERGUNTA_RESULTADO, type EstadoSofia, type Saida,
} from "../../supabase/functions/_shared/sofia-diag";
import { ORDEM_TRILHAS } from "../../supabase/functions/_shared/sofia-score";
import { canUseAgent, trilhaNodes, trilhasFor } from "../../supabase/functions/_shared/trilhas";

// Uma rodada: a mensagem da aluna e o que a IA "escreveria" (quando a vez é dela).
function passo(estado: EstadoSofia, mensagem: string, ia = "Entendi.", opcoes = {}): Saida & { usouIA: boolean; nota?: string } {
  const plano = planejar(estado, mensagem, { aberturaMostrada: true, ...opcoes });
  if (plano.tipo === "direto") return { texto: plano.texto, estado: plano.estado, confirmar: plano.confirmar, usouIA: false };
  return { ...plano.concluir(ia), usouIA: true, nota: plano.nota };
}
const perguntasNoTexto = (texto: string) => PERGUNTAS.filter((p) => texto.includes(`**${p.texto}**`)).map((p) => p.id);

// Conversa até o fim dos blocos 1 e 2. `r` = resposta por pergunta; a IA só reage (ou classifica).
function ateBloco3(r: Record<string, string>, ia: Record<string, string> = {}) {
  let e = passo(novoEstado(), "bora").estado;
  const feitas: string[] = [];
  let ultimo: Saida | null = null;
  for (let i = 0; i < 40; i++) {
    const p = perguntaAberta(e);
    if (!p || r[p.id] == null) break;
    feitas.push(p.id);
    ultimo = passo(e, r[p.id], ia[p.id] ?? "Entendi. [[OK]]");
    e = ultimo.estado;
  }
  return { e, feitas, ultimo: ultimo! };
}
const BASE: Record<string, string> = {
  P1: "b", P2: "B", P3: "b)", P4: "(a)", P5: "a", P6: "letra a", P7: "c",
  P8: "Me pedem ajuda pra organizar a rotina da casa e as contas do mês",
  "P8.1": "Montar planilha de gastos, pra mim é simples",
  P9: "b, d e g", P10: "a", P11: "não", P12: "a",
};

describe("Sofia nova: leitura das respostas", () => {
  it("letra sozinha vale, maiúscula ou minúscula, com ou sem texto", () => {
    expect(lerLetra("B", 3)).toBe("b");
    expect(lerLetra(" c. ", 3)).toBe("c");
    expect(lerLetra("(a)", 3)).toBe("a");
    expect(lerLetra("b) De 3 a 7 horas", 3)).toBe("b");
    expect(lerLetra("a menos de 3 horas", 3)).toBe("a");
    expect(lerLetra("Opção C", 3)).toBe("c");
    expect(lerLetra("d", 4)).toBe("d");
    expect(lerLetra("d", 3)).toBeNull();
    expect(lerLetra("a gente não tem tempo", 3)).toBeNull();
    expect(lerLetra("depende da semana", 4)).toBeNull();
    expect(lerLetra("", 3)).toBeNull();
  });

  it("P9 aceita várias letras", () => {
    expect(lerLetras("a, c e f")).toEqual(["a", "c", "f"]);
    expect(lerLetras("ACF")).toEqual(["a", "c", "f"]);
    expect(lerLetras("a c e f")).toEqual(["a", "c", "e", "f"]);
    expect(lerLetras("a, c, e")).toEqual(["a", "c", "e"]);
    expect(lerLetras("b e d")).toEqual(["b", "d"]);
    expect(lerLetras("letras B e D.")).toEqual(["b", "d"]);
    expect(lerLetras("e")).toEqual(["e"]);
    expect(lerLetras("h")).toEqual(["h"]);
    expect(lerLetras("a, h")).toEqual(["a"]);
    expect(lerLetras("a) Escrever, d) Ensinar")).toEqual(["a", "d"]);
    expect(lerLetras("escrevo bem e ensino")).toBeNull();
    expect(lerLetras("a gente faz de tudo")).toBeNull();
  });

  it("reconhece retorno, 'não sei' e 'sim'", () => {
    for (const m of ["oi", "Oi, voltei!", "voltei", "bom dia", "vamos continuar?", "onde paramos?"]) expect(ehRetorno(m)).toBe(true);
    for (const m of ["oi, eu faço bolo", "a", "não sei", "continuar vendendo bolo"]) expect(ehRetorno(m)).toBe(false);
    for (const m of ["não sei", "Nada", "sei lá", "não faço ideia"]) expect(ehNaoSei(m)).toBe(true);
    expect(ehNaoSei("não sei se conta, mas me pedem ajuda com receitas de bolo sem glúten")).toBe(false);
    for (const m of ["sim", "Faz sentido!", "entendeu certo", "fechado"]) expect(lerSim(m)).toBe(true);
    for (const m of ["sim, mas queria outra coisa", "não gostei", "prefiro UGC", "qual a diferença?"]) expect(lerSim(m)).toBe(false);
  });

  it("limpa o que a IA escreve: sem marcador, sem travessão, sem elogio de abertura e sem pergunta na reação", () => {
    expect(limparFala("Certo — vamos lá. [[OK]]")).toBe("Certo, vamos lá.");
    expect(reacao("Perfeito! Adorei! três horas já dá pra começar. E como vem esse tempo?\n\na) Picadinho [[OK]]")).toBe("Três horas já dá pra começar.");
    expect(reacao("")).toBe("Anotado.");
    expect(reacao("Excelente!")).toBe("Anotado.");
  });

  it("texto livre faz só uma pergunta por mensagem", () => {
    expect(umaPergunta("Você explicou isso. Quem compra? O que ela precisa?")).toBe("Você explicou isso. Quem compra?");
    expect(umaPergunta("Você explicou isso.\nQuem compra?\nO que ela precisa?")).toBe("Você explicou isso.\nQuem compra?");
  });

  it("a chave SOFIA_NOVA: padrão só administradora, on para todas, off para ninguém", () => {
    expect(sofiaNovaAtiva(undefined, true)).toBe(true);
    expect(sofiaNovaAtiva(undefined, false)).toBe(false);
    expect(sofiaNovaAtiva("on", false)).toBe(true);
    expect(sofiaNovaAtiva("off", true)).toBe(false);
  });
});

describe("Sofia nova: o sistema conduz as perguntas", () => {
  it("abertura fixa; a primeira resposta abre a P1 sem passar pela IA", () => {
    expect(SOFIA_ABERTURA.startsWith("Oi! Eu sou a Sofia. 🌿")).toBe(true);
    expect(SOFIA_ABERTURA.endsWith("Bora começar?")).toBe(true);
    const s = passo(novoEstado(), "bora");
    expect(s.usouIA).toBe(false);
    expect(perguntasNoTexto(s.texto)).toEqual(["P1"]);
    // conversa antiga, sem a abertura nova na tela: primeiro mostra a abertura
    const antiga = passo(novoEstado(), "a", "", { aberturaMostrada: false });
    expect(antiga.texto).toBe(SOFIA_ABERTURA);
    expect(antiga.estado.fase).toBe("abertura");
  });

  it("uma pergunta por mensagem, na ordem, sem repetir pergunta respondida, com texto fixo", () => {
    let e = passo(novoEstado(), "bora").estado;
    const vistas: string[] = ["P1"];
    for (const m of ["b", "B", "b)", "(a)", "a", "letra a"]) {
      const aberta = perguntaAberta(e)!.id;
      // a IA tenta repetir a pergunta e inventar alternativas: o sistema descarta
      const s = passo(e, m, `Certo.\n\n${perguntaTexto(aberta)}`);
      const feitas = perguntasNoTexto(s.texto);
      expect(feitas).toHaveLength(1);
      expect(vistas).not.toContain(feitas[0]);
      expect(s.texto).toContain(perguntaTexto(feitas[0]));
      vistas.push(feitas[0]);
      e = s.estado;
    }
    expect(vistas).toEqual(["P1", "P2", "P3", "P4", "P5", "P6", "P7"]);
    expect(e.respostas).toEqual({ P1: "b", P2: "b", P3: "b", P4: "a", P5: "a", P6: "a" });
  });

  it("a troca do bloco 1 para o 2 traz a frase fixa, uma vez só", () => {
    let e = passo(novoEstado(), "bora").estado;
    let comTransicao = 0;
    for (const m of ["a", "a", "a", "a", "a", "a", "c"]) {
      const s = passo(e, m);
      if (s.texto.includes(TRANSICAO_BLOCO_2)) {
        comTransicao++;
        expect(perguntasNoTexto(s.texto)).toEqual(["P7"]);
      }
      e = s.estado;
    }
    expect(comTransicao).toBe(1);
  });

  it("a primeira resposta registrada vale", () => {
    let e = passo(passo(novoEstado(), "bora").estado, "a").estado;
    expect(e.respostas.P1).toBe("a");
    e = passo(e, "c").estado; // responde a P2, não regrava a P1
    expect(e.respostas).toEqual({ P1: "a", P2: "c" });
  });

  it("resposta por extenso: se dá para entender a opção, registra e segue; só pergunta de novo se for ambíguo", () => {
    const e = passo(novoEstado(), "bora").estado;
    const ok = passo(e, "umas cinco horas por semana", "Cinco horas dá um bom espaço. [[OPCAO:b]]");
    expect(ok.estado.respostas.P1).toBe("b");
    expect(perguntasNoTexto(ok.texto)).toEqual(["P2"]);
    expect(ok.nota).toContain("Ela respondeu por extenso, sem a letra");
    expect(ok.nota).toContain("com OUTRAS palavras");
    // letra que não existe na pergunta, ou marcador de outro tipo, não registra nada
    for (const ia of ["Anotado. [[OPCAO:h]]", "Anotado. [[RESP:b]]", "Anotado. [[OPCAO:a,b]]"]) {
      const r = passo(e, "umas cinco horas por semana", ia);
      expect(r.estado.respostas.P1).toBeUndefined();
      expect(perguntasNoTexto(r.texto)).toEqual(["P1"]);
    }
    // ambíguo: a Sofia pergunta de novo com outras palavras, uma pergunta só, e as opções vêm uma por linha
    const amb = passo(e, "depende muito do dia", "Fiquei em dúvida entre pouco e médio. Numa semana comum, dá pra passar de 3 horas? E no fim de semana? [[AMBIGUA]]");
    expect(amb.estado.respostas.P1).toBeUndefined();
    expect(amb.texto).toBe("Fiquei em dúvida entre pouco e médio. Numa semana comum, dá pra passar de 3 horas?\n\na) Menos de 3 horas\nb) De 3 a 7 horas\nc) Mais de 7 horas");
    const fora = passo(e, "quanto eu vou ganhar?", "Isso eu não sei te dizer. [[AMBIGUA]]");
    expect(fora.estado.respostas.P1).toBeUndefined();
    expect(perguntasNoTexto(fora.texto)).toEqual(["P1"]);
    // IA fora do ar: a conversa não trava
    const semIA = passo(e, "umas cinco horas", "");
    expect(perguntasNoTexto(semIA.texto)).toEqual(["P1"]);
    expect(passo(e, "b", "").texto).toContain("Anotado.");
  });

  it("condicionais: P7.1 só com P7 = a ou b; P10.1 só com P10 = b; P12.1 só com P12 = b ou c", () => {
    expect(ateBloco3(BASE).feitas).toEqual(["P1", "P2", "P3", "P4", "P5", "P6", "P7", "P8", "P8.1", "P9", "P10", "P11", "P12"]);
    const cheia = ateBloco3({ ...BASE, P7: "b", "P7.1": "Sou nutricionista, atendo em consultório e me acham por indicação", P10: "b", "P10.1": "Parei porque não tinha tempo", P12: "c", "P12.1": "Um guia de marmitas pra mulheres que trabalham fora" });
    expect(cheia.feitas).toEqual(["P1", "P2", "P3", "P4", "P5", "P6", "P7", "P7.1", "P8", "P8.1", "P9", "P10", "P10.1", "P11", "P12", "P12.1"]);
    expect(ateBloco3({ ...BASE, P7: "a", "P7.1": "Faço doces e vendo no bairro", P10: "c", P12: "b", "P12.1": "Curso de doces pra iniciantes" }).feitas)
      .toEqual(["P1", "P2", "P3", "P4", "P5", "P6", "P7", "P7.1", "P8", "P8.1", "P9", "P10", "P11", "P12", "P12.1"]);
  });

  it("P9 registra várias letras; P11 aceita 'não' sem passar pela IA", () => {
    const { e } = ateBloco3(BASE);
    expect(e.respostas.P9).toBe("b,d,g");
    expect(e.respostas.P11).toBe("Nada");
    expect(e.rejeita).toEqual([]);
  });

  it("pergunta aberta: no máximo UM pedido de exemplo, depois segue", () => {
    let e = ateBloco3({ ...BASE, P8: undefined as any }).e; // para na P8
    expect(perguntaAberta(e)!.id).toBe("P8");
    const pede = passo(e, "coisas da casa", "Que tipo de coisa da casa, por exemplo? [[PEDIR_EXEMPLO]]");
    expect(pede.estado.respostas.P8).toBeUndefined();
    expect(perguntasNoTexto(pede.texto)).toEqual([]);
    // a IA tenta pedir outro exemplo: o sistema registra e segue
    const segue = passo(pede.estado, "organizar armário", "Mas qual armário? [[PEDIR_EXEMPLO]]");
    expect(segue.estado.respostas.P8).toBe("coisas da casa | organizar armário");
    expect(perguntasNoTexto(segue.texto)).toEqual(["P8.1"]);
    expect(segue.nota).not.toContain("[[PEDIR_EXEMPLO]]");
  });

  it("'não sei' na P8 traz a dica fixa, uma vez; depois a resposta vale como vier", () => {
    const e = ateBloco3({ ...BASE, P8: undefined as any }).e;
    const dica = passo(e, "não sei");
    expect(dica.usouIA).toBe(false);
    expect(dica.texto).toContain("Pode ser coisa simples, viu?");
    expect(dica.estado.respostas.P8).toBeUndefined();
    const depois = passo(dica.estado, "nada mesmo");
    expect(depois.estado.respostas.P8).toBe("nada mesmo");
    expect(perguntasNoTexto(depois.texto)).toEqual(["P8.1"]);
  });

  it("retomada após pausa: 'Da última vez paramos aqui:' e só a pergunta em aberto, sem registrar nada", () => {
    let e = passo(novoEstado(), "bora").estado;
    for (const m of ["a", "b", "c"]) e = passo(e, m).estado;
    const volta = passo(e, "Oi, voltei!");
    expect(volta.usouIA).toBe(false);
    expect(volta.texto).toBe(`${RETOMADA}\n\n${perguntaTexto("P4")}`);
    expect(volta.estado.respostas).toEqual(e.respostas);
    // o estado salvo é a única fonte: recarregado do banco, continua na mesma pergunta
    const recarregado = JSON.parse(JSON.stringify(e)) as EstadoSofia;
    expect(perguntasNoTexto(passo(recarregado, "c").texto)).toEqual(["P5"]);
  });
});

describe("Sofia nova: trilha, bloco 3 e resultado", () => {
  const IDEIA = { ...BASE, P6: "c", P12: "c", "P12.1": "Um guia de marmitas pra mulheres que trabalham fora e chegam cansadas" };

  it("ao fim do bloco 2 o sistema calcula a trilha e avisa com o texto fixo; a IA não escolhe", () => {
    const { e, ultimo } = ateBloco3(BASE, { P12: "Seu caminho é Canal Dark! [[TRILHA:canal_dark]]" });
    expect(e.fase).toBe("bloco3");
    expect(e.trilha).toBe("produto_proprio");
    expect(ultimo.texto).toContain("Pelas suas respostas, o caminho que está aparecendo é **Produto Próprio**. Antes de fechar, quero entender melhor uma coisa.");
    expect(ultimo.texto).not.toContain("Canal Dark");
  });

  it("a IA só classifica a ideia e a rejeição; quem decide é a pontuação", () => {
    const comIdeia = ateBloco3(IDEIA, { "P12.1": "Marmita pra quem chega cansada é um recorte claro. [[OK]] [[IDEIA:produto_proprio]]" });
    expect(comIdeia.e.ideia).toBe("produto_proprio");
    expect(comIdeia.e.trilha).toBe("produto_proprio");
    expect(ateBloco3(IDEIA).e.trilha).toBe("afiliacao");
    // ideia de trilha desligada não vira trilha
    expect(ateBloco3(IDEIA, { "P12.1": "Certo. [[OK]] [[IDEIA:servicos_ia]]" }).e.trilha).toBe("afiliacao");
    const rejeita = ateBloco3({ ...IDEIA, P11: "não quero vender produto dos outros" }, { P11: "Fica fora então. [[OK]] [[REJEITA:afiliacao]]" });
    expect(rejeita.e.rejeita).toEqual(["afiliacao"]);
    expect(rejeita.e.trilha).not.toBe("afiliacao");
  });

  it("trilhas novas desligadas são ignoradas; ligadas, quem tem profissão vai para Meu Negócio no Digital", () => {
    const r = { ...BASE, P7: "b", "P7.1": "Sou nutricionista e atendo em consultório" };
    expect(ateBloco3(r).e.trilha).toBe("produto_proprio");
    let e = passo(novoEstado(), "bora").estado;
    for (let i = 0; i < 40 && perguntaAberta(e); i++) e = passo(e, r[perguntaAberta(e)!.id], "Entendi. [[OK]]", { ativas: ORDEM_TRILHAS }).estado;
    expect(e.trilha).toBe("meu_negocio_digital");
  });

  it("bloco 3: o servidor conta as perguntas e encerra (P12 = c: 2 a 3; a: 4 a 6 e possibilidades)", () => {
    let { e } = ateBloco3(IDEIA);
    expect([e.b3!.min, e.b3!.max]).toEqual([2, 3]);
    // a IA ignora o limite e continua perguntando: na 3ª resposta o sistema encerra com o resumo
    let s = passo(e, "Ela para de comer besteira à noite", "E quem compra? ");
    s = passo(s.estado, "Mulheres que trabalham o dia todo", "E alguém já pagou?");
    expect(s.estado.fase).toBe("bloco3");
    s = passo(s.estado, "Duas amigas já pediram", "Você quer marmita saudável pra quem chega cansada.");
    expect(s.nota).toContain("O bloco terminou");
    expect(s.estado.fase).toBe("resumo");
    expect(s.texto.endsWith(PERGUNTA_RESUMO)).toBe(true);
    expect(s.estado.b3!.qa).toHaveLength(3);

    // [[FIM]] antes do mínimo não encerra
    e = ateBloco3(IDEIA).e;
    s = passo(e, "resposta 1", "Já sei tudo. [[FIM]]");
    expect(s.estado.fase).toBe("bloco3");
    s = passo(s.estado, "resposta 2", "Resumo do que entendi. [[FIM]]");
    expect(s.estado.fase).toBe("resumo");

    // P12 = a: no fim a IA apresenta possibilidades e ELA escolhe antes do resumo
    e = ateBloco3(BASE).e;
    expect([e.b3!.min, e.b3!.max]).toEqual([4, 6]);
    for (let i = 0; i < 5; i++) { s = passo(e, `resposta ${i}`, "E o que mais?"); e = s.estado; expect(e.fase).toBe("bloco3"); }
    s = passo(e, "resposta 6", "Vejo três possibilidades: planilha, guia, mentoria. Qual você escolhe?");
    expect(s.estado.b3!.etapa).toBe("possibilidades");
    s = passo(s.estado, "a planilha", "Você organiza as contas e quer começar por uma planilha.");
    expect(s.estado.fase).toBe("resumo");
    expect(s.estado.escolha).toBe("a planilha");
  });

  const ateResultado = () => {
    let s = passo(ateBloco3(IDEIA, { "P12.1": "Certo. [[OK]] [[IDEIA:produto_proprio]]" }).e, "r1", "E quem compra?");
    s = passo(s.estado, "r2", "Resumo. [[FIM]]");
    return passo(s.estado, "sim", "ONDE: Um negócio de alimentação prática\nPRIMEIRO: Um guia curto de marmitas da semana\nMOTIVO1: Você já tem a ideia clara\nMOTIVO2: Você quer algo seu\nMOTIVO3: Você pode construir com calma\nPEDE: É rápido e fácil, sem esforço");
  };

  it("resultado: estrutura fixa montada pelo sistema, sem palavra proibida e sem segunda opção", () => {
    const s = ateResultado();
    expect(s.estado.fase).toBe("resultado");
    const linhas = ["Pronto, agora eu te conheço bem! 🌿", "**Seu caminho é: Produto Próprio**", "**Onde você quer chegar:** Um negócio de alimentação prática",
      "**Seu primeiro produto ou serviço:** Um guia curto de marmitas da semana", "**Por que esse caminho:**", "- Você já tem a ideia clara",
      "**O que esse caminho pede de você:** Mais trabalho no começo", "**Seu primeiro passo:** conversar com a Aya"];
    let pos = -1;
    for (const l of linhas) { const i = s.texto.indexOf(l); expect(i).toBeGreaterThan(pos); pos = i; }
    expect(s.texto.endsWith(PERGUNTA_RESULTADO)).toBe(true);
    expect(s.texto).not.toMatch(/rápido|fácil|sem esforço|Afiliação|Clara/);
    // IA em silêncio: o resultado sai do mesmo jeito, com motivos tirados das respostas
    let t = passo(ateBloco3(IDEIA).e, "r1", "?");
    t = passo(t.estado, "r2", "[[FIM]]");
    const semIA = passo(t.estado, "sim", "");
    expect(semIA.texto).toContain("**Seu caminho é: Afiliação**");
    expect((semIA.texto.match(/^- /gm) ?? []).length).toBe(3);
  });

  it("'sim' confirma pelo sistema: primeira especialista certa (Aya, não a Clara) e resumo completo", () => {
    const s = passo(ateResultado().estado, "Sim!");
    expect(s.usouIA).toBe(false);
    expect(s.confirmar).toBe("produto_proprio");
    expect(s.texto).toBe("Fechado! Agora você segue com a **Aya**, que vai pesquisar o mercado do seu primeiro produto, com fonte e link, e fechar com você o formato e o preço. Tudo o que você me contou já vai junto com você.");
    const resumo = resumoSalvo(s.estado);
    for (const campo of ["Trilha: Produto Próprio", "Segunda opção: Afiliação", "Onde quer chegar: Um negócio de alimentação prática", "Primeiro produto ou serviço: Um guia curto", "Ideia que ela trouxe: Sim, já sei o que quero. Um guia de marmitas",
      "Tempo: De 3 a 7 horas por semana. Em blocos", "Urgência:", "Aparecer:", "Venda por conversa:", "Já tem:", "Pedem ajuda em:", "Fácil pra ela:", "Habilidades: Organizar", "Histórico no digital: Nunca tentei", "Não quer: Nada", "Aprofundamento:\n- "]) {
      expect(resumo).toContain(campo);
    }
  });

  it("bloco 3: nunca repete uma pergunta já respondida; P12=b usa 3 a 5 perguntas", () => {
    let { e } = ateBloco3({ ...BASE, P12: "b", "P12.1": "Uma planilha pra quem perde as contas do mês" });
    expect([e.b3!.min, e.b3!.max]).toEqual([3, 5]);
    const anterior = e.b3!.pergunta;
    const s = passo(e, "resposta concreta", anterior);
    expect(s.estado.b3!.pergunta).not.toBe(anterior);
    expect(s.texto).not.toContain(anterior);
  });

  it("segunda opção só aparece se ela não gostar; outra trilha ativa é aceita sem insistir; desligada não", () => {
    const r = ateResultado();
    const duvida = passo(r.estado, "não sei, não me vejo nisso", "[[SEGUNDA]]");
    expect(duvida.texto).toMatch(/^Entendi\. O outro caminho que combina com você é \*\*Afiliação\*\*, porque /);
    expect(duvida.confirmar).toBeUndefined();
    expect(passo(duvida.estado, "sim").confirmar).toBe("afiliacao");

    const outra = passo(r.estado, "quero UGC", "ONDE: Trabalhar com marcas de cozinha\nPRIMEIRO: Três vídeos de portfólio\n[[ESCOLHA:ugc]]");
    expect(outra.confirmar).toBe("ugc");
    expect(outra.texto).toContain("a **Manu**");
    expect(resumoSalvo(outra.estado)).toContain("Trilha: UGC (escolhida por ela; a pontuação indicava Produto Próprio)");
    expect(resumoSalvo(outra.estado)).toContain("Primeiro produto ou serviço: Três vídeos de portfólio");

    const desligada = passo(r.estado, "quero serviços com IA", "[[ESCOLHA:servicos_ia]]");
    expect(desligada.confirmar).toBeUndefined();
    expect(desligada.estado.fase).toBe("resultado");
  });
});

describe("Sofia nova: Produto Próprio começa na Aya", () => {
  it("com a Sofia nova a Clara sai da trilha; sem ela, tudo como antes", () => {
    expect(trilhaNodes("pp")[0]).toEqual(["clara"]);
    expect(trilhaNodes("pp", true)[0]).toEqual(["aya"]);
    expect(trilhaNodes("pp", true).flat()).not.toContain("clara");
    expect(trilhasFor(["pp"], false, true).pp!.passos.map((p) => p.ordem)).toEqual(trilhasFor(["pp"], false, true).pp!.passos.map((_p, i) => i + 1));
    expect(canUseAgent({ agentId: "aya", trilhaId: "pp", rows: [], nova: true })).toBe(true);
    expect(canUseAgent({ agentId: "aya", trilhaId: "pp", rows: [] })).toBe(false);
    // quem já concluiu a Clara continua podendo abrir a conversa dela
    expect(canUseAgent({ agentId: "clara", trilhaId: "pp", rows: [{ agent_id: "clara", completed: true }], nova: true })).toBe(true);
    expect(canUseAgent({ agentId: "talia", trilhaId: "pp", rows: [{ agent_id: "clara", completed: true }, { agent_id: "aya", completed: true }], nova: true })).toBe(true);
  });
});
