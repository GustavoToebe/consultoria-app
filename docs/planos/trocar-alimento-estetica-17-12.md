# Trocar alimento: estética do cartão, do topo e do painel

Situação: Em andamento · Onde: branch `ajuste-trocar-alimento` · Atualizado: 17/12/2026

## Objetivo
O modal "Trocar alimento" fica mais fácil de ler: a diferença de P, C e G ganha cor pela regra do Gustavo, o candidato vira um cartão com a quantidade em destaque, o topo guarda o item de hoje e o "Manter", e o painel de filtros usa uma coluna.

## Decisões
| # | Decisão | Valor | Quem decidiu |
| --- | --- | --- | --- |
| 1 | Cor da diferença de P, C e G | de −10 a +10 g neutro; acima de +10 vermelho (▲); abaixo de −10 verde (▼); limite em `LIMITE_DA_DIFERENCA_DE_MACRO_G`, conferido pelo número que a tela mostra (inteiro) | Gustavo, 17/12 |
| 2 | Diferença de calorias | inteiro; menos de 5 kcal em módulo = "≈ mesmas calorias"; nunca decimal | Gustavo, 17/12 |
| 3 | Casca compartilhada com o "Trocar exercício" | só o "Trocar alimento" usa o topo fixo, a barra em uma linha e o "Limpar filtros" fora do cabeçalho do painel (props opcionais da `FolhaDeEscolhaDaBiblioteca`) | Gustavo, 17/12 |
| 4 | Grupos repetidos da biblioteca ("Carnes" × "Carnes e derivados", "Alimentos", consultoria × TACO) | só proposta; nenhum dado é renomeado nem juntado sem aprovação | Gustavo, 17/12 |

## Passos
- [x] 1. Regra de cor e de calorias em `dominio/trocaPorEquivalencia.ts` (+ testes) — commit: neste PR
- [x] 2. Cartão do candidato e topo (`treinador/dieta/TrocaDeAlimento.tsx`) — commit: neste PR
- [x] 3. Barra em uma linha, contagem à direita, "Limpar filtros" uma vez e grupo em uma coluna — commit: neste PR
- [ ] 4. Juntar os grupos repetidos — aguarda a aprovação da proposta

## Fora do escopo
- Renomear ou juntar grupos de alimento nos dados.

## O que ficou para trás
- Proposta de agrupamento dos grupos: aguarda o Gustavo (ver Pendências soltas no README).
