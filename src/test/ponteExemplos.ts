// Exemplos do que a Lira escreve dentro do bloco: os campos do briefing, sem texto pronto.
// Planner no formato de referência aprovado, com as cores que a aluna disse na conversa.
export const BLOCO_PLANNER = `TIPO: planner
NOME: Marina
QUEM SOU: professora de educação infantil
CASO:
TÍTULO: Rotina Leve
SUBTÍTULO: planner de 7 dias para mães de crianças de 2 a 5 anos
PARA QUEM: mães de crianças de 2 a 5 anos que querem uma rotina sem rigidez
AJUDA A: organizar manhã, tarde e noite da criança sem rigidez, com blocos de tempo flexíveis e uma missão simples por dia
FORMATO: Tamanho A5, retrato, margens confortáveis para imprimir em casa ou usar no celular
TOTAL: 18 páginas
CORES: verde sálvia #8FA998 como cor principal, creme #FAF6EF como fundo, terracota suave #C97C5D só nos detalhes, texto em marrom escuro #3E342E
FONTES: uma arredondada e acolhedora nos títulos; uma limpa e legível no texto
ESTILO: Cantos arredondados, bastante espaço em branco, visual calmo e organizado
RODAPÉ: "Rotina Leve, por Marina" e o número da página
LISTA:
1. Capa: título, subtítulo e meu nome
2. Boas-vindas: carta curta e acolhedora, rotina boa é a que cabe na vida real, sem culpa
3. Como usar: explicação simples dos blocos de tempo, com exemplo preenchido
4. Visão da semana: os 7 dias em uma página, com o horário âncora de cada um
5 a 11. Uma página por dia, com a missão do dia, blocos de manhã, tarde e noite, "o que funcionou hoje" e uma frase curta de encorajamento
12. Revisão da semana: o que manter, o que ajustar e o que deixar para depois
13 a 17. Páginas extras em branco dos blocos de manhã, tarde e noite, para repetir a semana
18. Quem fez este planner: quem eu sou e como falar comigo
JÁ DEFINIDOS: As missões dos 7 dias, já definidas
- Dia 1: observar antes de mudar, anotar como o dia realmente acontece
- Dia 2: escolher um horário âncora, só um, para repetir todos os dias
- Dia 3: montar o bloco da manhã com três passos, na mesma ordem
- Dia 4: criar um sinal de transição entre brincar e a próxima atividade
- Dia 5: preparar a noite com o mesmo roteiro curto antes de dormir
- Dia 6: deixar um bloco livre de propósito e ver o que acontece
- Dia 7: rever a semana e escolher o que fica
PREFERÊNCIAS: sem frases de cobrança; nada de horário rígido marcado no relógio`;

// E-book sem identidade visual definida: CORES e FONTES vazios, e o sistema usa o padrão provisório.
export const BLOCO_EBOOK = `TIPO: e-book
NOME: Carla
QUEM SOU: nutricionista infantil há 9 anos, atendo em consultório em Curitiba
CASO: uma paciente minha de 6 anos, que só aceitava biscoito, passou a comer fruta quando começou a escolher entre duas opções na véspera
TÍTULO: Lancheira sem Briga
SUBTÍTULO: 20 combinações para a lancheira da escola, montadas em 10 minutos
PARA QUEM: mulheres que montam a lancheira toda manhã, com pouco tempo, para crianças de 4 a 8 anos
AJUDA A: montar a lancheira da semana no domingo e parar de discutir toda manhã por causa do lanche
FORMATO: Tamanho A4, retrato, para ler no celular ou imprimir
TOTAL: cerca de 24 páginas
CORES:
FONTES:
ESTILO: leve, com ilustrações simples de alimentos e bastante espaço em branco
RODAPÉ: "Lancheira sem Briga, por Carla Menezes" e o número da página
LISTA:
1. Por que a lancheira volta cheia: os motivos mais comuns, do ponto de vista da criança
2. A regra das duas escolhas: como deixar a criança escolher entre duas opções na véspera
3. O que nunca falta: a base da lancheira, em três grupos simples
4. 20 combinações para a semana: uma por página curta, com o que vai em cada uma
5. Como montar tudo no domingo: passo a passo de 30 minutos e lista de compras
6. Alergias e conservação: o que conferir antes de mandar para a escola
7. Quem escreveu: quem eu sou e como falar comigo
JÁ DEFINIDOS:
PREFERÊNCIAS: sem receitas com açúcar refinado; linguagem simples, sem termos técnicos`;

export const BLOCO_TEMPLATE = `TIPO: template
NOME: Bia
TÍTULO: 12 Mensagens que Fecham Orçamento
SUBTÍTULO: Modelos prontos para responder cliente no WhatsApp
PARA QUEM: confeiteiras que vendem por encomenda
LISTA:
1. Primeira resposta ao pedido de orçamento: acolhe e pede data, quantidade e sabor
2. Envio do orçamento: valor, o que está incluso e como reservar a data
3. Cliente pediu desconto`;

export const BLOCO_PLANILHA = `TIPO: planilha
TÍTULO: Controle do Mês
SUBTÍTULO: Entradas, saídas e sobra em uma tela
PARA QUEM: autônomas que misturam o dinheiro da casa com o do trabalho
LISTA:
1. Instruções: como preencher, em cinco passos
2. Lançamentos: uma linha por entrada ou saída, com data, valor e tipo
3. Resumo do mês: totais e sobra, calculados sozinhos
JÁ DEFINIDOS: As abas, já definidas
- Instruções
- Lançamentos
- Resumo do mês`;

export const bloco = (campos: string) => `[PROMPT-PONTE]\n${campos}\n[/PROMPT-PONTE]`;
