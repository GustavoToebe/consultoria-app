# Ficha do aluno: avaliação física, alvenaria, chips do cabeçalho e troca de abas (14/12)

Pedido do Gustavo em quatro textos, (A) a (D), feitos em lotes separados nesta ordem (o D mexe na estrutura das abas e entra
por último). Cada lote tem commit e merge próprios. Base: `origin/main` `af58bc2e`. Worktree `.claude/worktrees/ficha-abcd`.

## Passos

| ID | O quê | Arquivos de escrita | Aceitação | Situação |
| --- | --- | --- | --- | --- |
| A | Evolução › Avaliação física: topo numa linha (Medida + interruptor à esquerda, 2 mini cartões de resumo à direita), legenda no canto do gráfico com o chip "iguais", sem a linha "Escala vertical", tabela lateral da altura do gráfico com rolagem e "Comparar" no cabeçalho, histórico com data + "Mais recente" + ⓘ numa linha, peso vazio com um traço, algarismos tabulares na fonte do app, títulos de bloco, estreito com o histórico rolando e a Data fixa | `treinador/avaliacao/*`, `treinador/CartaoAvaliacaoFisica.tsx`, `ui/GraficoLinha.tsx` (prop opcional), `e2e/avaliacao-fisica.spec.ts`, guarda | e2e do texto (A), guarda verde | ✅ (commit do lote A) |
| B | "Objetivo e observações": alvenaria em vez de esticar o último cartão, meta do peso com o padrão, observações com "Ver mais", guarda de área vazia interna | `aluno/inicio/ColunasMedidas.tsx` (props `assentar` e `ateABase`), `treinador/DadosDoAluno.tsx`, `treinador/BlocosDaFicha.tsx`, `app/treinador/alunos/[id].tsx`, `treinador/ResumoDoAluno.tsx`, `treinador/PesoELesoesNoResumo.tsx`, `treinador/CartaoFrequencia.tsx`, `e2e/ficha-alvenaria.spec.ts`, `e2e/sem-faixa-vazia.spec.ts`, `e2e/ficha-dados.spec.ts`, `e2e/tela-larga-ficha.spec.ts` | e2e do texto (B), guarda verde nas rotas de leitura | ✅ (commit do lote B) |
| C | Cabeçalho da ficha: chips com tempo relativo e dica com a data completa | `treinador/CabecalhoDaFicha`, `dominio/cabecalhoDaFicha` (+ teste), `app/treinador/alunos/[id].tsx` (`aoAbrirPlanos`), `e2e/ficha-cabecalho.spec.ts` | jest + e2e do texto (C) | ✅ (commit do lote C) |
| D | Troca de abas sem piscar, cache só em memória e pré-carregamento | `ui/useCarregar`, ficha | medições antes/depois, jest + e2e do texto (D) | pendente |

## Decisões

- A: os mini cartões são o resumo de hoje (`Resumo`) numa caixa no poço do cartão, para manter a cor da variação (azul na
  equipe); `CartaoDeIndicador` deixaria a variação neutra.
- A: no estreito o histórico deixa de ser "um cartão por avaliação" e vira a tabela com a coluna Data fixa e o resto rolando
  na horizontal (pedido do texto A, item 5).

- A: o ⓘ do histórico mostra só a observação (a avaliação não guarda quem registrou); sem observação, não aparece.
- A: no estreito, a coluna Data fixa tem 168 px e o "Mais recente" desce para baixo da data (ao lado, a coluna parada
  ocuparia metade da tela e cobriria o lápis).

- B (decisão do Gustavo, 15/12, pela Coordenação): as colunas da leitura acabam juntas sem esticar cartão com área vazia.
  Coluna com dois cartões ou mais: a sobra vai para os vãos entre eles. Coluna com um cartão só: ele estica, com o conteúdo
  no topo, sem inventar nada para preencher (o relatório diz onde). As larguras ficam as de sempre (3:2 e 1:1,2:1): na
  Ficha › Dados os cartões não trocam de coluna (`ColunasDaFicha espalhar`); Evolução e Acompanhamento em duas pilhas iguais
  usam a alvenaria pela altura medida (`ColunasMedidas` com `assentar` e `ateABase`; o 1º bloco abre a pilha da esquerda).
- B: o guarda reprova cartão da ficha com mais de 120 px vazios, menos o sozinho no contêiner (registrado à parte). A edição
  dos Dados (FormAluno: linhas de cartões da mesma altura, até 389 px vazios) e a aba Contratos (246 px, da sessão Contratos)
  ficam fora da checagem por ora: pendência, decisão desta sessão enquanto a Coordenação não respondeu.
- B: Resumo em três colunas (2560 em diante): Planejamento e Última medição esticam ao lado da Atividade recente; com
  `preencher`, o conteúdo fica no topo e o atalho ("Abrir pasta", "Ver evolução") no pé. Frequência ao lado da Água: os
  indicadores ficam no meio da sobra.

- C: sem o chip "Último treino". A ficha (`GET /alunos/{id}`) não traz o último registro (só a lista `GET /alunos` traz
  `ultimoRegistro`), e a frequência que a ficha já busca cobre só a semana passada e a atual; o chip pediria consulta nova
  (o texto C manda não criar). As faixas de severidade do "Sem registro" já existem (`treinador/semRegistro/coresDasFaixas`):
  quando a ficha ganhar o campo, o chip usa elas.
- C: hover do chip clicável sem opacidade (o `Selo` é sempre opaco); só o do plano é botão.

## Evidências

- A (15/12, base `af58bc2e`): ✅ tsc; ✅ eslint dos arquivos; ✅ jest `ui/GraficoLinha` e `treinador/avaliacao` (39);
  ✅ e2e `avaliacao-fisica.spec.ts` 47 passaram, 4 pulados (5 casos novos do texto A); ✅ `sem-faixa-vazia.spec.ts -g
  "Evolução"` (1, 3, 4 e 14 avaliações e a Revisão, 1280 a 3440, menu aberto e recolhido): 31 + 1 que estourou o tempo ao
  abrir a página com a máquina carregada e passou sozinho. Não conferido: tema areia (só claro e escuro nas capturas) e
  aparelho nativo (a coluna Data só fica parada na web).
- B (15/12, sobre `origin/main` `a8101e34`): ✅ tsc; ✅ eslint dos arquivos; ✅ jest `dominio/colunasDaFicha` e
  `colunasMedidas` (28); ✅ guarda `sem-faixa-vazia.spec.ts -g "Ficha( sem dados)? · "` 93 + as 20 de Dados de novo depois de
  marcar o cartão sozinho na coluna (95 rotas × menu aberto e recolhido); ✅ `ficha-alvenaria`, `ficha-dados`,
  `tela-larga-ficha`, `ficha-acompanhamento-colunas`, `ficha-resumo-em-cartoes`, `inicio-aluno` e `conta-do-aluno`: 155
  passaram, 41 pulados. Asserções reescritas pela decisão de 15/12: o vão de 24 px entre os cartões de cada coluna virou "o
  mesmo vão, de 24 px ou mais" (`ficha-dados` e `tela-larga-ficha`) e o Histórico em três pilhas, "abaixo do Plano" em vez de
  "24 px abaixo". Cartão sozinho esticado (relatado, sem preenchimento inventado): Dados sem financeiro nem sensível em
  2560/3440 (Configuração do acompanhamento 289 px, Acesso ao app 284 px), Acompanhamento sem treino na semana em 2560/3440
  (Evolução das respostas 244 px); Resumo em três colunas, Planejamento e Última medição com o atalho no pé; Frequência ao
  lado da Água, indicadores no meio. Não conferido: tema areia e aparelho nativo; a edição dos Dados e a aba Contratos
  (fora da checagem de 120 px, pendência).
- C (15/12, sobre a main com o B): ✅ tsc; ✅ eslint; ✅ jest `dominio/cabecalhoDaFicha` e `acessoAoApp` (51); ✅ e2e
  `ficha-cabecalho.spec.ts` 21 (ordem dos chips, tempo relativo com o relógio fixo, dica "18/11/2026 às 14:32", "Nunca entrou
  no app" e "Nenhum plano publicado", o chip do plano abre a aba Planos, 390 px sem passar da tela); ✅ guarda nas 95 rotas da
  ficha. Os testes do voltar do navegador usam o relógio de verdade (o histórico mede a espera com `Date.now`). Não conferido:
  tema areia e aparelho nativo (a dica só aparece no hover/foco da web).
