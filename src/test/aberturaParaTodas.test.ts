import { describe, expect, it } from "vitest";
import { AYA_MAX_TOKENS, AYA_PAROU, paraContinuar, semCorteNoFim } from "../../supabase/functions/_shared/aya-busca";
import { melhoriasAtivas, melhoriasModo, semTaliaNoProjeto } from "../../supabase/functions/_shared/melhorias";
import { promptDaConta } from "../../supabase/functions/_shared/melhorias-prompts";
import { ponteAgentes, ponteAtiva } from "../../supabase/functions/_shared/prompt-ponte";
import { sofiaNovaAtiva } from "../../supabase/functions/_shared/sofia-diag";
import { SOFIA_TRILHAS } from "../../supabase/functions/_shared/sofia-score";
import { SYSTEM_PROMPTS } from "../../supabase/functions/chat/prompts";

describe("Aya: resposta que para no limite de tamanho", () => {
  it("tem mais espaço de saída do que as demais respostas", () => {
    expect(AYA_MAX_TOKENS).toBeGreaterThan(4096);
  });
  it("continua do ponto em que parou, sem espaço sobrando no fim", () => {
    const blocos = [{ type: "server_tool_use", name: "web_search" }, { type: "text", text: "nem o do [Doce Rendanacozinha " }];
    const c = paraContinuar(blocos)!;
    expect(c).toHaveLength(2);
    expect((c[1] as { text: string }).text).toBe("nem o do [Doce Rendanacozinha");
    expect(blocos[1].text).toBe("nem o do [Doce Rendanacozinha ");
  });
  it("não tenta continuar quando o corte não foi num texto", () => {
    expect(paraContinuar([{ type: "server_tool_use", name: "web_search" }])).toBeNull();
    expect(paraContinuar([])).toBeNull();
    expect(paraContinuar(null)).toBeNull();
  });
  it("nunca deixa link quebrado nem frase pela metade no fim", () => {
    const a = semCorteNoFim("Achei dois concorrentes. O preço deles é maior, nem o do [Doce Rendanacozinha");
    expect(a).toBe("Achei dois concorrentes.");
    const b = semCorteNoFim("- [Loja A](https://a.com/x): R$ 1,99.\n- [Loja B](https://b.com/pro");
    expect(b).toBe("- [Loja A](https://a.com/x): R$ 1,99.");
    const c = semCorteNoFim("Primeira frase inteira. Isso não s");
    expect(c).toBe("Primeira frase inteira.");
    expect(semCorteNoFim("Veja em https://exemplo.com/pagi")).toBe("");
    for (const t of [a, b, c]) expect(t).not.toMatch(/\[[^\]]*$|\]\([^)]*$/);
  });
  it("texto que terminou inteiro fica como está", () => {
    const t = "Tudo certo.\n\n**Quer ficar com esse valor ou prefere outro?**";
    expect(semCorteNoFim(t)).toBe(t);
    expect(semCorteNoFim("Lista:\n- [Loja A](https://a.com/x): R$ 1,99.")).toBe("Lista:\n- [Loja A](https://a.com/x): R$ 1,99.");
    expect(AYA_PAROU).toContain("Quer que eu continue?");
  });
});

describe("Lira e Alice: correções do teste com a IA real", () => {
  const com = (id: string) => promptDaConta(id, SYSTEM_PROMPTS[id], "", { on: true, trilha: true, semTalia: true });
  it("a Lira usa o problema e o público que recebeu e não trava a conversa numa pergunta", () => {
    const p = com("lira");
    expect(p).toContain("O QUE JÁ CHEGOU DECIDIDO");
    expect(p).toContain("NÃO pergunta de novo qual é o problema");
    expect(p).toContain("na mesma mensagem já apresente a proposta de páginas");
    expect(p).toContain("não fica esperando essa confirmação");
  });
  it("a Alice aceita na primeira vez deixar a logo para depois", () => {
    const p = com("alice");
    expect(p).toContain("LOGO PARA DEPOIS");
    expect(p).toContain("aceite na primeira vez");
  });
  it("com o pacote desligado para a conta, os prompts são os de sempre", () => {
    for (const id of ["lira", "alice", "aya"]) expect(promptDaConta(id, SYSTEM_PROMPTS[id], "", { on: false, trilha: true })).toBe(SYSTEM_PROMPTS[id]);
  });
});

describe('Chave em "todas"', () => {
  it("o pacote vale para aluna comum, e volta a ser só das contas de teste em \"teste\"", () => {
    expect(melhoriasModo("todas")).toBe("todas");
    expect(melhoriasAtivas("todas", false, false)).toBe(true);
    expect(melhoriasAtivas("teste", false, false)).toBe(false);
    expect(melhoriasAtivas("teste", true, false)).toBe(true);
    expect(melhoriasAtivas("teste", false, true)).toBe(true);
  });
  it("a Sofia nova vale para todas com \"on\" e só para administradora com \"admin\"", () => {
    expect(sofiaNovaAtiva("on", false)).toBe(true);
    expect(sofiaNovaAtiva("admin", false)).toBe(false);
    expect(sofiaNovaAtiva("admin", true)).toBe(true);
  });
  it("o prompt-ponte fica só na Lira", () => {
    expect(ponteAgentes("todas", false, false)).toEqual(["lira"]);
    for (const id of ["noa", "eron", "aya", "alice"]) expect(ponteAtiva("todas", false, id, false)).toBe(false);
  });
  it("as trilhas Serviços com IA e Meu Negócio no Digital continuam desligadas", () => {
    expect(SOFIA_TRILHAS.servicos_ia.ativa).toBe(false);
    expect(SOFIA_TRILHAS.meu_negocio_digital.ativa).toBe(false);
  });
  it("projeto que já conversou com a Talia continua com ela", () => {
    expect(semTaliaNoProjeto({ melhorias: true, trilha: "pp", temConversaTalia: true, taliaFeita: false })).toBe(false);
    expect(semTaliaNoProjeto({ melhorias: true, trilha: "pp", temConversaTalia: false, taliaFeita: true })).toBe(false);
    expect(semTaliaNoProjeto({ melhorias: true, trilha: "pp", temConversaTalia: false, taliaFeita: false })).toBe(true);
  });
});
