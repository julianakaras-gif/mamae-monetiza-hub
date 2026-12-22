// Exemplos do que a Lira escreve dentro do bloco: os campos do briefing, sem texto de capítulo.
export const BLOCO_EBOOK = `TIPO: e-book
TÍTULO: Lancheira sem Briga
SUBTÍTULO: 20 combinações para a lancheira da escola, montadas em 10 minutos
TEMA: lanche escolar para crianças de 4 a 8 anos que recusam fruta e legume
PARA QUEM: mulheres que montam a lancheira toda manhã, com pouco tempo, para crianças de 4 a 8 anos
PROBLEMA: a lancheira volta cheia e a manhã começa com discussão
RESULTADO: montar a lancheira da semana no domingo e ver a criança comer o que foi
AUTORA: Carla Menezes, nutricionista infantil há 9 anos, atende em consultório em Curitiba.
Caso que ela contou: uma paciente de 6 anos que só aceitava biscoito passou a comer fruta quando começou a escolher entre duas opções na véspera.
LISTA:
1. Por que a lancheira volta cheia
2. A regra das duas escolhas
3. O que nunca falta: a base da lancheira
4. 20 combinações para a semana
5. Como montar tudo no domingo
6. Alergias e conservação: o que conferir
7. Quem escreveu
TAMANHO: cerca de 24 páginas
PREFERÊNCIAS: sem receitas com açúcar refinado; linguagem simples, sem termos técnicos
IDENTIDADE VISUAL: Verde #2F5D50, areia #F4EDE4, laranja #E08A3C, texto #2B2B2B. Fontes: Playfair Display nos títulos e Lato no texto. Estilo leve, com ilustrações simples de alimentos.`;

// Sem identidade visual definida: o campo fica vazio e o sistema usa o padrão provisório.
export const BLOCO_PLANNER = `TIPO: planner
TÍTULO: Planner Semana Leve
SUBTÍTULO: Decida a sua semana no domingo, em 20 minutos
TEMA: organização da semana e das tarefas da casa
PARA QUEM: mulheres que trabalham fora e chegam em casa sem saber por onde começar
PROBLEMA: a semana começa sem plano e as tarefas da casa se acumulam para o sábado
RESULTADO: decidir no domingo o que cabe na semana e chegar à sexta com a casa em dia
AUTORA: Marina Alves, organizadora pessoal. Atende há 6 anos mulheres que trabalham fora e cuidam da casa.
LISTA:
1. Como usar este planner
2. Minhas 3 prioridades da semana
3. Mapa da casa
4. Meu dia (segunda a sexta)
5. Fim de semana
6. Revisão da sexta
7. Exemplo preenchido
8. Quem fez este planner
TAMANHO: 12 páginas, em A4
PREFERÊNCIAS: para imprimir em preto e branco também; sem frases motivacionais
IDENTIDADE VISUAL:`;

export const BLOCO_TEMPLATE = `TIPO: template
TÍTULO: 12 Mensagens que Fecham Orçamento
SUBTÍTULO: Modelos prontos para responder cliente no WhatsApp
PARA QUEM: confeiteiras que vendem por encomenda
LISTA:
1. Primeira resposta ao pedido de orçamento
2. Envio do orçamento
3. Cliente pediu desconto`;

export const BLOCO_PLANILHA = `TIPO: planilha
TÍTULO: Controle do Mês
SUBTÍTULO: Entradas, saídas e sobra em uma tela
PARA QUEM: autônomas que misturam o dinheiro da casa com o do trabalho
LISTA:
1. Instruções
2. Lançamentos
3. Resumo do mês`;

export const bloco = (campos: string) => `[PROMPT-PONTE]\n${campos}\n[/PROMPT-PONTE]`;
