# Notas para ver: rodapé "Ver todas" e o selo Dor

Situação: Em andamento · Onde: branch `notas-para-ver-23-12` · Atualizado: 23/12/2026

## Objetivo
No Início do treinador, o "Ver todas" das notas vira o rodapé do quadro (o mesmo em todos os cartões que têm "Ver todos" ou
"Ver ... completa") e nenhuma nota que fala de dor fica sem o selo nem atrás das outras.

## Decisões
| # | Decisão | Valor | Quem decidiu |
| --- | --- | --- | --- |
| 1 | Rodapé | Linha fina, 16 px em cima e embaixo dela, texto alinhado à esquerda com os cartões, sem margem negativa; um componente só (`treinador/painel/RodapeVerTodos`) | Gustavo, 23/12 |
| 2 | Botão do rodapé | Sem borda parado, fundo suave no hover; anel de foco só pelo teclado, inteiro dentro do quadro, e apagado ao fechar a janela aberta com o mouse | Gustavo, 23/12 |
| 3 | Contagem | Exata, do `totalParaVer` da API; "+" só no que se conta na lista cortada em 50 | Gustavo, 23/12 |
| 4 | Quando aparece | Só com mais notas do que as mostradas | Gustavo, 23/12 |
| 5 | Regra do selo | Por palavras, no servidor (`DorNaNota`), sem IA, com negação; na dúvida, marca | Gustavo, 23/12 |
| 6 | Ordem | Com selo primeiro, da mais nova à mais antiga, no Início e na janela; o grupo do aluno entra pela nota de dor mais nova dele | Gustavo, 23/12 |
| 7 | Altura dos cartões | A borda já era de 1 px em todos: os 2 px vinham do selo (22 px) na linha do exercício (20 px); toda linha de exercício passa a reservar a altura do selo | Medido no código, 23/12 |

## Passos
- [ ] 1. API: regra do selo, `totalParaVer` e dor antes do corte — commit/run: —
- [ ] 2. App: rodapé compartilhado, total exato, dor primeiro e alturas iguais — commit/run: —
- [ ] 3. Testes: 0, 1, 6, 7 e 45+ notas, foco, alinhamento e larguras de 360 a 3440 — commit/run: —

## Fora do escopo
- O anel de foco que fica aceso depois do mouse nos outros botões que abrem uma `Folha` (peça compartilhada `ui/Folha`).
- A ordem de "Já vistas", que continua pelo visto mais recente.

## O que ficou para trás
- —
