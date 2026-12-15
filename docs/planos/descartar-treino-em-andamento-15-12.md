# Descartar treino em andamento (Início do aluno)

Situação: Em andamento · Onde: branch `front/descartar-treino-em-andamento` · Atualizado: 15/12/2026

## Objetivo
O aluno descarta, no Início, o treino que ficou "em andamento" sem perder o que já fez: as séries marcadas continuam
registradas. Pedido do Gustavo (15/12), via Coordenação: "Descartar treino em andamento → criar. Com confirmação, e as
séries já marcadas continuam registradas. […] descartar sem internet precisa sincronizar depois, sem o treino 'voltar'
quando a conexão voltar."

## Decisões
| # | Decisão | Valor | Quem decidiu |
| --- | --- | --- | --- |
| D1 | O que o descarte apaga | só o andamento: o início do treino. Séries, notas e o que já foi enviado ficam | Gustavo, 15/12 |
| D2 | Como o andamento não volta | marca do descarte no aparelho, no mesmo depósito dos inícios (`descartado|versão|sessão|dia` → instante), nas duas implementações do repositório, sem mudar o esquema; o treino só volta a estar em andamento com atividade depois da marca (nova série ou "Começar treino") | Claude, 15/12 (as séries do servidor chegam com `alteradoEm` no começo do dia, então a volta da internet não recria) |
| D3 | Onde | "Descartar treino em andamento" no cartão Hoje ("Continuar treino") e na faixa "Treino em andamento", com `PainelConfirmacao`; a barra, o "Ainda treinando?" e o "Descartar e começar o novo" passam a seguir a mesma regra (não desmarcam mais) | Gustavo, 15/12 (D3 parte da barra: consequência da regra única) |

## Passos
- [ ] 1. Regra (`dominio/treinoEmAndamento`), repositório e `AlunoProvider.descartarTreino` — commit: —
- [ ] 2. Botões no Início com confirmação; jest e e2e; PR e merge — run: —

## Fora do escopo
- Nada vai ao servidor: o andamento só existe no aparelho.

## O que ficou para trás
- —
