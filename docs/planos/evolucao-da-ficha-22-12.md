# Evolução da ficha: período único, progresso em lista e fotos por data

Situação: Em andamento · Onde: branch `evolucao-22-12` · Atualizado: 22/12/2026

## Objetivo
Na aba Evolução da ficha o treinador escolhe o período uma vez, vê o progresso de todos os exercícios de relance e acha as fotos
de cada data com o peso daquele dia.

## Decisões
| # | Decisão | Valor | Quem decidiu |
| --- | --- | --- | --- |
| E1 | Período padrão da aba | 12 meses (o que os exercícios já mostravam) | Execução, a confirmar |
| E2 | Regra da tendência | Epley, último dia × primeiro; mesma carga = repetições; até 2% = estável | Pedido (regra única), fórmula da execução |
| E3 | Cor da tendência e da diferença de peso | Neutra: a seta e o sinal dizem o sentido | Pedido (peso) e design 4.5 |
| E4 | Período da aba nas fotos | Só entra no filtro depois de a pessoa escolher um, para não esconder foto antiga | Execução, a confirmar |
| E5 | Peso do dia das fotos | O mesmo `registro_peso`; o que o aluno informou é só leitura | Pedido |

## Passos
- [x] 1. Período único, progresso em lista com detalhe e esforço e duração em barras — commit/run: —
- [x] 2. Fotos: data lida no aparelho, peso do dia, blocos por data e filtros — commit/run: —
- [x] 3. API (241 testes das classes tocadas em 22/12): `registradoPeloAluno` no `PesoResponse` e 409 `PESO_DO_ALUNO`; no app, peso do dia só leitura nas fotos e em "Finalizar pasta", mensagem ao aplicar o peso da anamnese — commit/run: —

## Fora do escopo
- Histórico do aluno: continua com a seleção de exercícios.

## O que ficou para trás
- Epley exagera acima de ~12 repetições (`dominio/tendenciaDoExercicio`): trocar a fórmula se o Saraiva pedir.
