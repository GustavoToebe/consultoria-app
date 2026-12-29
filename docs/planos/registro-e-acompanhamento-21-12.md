# Overtraining — registro de treino e acompanhamento

Situação: Planejando · Onde: main · Atualizado: 21/12/2026

## Objetivo

Permitir que o aluno reproduza a montagem do aparelho sem fazer contas e sem acrescentar passos ao registro simples. Dar ao treinador meios de trazer alunos de outro sistema, acompanhar a turma e organizar desafios dentro da consultoria.

## Decisões

| # | Decisão | Valor | Quem decidiu |
| --- | --- | --- | --- |
| 1 | Ordem | Carga extra e unidades → aparelhos → automações → desafios → perfis | Gustavo, seguindo a ordem do relatório |
| 2 | Importação do vídeo 04 | Incluir na terceira entrega, antes de ativar boas-vindas para importados | Proposta |
| 3 | Montagem | Detalhes opcionais na execução. Manter kg como referência numérica e preservar os valores digitados | Proposta |
| 4 | Mensagens | Aviso privado, revisão pelo treinador ou envio automático no app, conforme a regra | Proposta |
| 5 | Desafios | Adesão voluntária, empate compartilhado e prazo extra de 48 h para sincronizar | Proposta |

As escolhas de produto abaixo são propostas para validação durante a implementação. Os vídeos são referências de fluxo. A numeração segue o índice da pasta Vídeo para análise.

## Passos

- [x] 1. Registrar carga adicional com unidades independentes (15 e 16) — regra, API (V168) e registro offline feitos nos commits 29e04df3b, 4e4b0da04 e 7af2eb100; telas (bloco "Carga extra" na série, rascunho, repetir, anterior, recordes, histórico e "Ver treino") nos commits 27005200a, 9152e764a e b1171e3a1 (locais); run da CI: pendente
  - Ajuste de 21/12 (decisões do Gustavo): "Adicionar carga extra" só em exercício de máquina (`MAQUINA`: máquina, polia, Smith), fora das placas, e nunca em Cluster/Rest-pause (`dominio/cargaEmPlacas.podeTerCargaExtra`; a montagem já gravada continua à mostra); o servidor já recusava extra em série com etapas, agora com o caso do Rest-pause no `CargaExtraNaExecucaoIntegrationTest`; e2e `carga-extra-e-academia.spec.ts`. Branch `carga-extra-botao-21-12`, sem commit; run da CI: pendente

- [x] 2. Recuperar ajustes e anilhas por lado (18) — regra (`dominio/aparelho`, `RegrasDeMontagem`), API (V202 provisória, `execucao_serie.montagem`), offline (esquema 13) e tela ("Aparelho" na série aberta; histórico e "Ver treino"); commit: pendente; run da CI: pendente
- [ ] 3. Automatizar o acompanhamento e melhorar a importação por imagens (04) — commit/run: —
- [ ] 4. Criar desafios de comunidade com premiação (04) — commit/run: —
  - Feito em 22/12 na branch `desafios-22-12` (sem commit; run da CI: pendente): API (V220/V221), aba Desafios na Comunidade do treinador e do aluno, sino e mural. Padrões aprovados pelo dono (22/12): adesão voluntária, empate compartilhado, 48 h. Decisões da implementação a confirmar: fuso fixo de Brasília; critério único (treino concluído); "turma" = grupo da Comunidade ou todos; a revisão do resultado é só uma justificativa e não altera o placar; sem push; excluir o grupo apaga o desafio dele.
  - Revisão de 22/12: rotas classificadas na trava "só os próprios alunos" (cadastro aberto, como o mural; o placar mostra ao membro travado o nome completo só dos próprios); um desafio por transação na apuração; pod travado antes do desafio; o prazo de 48 h passa a olhar `atualizado_em` (treino editado depois do prazo, antes de congelar, deixa de contar, porque não há instante de conclusão gravado).
- [x] 5. Registrar perfil de resistência por série (17) — `montagem.perfil` (sem migration e sem mudar o esquema offline), posições na folha "Aparelho", recordes, "recorde na WS" e progresso separados por posição; branch `perfil-resistencia-22-12`; commit: pendente; run da CI: pendente

Entregar cada passo de ponta a ponta e validar antes do seguinte. O passo 2 usa a composição do 1 e o 5 usa a identidade do aparelho do 2. Os passos 3 e 4 compartilham a identificação da sessão concluída. O desafio deve funcionar mesmo sem nenhuma automação configurada.

### Preparação antes do primeiro passo

Conferir a base de implementação. Em 21/12, a árvore local em 43eaf96c5 tinha trabalho em curso em execução, sincronização, atenção e privacidade e divergia da referência local origin/main em 084869574. Preservar esse trabalho, conferir o que já foi incorporado e escolher o número livre da migration somente na implementação. Ler as regras completas dos módulos afetados e app/AGENTS.md antes de editar código.

### 1. Carga extra e unidades combinadas

**Experiência.** Em ExercicioAluno, manter carga e repetições como hoje. “Adicionar carga extra” revela base e adicional com seletores independentes de kg/lb, inicialmente na preferência do usuário. Exibir a soma antes de salvar. Permitir corrigir ou remover o adicional e reutilizar a composição anterior com um toque. Mostrar a composição original no detalhe do histórico do aluno e em “Ver treino” do treinador.

**Implementação.**

1. Estender dominio/unidadeDeCarga.ts com composição e testes de paridade Java/TypeScript. Usar 0,45359237 kg por libra, somar sem arredondamento intermediário e arredondar o resultado em kg uma única vez para duas casas. Validar unidades, precisão, valores finitos e limites do banco. Não transformar ausência em zero.
2. Acrescentar ao registro um detalhe opcional com modalidade, base e adicional, cada um com valor e unidade. Manter carga em kg para gráficos, recordes e progressão. A preferência de exibição nunca regrava os componentes. A API recalcula e recusa divergência por registro, preservando os demais do lote.
3. Cobrir ExecucaoDtos, SincronizacaoService, ExecucaoSerie, ExecucaoUpsert e HistoricoService, tipos do app, repositorioLocal, repositorioSqlite, armazenamento web e sincronizacao. Em Cluster e Rest-pause, vincular a composição à etapa que tem carga. Preservar a referência congelada e a regra atual de carga comum nula em séries parciais ou com cargas distintas.

**Aceite.** 230 lb + 2,5 kg resulta em 106,83 kg. 100 kg + 1,25 kg resulta em 101,25 kg e volta a 100 kg ao remover o extra. Fechar e reabrir offline, editar, reconectar e reenviar o lote duas vezes conserva uma única execução. Trocar a unidade do treinador não altera a montagem do aluno. Registrar uma série simples exige o mesmo número de ações de hoje.

### 2. Memória de aparelhos e anilhas

**Experiência.** Na mesma área de carga, “Aparelho” permite escolher ou cadastrar um equipamento por apelido, por exemplo “Inclinado A”. Oferecer banco, encosto e outros ajustes nomeados com posição e limite opcionais. Em “Anilhas por lado”, adicionar suportes identificados, quantidade e peso de cada anilha. Permitir copiar um lado para o outro e depois editar separadamente. Exibir o subtotal de cada lado explicitamente.

**Implementação.** Criar identidade estável por aluno e aparelho, disponível offline, independente do nome do exercício e da versão do plano. Associar o exercício da biblioteca ao aparelho usado. Gravar na execução uma cópia dos ajustes e da distribuição. Reutilizar a última montagem confirmada do mesmo aluno, exercício e aparelho pela data de execução, com desempate estável. Uma sincronização atrasada não deve substituir uma montagem mais recente. Renomear ou arquivar o aparelho preserva o histórico.

Separar os modos “Pino + extra” e “Anilhas”. Distinguir carga por lado de carga total em consultas, dicas, recordes e gráficos. Comparar somente registros de mesma modalidade e base de medida. Se só um lado foi informado, não inferir o outro. Se os lados diferirem, mostrar ambos sem gerar um recorde por lado ambíguo. Não acrescentar peso próprio da máquina.

**Aceite.** Banco 4/8, encosto 2/3 e suportes superior, central e inferior com 20 + 20 + 17,5 kg reaparecem como 57,5 kg por lado quando a montagem simétrica foi confirmada. Alternar entre aparelhos A e B do mesmo exercício, trocar de ciclo e voltar ao A offline recupera os ajustes corretos. Alterar a montagem de hoje não muda a de ontem.

### 3. Acompanhamento e entrada dos alunos

**3A · Regras e mensagens.** Partir de RegrasDeAtencaoService, AvaliadorDeAtencao, avisos do Início, PushService e preferências existentes. A regra POUCOS_TREINOS é avaliada na atualização. Para detectar ausência sem depender de uma resposta do aluno, consultar periodicamente as sessões concluídas e revalidar a situação antes do envio.

1. Criar “Automações” no painel do treinador. Permitir escolher modelo ou começar do zero, definir evento, intervalo, público individual, turma ou todos, destinatário, canal, horário e texto. Incluir prévia com primeiro nome, teste fictício, ativação, pausa e histórico de resultados. Validar variáveis permitidas no servidor.
2. Entregar primeiro o aviso privado por ausência com ação de revisar e contatar. Depois habilitar boas-vindas no primeiro acesso, elogio por sessão concluída, contato após N dias sem treino, pergunta semanal com resposta privada e aniversário. Diferenciar aviso ao treinador de mensagem ao aluno. Criar caixa privada no app com conversa vinculada ao envio e resposta visível à equipe autorizada.
3. Persistir eventos e entregas de forma transacional. Usar chave única por consultoria, regra, destinatário e ocorrência (sessão, aniversário anual, semana ou episódio de ausência). Reavaliar pausa, acesso, preferências, fuso e horário de silêncio antes de disparar. Encerrar o episódio ao voltar a treinar. Não disparar elogios retroativos de importações. Repetir falhas transitórias com limite e identificar casos de entrega incerta para conferência.
4. Usar push genérico para abrir o conteúdo autenticado. WhatsApp oficial apenas se configurado e com modelo permitido e adesão do destinatário. Manter a fila manual identificada como manual. Preservar os lembretes financeiros existentes sem duplicá-los.

  Entregue em 22/12 (branch `automacoes-22-12`; commit: pendente; run da CI: pendente): itens 1 a 3 e o push genérico do 4. Canal: app com push genérico; WhatsApp só manual (o envio oficial pela Meta não foi ligado às automações). "Turma" é a tag de aluno.
  Revisão em 22/12 (commit: pendente): sem envio retroativo ao ligar, editar regra ligada desliga, trava da consultoria, pendência cancelada volta só para revisão, horário conferido a cada push e FK da regra (V224).

**3B · Importação por prints.** Reaproveitar TelaImportacao, EnvioDeArquivos, AreaDeSoltarArquivos, ConferirOArquivo e o processamento assistido. A web já aceita vários arquivos. Verificar a seleção múltipla no celular e completar a experiência de galeria. Agrupar e ordenar até dez imagens por lote dentro dos limites existentes. Manter JPG/PNG e prever conversão local de HEIC/WebP quando suportada, com erro claro por arquivo. Respeitar a configuração e o aviso de envio integral ao provedor.

  Entregue em 21/12 (branch `importacao-prints-21-12`; commit: pendente; run da CI: pendente), só no app: lote de até 10 imagens com ordem antes do envio, "Escolher da galeria" no celular, HEIC e WebP convertidos no aparelho e motivo por arquivo. Alunos, treino, dieta e peso já eram destinos do motor. Falta conferir a galeria num celular real.

Oferecer destinos para alunos, treinos, avaliações físicas e anamnese. Esta última aparece na chamada do vídeo e exige validar o mapeamento das perguntas. Conciliar páginas do mesmo registro, sinalizar duplicatas, mostrar a origem de cada campo e deixar dúvidas para revisão. Não inferir respostas nem vincular automaticamente pessoas pelo nome. Salvar treinos como rascunhos e separar gravação, convite e primeiro acesso. Com leitura por imagem indisponível, manter as alternativas de texto e planilha.

**Aceite.** Importar prints fictícios sobrepostos e uma imagem ilegível, corrigir só a página problemática e repetir a confirmação sem duplicar aluno ou treino. Nenhum convite ou mensagem sai na importação. Primeiro acesso gera uma única saudação. Duas execuções simultâneas do agendador geram um aviso por ocorrência. O aluno não vê o alerta privado do treinador. Uma regra pausada não envia pendências. A resposta semanal permanece privada.

### 4. Desafios com classificação e prêmio

**Experiência.** Dentro da Comunidade, criar, editar em rascunho, publicar e convidar uma turma. Informar título, descrição, critério, início, término, fuso, prêmio e regra de empate antes da adesão. Exibir participantes, treinos somados, prazo e posição. Reaproveitar o mural para a chamada e o resultado. O treinador registra a entrega do prêmio manualmente, sem alterar contrato ou cobrança.

**Implementação.** Reusar membros, turmas, privacidade e visual da comunidade. Manter a posição individual por XP de ComunidadeService separada do placar por sessões. Criar desafio, participação e apuração com chave única por desafio e sessão concluída. Contar pela data de execução a partir da adesão, com início inclusivo e fim exclusivo no fuso do desafio. Um treino com várias séries vale uma sessão. Descartes, duplicatas e sessões fora do período não pontuam.

Congelar critério e prêmio ao abrir adesões. Durante as 48 h propostas após o fim, marcar o resultado como provisório e recalcular correções e sincronizações válidas. Depois, congelar o resultado e registrar eventual revisão justificada pelo treinador. Compartilhar colocação em empate e exigir que o prêmio descreva como será dividido. Restringir o placar aos participantes e equipe autorizada, respeitando perfil reservado e saída do grupo. Não expor cargas, fotos ou dados de saúde.

**Aceite.** Reproduzir sete participantes e 19 treinos válidos. Verificar empate, virada de dia, adesão tardia, reenvio, sessão offline recebida dentro e fora da tolerância, cancelamento e acesso de outra turma. O XP geral não muda por entrar no desafio.

### 5. Perfil de resistência por série

**Experiência.** Em aparelhos compatíveis, configurar as posições da alavanca de resistência (came) com a numeração ou os nomes da máquina. Sugerir a última posição como opção editável. Permitir substituir por série sem alterar as anteriores. Manter a tela simples nos demais aparelhos.

**Implementação.** Estender o cadastro e a cópia histórica do passo 2 com identificador e rótulo da posição. Exibir em “Ver treino”, histórico e comparação por aparelho e perfil. Sinalizar mudança de posição e evitar comparar recordes de perfis diferentes como equivalentes. Não converter perfis em carga nem assumir que todas as máquinas têm cinco posições.

**Aceite.** Registrar offline 10 repetições com 65 kg no perfil 5 e 9 com 65 kg no perfil 3. Após sincronizar, aluno e treinador veem as duas posições corretas. Renomear o perfil não altera o registro anterior. Perfil ausente permanece sem informação.

## Validação de cada entrega

- Conferir as regras em docs/regras para dados do aluno, execução, importação, integrações, comunidade, migrações e telas afetadas. Atualizar os arquivos correspondentes junto com a funcionalidade. Registrar commit e pendências no fechamento de cada passo.
- Autorizar leituras e escritas na API por permissão e consultoria obtidas no servidor. Filtrar SQL nativo explicitamente. Aluno acessa só os seus registros e a projeção autorizada da comunidade. Testar dois alunos e duas consultorias, 404 entre consultorias, exportação, anonimização, limpeza local no logout e ausência de dados sensíveis em logs. Manter o plano publicado imutável.
- Testar web, Android e iOS com dados fictícios e provedores simulados. Rodar npm run typecheck, npm run lint e npm test em app/ e mvn verify em api/ quando alterada. Rodar e2e completa nas mudanças de contrato, permissões, migrations e demais casos previstos no AGENTS.md. Ampliar unidade-de-carga, concluir-treino, regras-de-atencao e comunidade e cobrir a importação com arquivos fictícios.
- Acompanhar, em contagens agregadas, falhas de sincronização, reutilização de ajustes, envios duplicados, correções na conferência de prints e divergências de classificação. Comparar com a situação anterior antes de ampliar o fluxo.

## Fora do escopo

- Chat geral independente das automações, entrega financeira automática de prêmios, simulação biomecânica e recomendações de carga. O plano cobre a conversa vinculada às mensagens, o controle da premiação e o registro informado pelo aluno.

## O que ficou para trás

- Passo 2, escolhas a confirmar: (1) a lista de aparelhos vive só no aparelho do aluno (como a academia); em outro celular volta só a última montagem do exercício, pelo pacote; (2) recordes, progressão e gráficos seguem pela carga total em kg, sem separar por modalidade ou aparelho (a comparação por aparelho entra no passo 5); (3) pesos das anilhas só em kg; (4) com um lado só informado a carga não é calculada.
- 3B: destino avaliação física na leitura assistida não existe no motor (pede formato novo na IA e gravação na API).
- 3B: destino anamnese não implementado (validar o mapeamento das perguntas é decisão de produto).
- 3B: corrigir ou reenviar só a página problemática exige rota por arquivo (hoje a sessão não remove nem relê um arquivo).
- 3B: conciliação de páginas além da junção por aluno, aviso de duplicata entre páginas e origem de cada campo exigem mudança no contrato da leitura.
- 3B: reduzir no aparelho o JPG ou PNG acima de 900 KB escolhido em arquivo ou arrastado (hoje só pela galeria) é decisão de produto (legibilidade).
- 3A: envio automático por WhatsApp oficial (modelo aprovado e adesão), nova tentativa do push e conferência de entrega incerta, retenção das mensagens e sobreposição com o aviso "para quem sumiu" (quem liga os dois manda dois avisos).
- Passo 5, limites: (1) as posições da alavanca ficam no cadastro do aparelho do aluno; em outro celular volta só a posição usada na última montagem, e recadastrar gera identificador novo (os recordes recomeçam nessa posição); (2) o "Ver treino" lista as montagens do exercício na ordem das séries, sem numerar cada uma; (3) sem posição informada a série forma um grupo próprio de recordes, separado das que têm posição.
- Passo 4 ainda não entregue. Validar com o treinador os padrões propostos de empate, tolerância offline e apresentação de cargas assimétricas antes de fechar as respectivas regras.
