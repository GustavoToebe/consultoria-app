# Botões na cor de ação e seletor de cor

Situação: Em andamento · Onde: branch `botoes-acao-22-12` · Atualizado: 22/12/2026

## Objetivo
O aluno acha o próximo passo do treino na cor que escolheu e sabe quando é a atualização; o treinador escolhe a cor da agenda no mesmo seletor das tags, vendo como o evento fica.

## Decisões
| # | Decisão | Valor | Quem decidiu |
| --- | --- | --- | --- |
| B1 | Principal do treino do aluno | `Botao tipo="acaoCheia"`; o `primario` neutro continua no resto do app e no painel | Gustavo (pedido) |
| B2 | "Enviar" do cartão da atualização | Tonal (`acao`): o botão cheio do Início é o "Ver meu treino" | Execução, pela regra "um cheio por tela" |
| B3 | Cor livre da agenda | Coluna nula `cor_personalizada` (V203, só aditiva, sem CHECK); a API valida `#RRGGBB` | Gustavo (pedido); a forma é da execução |
| B4 | Nome de agenda repetido | O app avisa sem travar; a API ainda recusa (409) pelo índice único `ux_agenda_pessoal_nome` da V043 | Execução: tirar o índice não é migration aditiva |

## Passos
- [x] 1. Cor de ação cheia, cartão da atualização, prévia da cor, seletor compartilhado e cor livre da agenda — commit/run: —
- [ ] 2. Com o OK do Gustavo: migration `DROP INDEX ux_agenda_pessoal_nome` e as duas asserções de 409 do `AgendaCalendarioIntegrationTest`

## Fora do escopo
- Outros botões principais neutros do app do aluno (a lista foi entregue ao Gustavo) e os outros seletores de cor (Marca, tipo de série, Meu perfil).

## O que ficou para trás
- "Atualização do período" segue também em "Suas pendências", além do cartão do topo.
