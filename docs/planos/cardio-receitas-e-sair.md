# Bloco de cardio, receitas de cardio e "Sair sem salvar?"

Situação: Em andamento · Onde: branch `sair-sem-salvar-editores` (entrega 1) · Atualizado: 29/12/2026

## Objetivo
Manter o padrão das telas (mesmos campos, faixas e botões; não é redesenho) e melhorar três pontos para o treinador: a pergunta de
sair dos editores da pasta, o bloco de cardio e as receitas de cardio. Três entregas, cada uma no próprio PR, nesta ordem.

## Decisões
| # | Decisão | Valor | Quem decidiu |
| --- | --- | --- | --- |
| D1 | Um pendente na pasta | Cartão "Treino · N alterações" + nome da pasta; "Sair sem salvar", "Continuar editando", "Salvar e sair" | Gustavo, 28/12 |
| D2 | Dois ou mais | Uma linha por item com "Descartar" e "Salvar"; rodapé "Sair sem salvar", "Continuar editando", "Salvar tudo e sair" | Gustavo, 28/12 |
| D3 | Aviso nos dois | Com ícone, "O aluno só vê depois que você publicar." | Gustavo, 28/12 |
| D4 | Comportamento | Sem mudança: salvar grava só o rascunho, falha fica na linha, salvando nada fecha; `AvisoSairSemSalvar` das outras telas não muda | Gustavo, 28/12 |
| D5 | Frase do topo com um pendente | "Você tem alterações não salvas." (o nome da pasta vai só no cartão) | Claude (a confirmar; prévia não estava na pasta do pedido) |
| D6 | "Nome da pasta" | O mesmo de antes: o título do plano, que nasce com o nome da pasta | Claude (comportamento mantido) |

## Passos
- [ ] 1. "Sair sem salvar?" dos editores da pasta (`ui/GuardaDeSaida`, `AvisoSairPorItem`) — commit/run: —
- [ ] 2. Bloco de cardio: bloco novo sem vermelho até sair do campo, publicar ou "Ir à primeira pendência"; contínuo em três colunas com duração em
  `EscolhaSuspensa`; intervalado com seis campos iguais; desenho do treino em "Para o aluno" (peça nova em `ui/`, a partir de `fasesDoBloco`) — commit/run: —
- [ ] 3. Receitas de cardio: "Usar receita de cardio" e "Salvar como receita" na `FolhaUsarReceita`, séries e cardio nunca misturados, chave do
  intervalado, Planejamento com o editor de cardio, receitas prontas por migration só aditiva e idempotente (conferir a V023) — commit/run: —

## Fora do escopo
- APK novo e VPS (Gustavo). Redesenho de tela. Biblioteca de gráfico.

## O que ficou para trás
- Entrega 1 (29/12, sem commit): unitários passaram; e2e das quatro specs e conferência das capturas em 390 e 1280 px sem resultado no
  fechamento (fila do `pesado.sh`). Conferir antes do merge.
- Entrega 1: número do PR em `prs` da novidade `app/novidades/2026-12-29-sair-da-pasta.md` (preencher quando o PR existir).
