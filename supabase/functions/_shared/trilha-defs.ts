// Conteúdo das trilhas: etapas, ordem e textos. Fica SÓ no servidor.
// O app recebe pela função get-trilhas apenas as trilhas dos projetos da própria aluna.
// Nunca importe este arquivo (nem trilhas.ts) a partir de src/, fora dos testes.
import type { TrilhaDef, TrilhaId, VarianteTrilha } from "./trilha-rules.ts";

export const TRILHAS: Record<TrilhaId, TrilhaDef> = {
  af: {
    id: "af",
    nome: "Afiliação",
    objetivo: "Sua primeira comissão vendendo o produto de outra pessoa.",
    descricao:
      "Você não cria nada. Escolhe um produto bom, recebe seu link e divulga pra quem tem o problema que aquele produto resolve.",
    cor: "hsl(var(--primary))",
    emoji: "🤝",
    passos: [
      {
        ordem: 1,
        agentId: "bia",
        oque: "Escolhe o produto, guia o cadastro, entrega o link e monta seu kit de divulgação",
      },
      { ordem: 2, agentId: "alice", oque: "A cara da sua marca: cores, fontes e a logo, que ela mesma gera" },
      { ordem: 3, agentId: "kaia", oque: "O que você defende, o que contesta, e 10 temas prontos pros próximos robôs" },
      { ordem: 4, agentId: "lumi", oque: "Transforma um tema do seu banco em carrossel, com as artes" },
      { ordem: 5, agentId: "nara", oque: "Sequências de stories que levam a pessoa até o seu direct" },
      { ordem: 6, agentId: "kaena", oque: "Roteiros de Reels, TikTok e Shorts pra você gravar" },
      { ordem: 7, agentId: "maia", oque: "Corta o trabalho em pedaços que cabem nos seus tempinhos" },
      { ordem: 8, agentId: "malu", oque: "Calendário de 30 dias com o que você já criou" },
      { ordem: 9, agentId: "nina", oque: "Aquece quem comentou ou mandou direct, até virar conversa de venda" },
      { ordem: 10, agentId: "alana", oque: "Sua oferta, os scripts de venda, as objeções e a retomada" },
      { ordem: 11, agentId: "liora", oque: "O que está funcionando e o que parar de fazer" },
      { ordem: 12, agentId: "petra", oque: "Página que apresenta o produto com a sua cara" },
      { ordem: 13, agentId: "luna", oque: "Automatiza o que você repete todo dia" },
      { ordem: 14, agentId: "lucca", oque: "Onde está seu gargalo e o plano das próximas 4 semanas" },
      { ordem: 15, agentId: "vera", oque: "Grupo com quem já comprou pelo seu link" },
      {
        ordem: 16,
        agentId: "luli",
        oque: "Monta os pedidos das imagens que você precisa: capa, criativo e imagem de apoio",
      },
    ],
  },
  ugc: {
    id: "ugc",
    nome: "UGC",
    objetivo: "Seu primeiro trabalho pago gravando vídeos caseiros pra marcas.",
    descricao:
      "Você grava vídeos curtos de produto com o celular, em casa. Não precisa de seguidores, não precisa mostrar o rosto se não quiser. Quem paga é a marca, não o público.",
    cor: "hsl(var(--primary))",
    emoji: "🎥",
    passos: [
      { ordem: 1, agentId: "manu", oque: "Define seu nicho de produtos e sua tabela de preços" },
      {
        ordem: 2,
        agentId: "manu",
        oque: "Monta sua lista de 20 marcas e o briefing dos 3 vídeos",
        textoAntes:
          "Você mapeia as marcas ANTES de ligar a câmera. Vídeo feito no vácuo não abre porta, porque cada marca quer ver o tipo de produto DELA sendo filmado.",
      },
      {
        ordem: 3,
        agentId: "manu",
        oque: "Escreve os roteiros dos 3 vídeos de portfólio, mirados nas marcas da sua lista",
      },
      { ordem: 4, agentId: "manu", oque: "Mensagem de proposta, retomada e quando parar de insistir" },
      { ordem: 5, agentId: "maia", oque: "Organiza gravação, edição e envio dentro da sua semana" },
      { ordem: 6, agentId: "alice", oque: "Sua identidade como criadora: cores, fontes e logo" },
      { ordem: 7, agentId: "luli", oque: "Monta os pedidos das imagens da sua apresentação e do portfólio" },
      { ordem: 8, agentId: "petra", oque: "Página de portfólio pra mandar junto com a proposta" },
      { ordem: 9, agentId: "kaia", oque: "Seu posicionamento e os temas que fazem marcas te acharem" },
      { ordem: 10, agentId: "lumi", oque: "Transforma um tema do seu banco em carrossel, com as artes" },
      { ordem: 11, agentId: "nara", oque: "Sequências de stories" },
      { ordem: 12, agentId: "malu", oque: "Calendário de publicação" },
      { ordem: 13, agentId: "liora", oque: "O que está funcionando" },
      { ordem: 14, agentId: "lucca", oque: "Onde está seu gargalo e o plano das próximas 4 semanas" },
    ],
  },
  pp: {
    id: "pp",
    nome: "Produto Próprio",
    objetivo: "Sua primeira venda de um produto criado por você.",
    descricao:
      "Você transforma o que já sabe em e-book, curso, planner ou consultoria. É a trilha que dá mais trabalho no começo e mais liberdade depois.",
    cor: "hsl(var(--primary))",
    emoji: "📦",
    passos: [
      {
        ordem: 1,
        agentId: "clara",
        oque: "Descobre qual negócio está escondido na sua história e nos seus talentos",
        textoAntes: "Já sabe o que quer vender? Pula a Clara e vai direto pra Aya.",
      },
      {
        ordem: 2,
        agentId: "aya",
        oque: "Te guia na pesquisa de mercado, com fonte e link, e organiza o que você encontrou",
      },
      { ordem: 3, agentId: "talia", oque: "Define o formato que você cria primeiro e por quanto vende" },
      { ordem: 4, agentId: "alice", oque: "Suas cores, suas fontes, seu jeito de falar, e ela GERA a sua logo" },
      {
        ordem: 5,
        agentId: "escolha-formato",
        oque: "Abra só o robô que a Talia indicou.",
        textoAntes: "A Talia já definiu o seu formato. Abra só o robô que ela indicou.",
        alternativas: [
          { agentId: "lira", nome: "Lira", oque: "Cria e-book, planner, planilha ou template, do índice à entrega" },
          { agentId: "noa", nome: "Noa", oque: "Estrutura seu curso em módulos e aulas, com roteiro de gravação" },
          { agentId: "eron", nome: "Eron", oque: "Monta sua mentoria ou consultoria: formato, sessões e entrega" },
        ],
      },
      { ordem: 6, agentId: "kaia", oque: "O que você defende, o que contesta, e 10 temas prontos pros próximos robôs" },
      { ordem: 7, agentId: "lumi", oque: "Transforma um tema do seu banco em carrossel, com as artes" },
      { ordem: 8, agentId: "nara", oque: "Sequências de stories que levam a pessoa até o seu direct" },
      { ordem: 9, agentId: "kaena", oque: "Roteiros de Reels, TikTok e Shorts pra você gravar" },
      { ordem: 10, agentId: "maia", oque: "Corta o trabalho em pedaços que cabem nos seus tempinhos" },
      { ordem: 11, agentId: "malu", oque: "Calendário de 30 dias com o que você já criou" },
      { ordem: 12, agentId: "nina", oque: "Aquece quem comentou ou mandou direct, até virar conversa de venda" },
      {
        ordem: 13,
        agentId: "alana",
        oque: "Sua oferta, os scripts de venda, as objeções e a retomada",
        divisoria: "Daqui pra baixo é crescimento. A primeira venda já é possível com o que você tem.",
      },
      {
        ordem: 14,
        agentId: "lucca",
        oque: "Onde está seu gargalo e o plano das próximas 4 semanas",
        textoDepois:
          "Você não precisa de página de vendas pra fazer a primeira venda. WhatsApp com link de checkout resolve. A Petra te espera quando fizer sentido.",
      },
      { ordem: 15, agentId: "petra", oque: "Sua página de vendas" },
      { ordem: 16, agentId: "liora", oque: "O que está funcionando e o que parar de fazer" },
      { ordem: 17, agentId: "luna", oque: "Automatiza o que você repete todo dia" },
      { ordem: 18, agentId: "vera", oque: "Grupo com as pessoas que já compraram de você" },
      { ordem: 19, agentId: "cora", oque: "Faz quem comprou terminar, pra virar depoimento e não virar reembolso" },
    ],
  },
  dk: {
    id: "dk",
    nome: "Canal Dark",
    objetivo: "Sua primeira monetização de um canal sem aparecer.",
    descricao:
      "Canal sem rosto e sem voz sua, com vídeos gerados por IA. Pode ser YouTube, Shorts, TikTok ou Reels. O dinheiro começa por comissão de afiliada dentro dos vídeos, porque o programa da plataforma leva meses e depende de requisitos que não estão na sua mão.",
    cor: "hsl(var(--primary))",
    emoji: "🌙",
    passos: [
      {
        ordem: 1,
        agentId: "bill",
        oque: "Monta o canal: escolhe a plataforma, o nicho, o nome e a identidade",
        textoAntes: "Escolha UMA plataforma. Canal em dois lugares ao mesmo tempo, no começo, não dá conta.",
      },
      {
        ordem: 2,
        agentId: "bill",
        oque: "Roteiro do vídeo e os prompts de vídeo IA no formato da ferramenta que você usa",
      },
      { ordem: 3, agentId: "luli", oque: "Monta o pedido da thumbnail e da capa do canal" },
      { ordem: 4, agentId: "bia", oque: "Produtos de afiliada pra colocar na descrição e dentro do vídeo" },
      { ordem: 5, agentId: "maia", oque: "Esteira de produção pra publicar com constância" },
      { ordem: 6, agentId: "malu", oque: "Calendário do canal" },
      { ordem: 7, agentId: "liora", oque: "O que está funcionando no canal" },
      { ordem: 8, agentId: "luna", oque: "Automatiza o que você repete todo dia" },
      { ordem: 9, agentId: "lucca", oque: "Onde está seu gargalo e o plano das próximas 4 semanas" },
    ],
  },
};

// Com a Sofia nova, a Clara sai do início de Produto Próprio: o diagnóstico da Sofia já fecha o
// primeiro produto e a Aya passa a ser a primeira etapa. A conversa da Clara de quem já fez segue salva.
export const TRILHAS_SOFIA_NOVA: Record<TrilhaId, TrilhaDef> = {
  ...TRILHAS,
  pp: {
    ...TRILHAS.pp,
    passos: TRILHAS.pp.passos.filter((p) => p.agentId !== "clara").map((p, i) => ({ ...p, ordem: i + 1 })),
  },
};

// Pacote de melhorias (só contas liberadas): em projeto de Produto Próprio sem conversa com a Talia, ela não
// aparece e a Aya fecha formato e preço. O formato fechado deixa aberta só a especialista dele depois da Alice.
// A Talia e as conversas dela não são apagadas: projeto que já conversou com ela segue com as etapas de sempre.
export const AYA_FECHA_OQUE = "Pesquisa o seu mercado, com fonte e link, e fecha com você o formato e o preço";
export const FORMATO_AVISO = "Você fecha o seu formato com a Aya. Abra só quem cuida dele.";
export const FORMATO_FECHADO_AVISO = "Você fechou o seu formato com a Aya. Se mudar de ideia, volte nela para trocar.";

export function trilhaDoProjeto(id: TrilhaId, v: VarianteTrilha = {}): TrilhaDef {
  const def = (v.nova ? TRILHAS_SOFIA_NOVA : TRILHAS)[id];
  if (id !== "pp" || !v.semTalia) return def;
  const feitos = v.feitos ?? new Set<string>();
  const passos = def.passos
    .filter((p) => p.agentId !== "talia")
    .map((p) => {
      if (p.agentId === "aya") return { ...p, oque: AYA_FECHA_OQUE };
      if (!p.alternativas) return p;
      const fechado = !!v.formato && p.alternativas.some((a) => a.agentId === v.formato) && !p.alternativas.some((a) => a.agentId !== v.formato && feitos.has(a.agentId));
      return {
        ...p,
        oque: "Abra só quem cuida do formato que você fechou com a Aya.",
        textoAntes: fechado ? FORMATO_FECHADO_AVISO : FORMATO_AVISO,
        alternativas: fechado ? p.alternativas.filter((a) => a.agentId === v.formato) : p.alternativas,
      };
    })
    .map((p, i) => ({ ...p, ordem: i + 1 }));
  return { ...def, passos };
}
