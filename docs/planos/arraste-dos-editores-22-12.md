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

## Fora do escopo
- Arrastar entre grupos (exercício para outra sessão, alimento para outra refeição): segundo PR.

## O que ficou para trás
- A tela do aluno, "Ver como o aluno" e o PDF ordenam as sessões pelo dia fixo (`sessoesDaSemana`): reordenar sessões com dias
  diferentes muda a ordem só no editor. Decisão do Gustavo.
- Gesto no aparelho nativo não conferido.
