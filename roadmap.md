# Rebranding desperta.
- [x] Trocar o nome da marca em todo o front, preservando a palavra comum "talento".
- [x] Aplicar os novos logos, favicons e ícones de instalação.
- [x] Verificar telas, referências antigas e ausência de mudanças em supabase/.

# Ajustes de interface
- [x] Saudação inicial conforme etapas concluídas.
- [x] Opções dos assistentes em linhas separadas, apenas na exibição.
- [x] Serena compacta e arrastável em espaço próprio acima da digitação.
- [x] Progresso compartilhado entre Trilha e barra lateral para o projeto ativo.
- [x] Testar cálculos e conferir as telas.

# Domínio e identidade no login
- [x] Substituir os endereços antigos por https://sejadesperta.lovable.app.
- [x] Exibir o sol acima do logo no login e na redefinição de senha.
- [x] Validar as telas e confirmar a ausência dos domínios antigos.

# Importação em lote de alunas
- [x] Função import-students só para administradora, com regras de acesso testadas.
- [x] Página /admin/importar com pré-visualização, lotes de 100 e resultado por linha.
- [x] Importação real das alunas antigas feita (461 contas).

# E-mails para as alunas migradas
- [x] Página /admin/aviso com teste, envio em lotes, registro por aluna e retomada.
- [x] E-mail de boas-vindas da migração (vitalícia e anual) no lugar do e-mail de senha, com teste em /admin/importar.
- [ ] Enviar o aviso prévio e, na segunda, as boas-vindas (aguarda a Juliana).
- [ ] Aumentar a validade do link de criar senha para 24h (aguarda a Juliana, nas configurações de usuários).

# Ajustes antes da aula
- [x] Trocar de projeto em Projetos, com indicação do ativo.
- [x] Dados do negócio enviados aos robôs.
- [x] Clara sem o botão "refazer diagnóstico".
- [x] Meu plano, progresso em etapas e cancelamento em Configurações.
- [x] Senha mínima de 6 caracteres nas duas telas.
- [x] Teste antigo das opções a/b/c do chat atualizado.

# Ajustes após o teste Sofia → Alice → Lira
- [x] Sofia: esconder marcadores [[...]] na tela e nas cópias.
- [x] Sofia: revelar a trilha na mesma resposta da 6ª pergunta (testar com a Anthropic).
- [x] Alice: trecho da abertura sobre a logo.
- [x] Lira: revisão como especialista em áreas técnicas.
- [x] Botão de copiar em cada resposta de robô.
- [x] "Baixar meu e-book em PDF" no chat da Lira.
- [x] Segurança: item crítico (lista das trilhas no app) aceito pela Juliana: nomes e ordem não são segredo; prompts ficam só no servidor.

# Correções da verificação de segurança completa
- [x] Senha temporária forte gerada no servidor no cadastro manual.
- [x] Ordem das etapas exigida no servidor (conversar, concluir, pular).
- [x] Acesso encerrado: leitura liberada, envio/conclusão/PDF bloqueados também no servidor.
- [x] Pastas "depoimentos" e "robos" sem listagem pública.
- [ ] Conta de teste "Teste Segurança" (teste.seguranca.desperta@example.com), inativa: aguarda a Juliana dizer se quer que seja apagada.
