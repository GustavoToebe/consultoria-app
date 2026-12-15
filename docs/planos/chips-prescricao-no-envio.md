# Chips nos atalhos da "Prescrição no envio"

Situação: Em andamento · Onde: branch `front/chips-prescricao-no-envio` (worktree `chips-prescricao`) · Atualizado: 14/12/2026

## Objetivo
Os atalhos do painel "Prescrição no envio" (revisão da atualização) deixam de ser texto solto ("Seg", "R1") e passam a usar o
mesmo chip das abas de sessão do editor de treino: ícone, nome, dia ou horário e o contador na caixinha. O chip do bloco
que está à vista fica destacado e acompanha a rolagem. Só visual: clicar rola até o bloco, a faixa rola e o ícone de
expandir/recolher todos fica à direita.

## Decisões
| # | Decisão | Valor | Quem decidiu |
| --- | --- | --- | --- |
| D1 | Peça comum | `treinador/treino/ChipDaSessao` extraída do `SeletorDeSessoes` sem mudar o desenho; `testID="chip-de-sessao"`; fora de `ui/` para não virar mudança do design system | Claude (pedido do Gustavo) |
| D2 | Papel no painel | `button` (a faixa anda pelas setas por `[role=button]`), com `aria-current="location"` no destacado; no editor continua `tab` | Claude |
| D3 | Treino | ícone pelo tipo da sessão (o mesmo do editor), dia curto + nome, contagem de exercícios; folga apagada e, no `DESCANSO`, sem contagem, como no editor | Claude |
| D4 | Dieta | ícone de refeição, horário no lugar do dia, nome, kcal da opção A na caixinha (sem itens, sem caixinha); no estreito (`curto`) o nome vira "R1" e o nome inteiro fica na dica | Pedido do Gustavo |
| D5 | Suplementos e medicação | um chip por momento, com o número de itens, só com dois momentos ou mais; não recolhem (sem o ícone de recolher) | Pedido do Gustavo |
| D6 | Destaque | o bloco cujo topo passou da linha do topo grudado (o último deles); no fim da rolagem, o último bloco; clicar destaca o escolhido até ele sair da vista. Só na web | Claude |

## Passos
- [x] 1. Peça `ChipDaSessao` e o editor usando ela, sem mudança visual — commit/run: —
- [x] 2. Chips no painel (treino, dieta, momentos) e destaque que acompanha a rolagem — commit/run: —
- [x] 3. e2e `prescricao-chips.spec.ts` e ajuste das asserções antigas que liam "Seg"/"R1" — commit/run: —

## Asserções antigas que mudaram (pedido novo, não para passar)
- `revisao-da-atualizacao.spec.ts`: os atalhos não são mais só "Seg…Dom"/"R1…R6" (agora o chip com nome); o "Café da manhã" do
  cabeçalho da refeição ficou ambíguo com o do chip (o localizador passou a ser o do cabeçalho); "os sete cabem sem seta" em
  1280 (medido: 1348 px de conteúdo em 517 de faixa) virou o arrasto até o último; "cabem sem rolar" em 1920 (1218 em 1117)
  passou a valer só de 2560 em diante. Os nomes acessíveis ("Seg, ir para Segunda · …", "R6, ir para Ceia") não mudaram.

## Fora do escopo
- O app nativo (o atalho só existe na web, como antes).

## O que ficou para trás
- Perto do fim da página, o último dia que não chega à linha dos atalhos só fica destacado pelo clique (rolando à mão fica o
  anterior, que está no topo).
- Sessão sem dia fixo com o dia no nome ("Segunda - Inferiores") mostra o nome inteiro, sem o "Seg" à parte (como no editor).
