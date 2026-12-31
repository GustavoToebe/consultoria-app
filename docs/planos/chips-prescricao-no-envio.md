# Chips nos atalhos da "Prescrição no envio"

Situação: Em andamento · Onde: branch `front/chips-prescricao-no-envio` (worktree `chips-prescricao`) · Atualizado: 15/12/2026

> **Substituído em 29/12** por [prescricao-no-envio-22-12.md](prescricao-no-envio-22-12.md) (P11 a P19): os atalhos saíram do painel. O chip continua: agora é o próprio seletor de sessões do editor, um dia por vez. O módulo dos chips compactos (D7) foi removido.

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
| D7 | Chips compactos dos dias (15/12) | quando os completos não cabem todos na faixa, todos viram compactos juntos: ícone do tipo, dia curto e a contagem na caixinha ("Qui" e o 6, o "Qui · 6" do pedido); o nome na dica e no nome acessível; o `DESCANSO` sem número. A troca é pela medida (`onLayout` da faixa contra a largura medida dos chips completos, guardada por assinatura do conteúdo e do tamanho do texto, `dominio/chipsCompactos.compactarChips`), sem largura fixa; só a medida do completo entra na conta, então não oscila. O ícone fica sempre (no descanso é o único sinal; sem ele os sete também não caberiam em 1280). Refeições, momentos e o editor não mudam | Pedido do Gustavo; desenho, Claude |
| D8 | Sessão sem dia | compacto = o dia no começo do nome ("Quinta - Costas" → "Qui"); senão a letra da divisão no fim do nome ("Treino A" → "A", "Upper A1" → "A1"); senão as iniciais de até 3 palavras sem conectivos ("Full Body 1" → "FB1"); uma palavra, as 3 primeiras letras ("Inferiores" → "Inf"). Dois rótulos iguais no plano: todos viram a posição ("S1"…) | Claude |

## Passos
- [x] 1. Peça `ChipDaSessao` e o editor usando ela, sem mudança visual — commit/run: —
- [x] 2. Chips no painel (treino, dieta, momentos) e destaque que acompanha a rolagem — commit/run: —
- [x] 3. e2e `prescricao-chips.spec.ts` e ajuste das asserções antigas que liam "Seg"/"R1" — commit/run: —
- [x] 4. Chips compactos dos dias (D7, D8): `dominio/chipsCompactos.ts` com teste, `AtalhosDosBlocos` mede e compacta; e2e
  com o compacto em 390 e 1280 e o completo em 2560 (e a volta ao alargar) — branch `front/chips-compactos`, commit/run: —

## Asserções antigas que mudaram (pedido novo, não para passar)
- `revisao-da-atualizacao.spec.ts`: os atalhos não são mais só "Seg…Dom"/"R1…R6" (agora o chip com nome); o "Café da manhã" do
  cabeçalho da refeição ficou ambíguo com o do chip (o localizador passou a ser o do cabeçalho); "os sete cabem sem seta" em
  1280 (medido: 1348 px de conteúdo em 517 de faixa) virou o arrasto até o último; "cabem sem rolar" em 1920 (1218 em 1117)
  passou a valer só de 2560 em diante. Os nomes acessíveis ("Seg, ir para Segunda · …", "R6, ir para Ceia") não mudaram.

- 15/12 (passo 4), por causa do pedido: o "chip com ícone, dia, nome e a contagem" de `prescricao-chips.spec.ts` passou de
  390/1280 para 2560 (em 390 e 1280 os chips agora são compactos, com caso próprio); em `revisao-da-atualizacao.spec.ts`, os
  atalhos sem dia fixo em 390 e 1280 deixaram de mostrar o nome ("Segunda - Inferiores") e mostram o dia ("Seg"), com o nome
  na dica.

## Fora do escopo
- O app nativo (o atalho só existe na web, como antes).

## O que ficou para trás
- Perto do fim da página, o último dia que não chega à linha dos atalhos só fica destacado pelo clique (rolando à mão fica o
  anterior, que está no topo).
- Sessão sem dia fixo com o dia no nome ("Segunda - Inferiores") mostra o nome inteiro, sem o "Seg" à parte (como no editor).
