# Arraste igual nos três editores

Situação: Em andamento · Onde: branch `arraste-editores-21-12` · Atualizado: 22/12/2026

## Objetivo
Treino, Dieta e Mobilidade reordenam do mesmo jeito: a mesma alça, o mesmo movimento, o teclado, "Mover para…" e Desfazer.
Substitui as decisões 1 e 2 de `arrastar-sessoes-do-treino.md` (chip sem alça e alça só na aba aberta).

## Decisões
| # | Decisão | Valor | Quem decidiu |
| --- | --- | --- | --- |
| 1 | Alça | em tudo que arrasta, à esquerda; some com um item só e em somente leitura | Gustavo |
| 2 | Regra do soltar | não muda: só a ordem; o dia fixo viaja com a sessão | Gustavo ("não mude a regra") |
| 3 | "Mover para…" | lista posições, porque o soltar não troca o dia | Claude |

## Passos
- [x] 1. Peça única, os três editores, jest e e2e — commit: —
- [x] 2. Arrastar entre grupos (branch `arraste-e-rascunho`, 01/01): exercício até a aba de outra sessão (a mesma função do "Mover para
  outra sessão…") e alimento até outra refeição (`dominio/dieta.moverAlimentoParaRefeicao`, fim da primeira opção, sem recalcular;
  também no ⋯), com teclado e Desfazer; peça em `ui/ArrasteDaLista` (`fora`, `DestinoDeArraste`) — commit: —

## Fora do escopo
- Arrastar bloco de cardio, item de mobilidade, suplemento ou substituto para outro grupo.

## O que ficou para trás
- Resolvido (pedido de 31/12): na tela do aluno, no "Ver como o aluno" e no PDF, sessão com dia fixo segue a ordem do dia
  (`sessoesDaSemana`); a ordem do arraste vale para as sem dia. Nada mudou no código.
- Com um item só na lista não há alça (decisão 1): para outro grupo, vale o ⋯.
- Gesto no aparelho nativo não conferido.
