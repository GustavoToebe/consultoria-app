# Over: anel de créditos e leitura do plano grande

Situação: Em andamento · Onde: branch `over-plano-grande-23-12` (base `70524719e`) · Atualizado: 23/12/2026

## Objetivo
Trocar o número de créditos do topo da conversa por um anel que esvazia, com o detalhe no clique, e fazer o Over conseguir
ler um treino ou uma dieta grande inteiros, sem o erro "resultado grande demais".

## Decisões
| # | Decisão | Valor | Quem decidiu |
| --- | --- | --- | --- |
| 1 | Topo da conversa | Só o anel de 22 px, sem número; alvo de 44 px; o nome acessível continua "Créditos: 989" | Gustavo, 23/12 |
| 2 | O que o arco mostra | Quanto **resta**: cheio em 100%, vai esvaziando | Gustavo, 23/12 |
| 3 | Cor | `sucesso` de 50% para cima, `atencao` de 20% a 49%, `perigo` abaixo de 20% (antes: neutro, âmbar < 10%, vermelho em 0) | Gustavo, 23/12 |
| 4 | Zerado, carregando e erro | Zerado: só o trilho, vermelho e fino. Carregando ou erro: trilho neutro | Gustavo, 23/12 |
| 5 | Detalhe | "Créditos", barra na cor do anel e "98% disponível. 989 de 1.000 · Renova em 01/01/2027" | Gustavo, 23/12 |
| 6 | Peças | `ui/AnelProgresso` aceita a cor do trilho; `ui/DicaDeTexto` aceita um desenho entre o título e o texto. Sem peça nova | Gustavo, 23/12 |
| 7 | Leitura do plano | Resumo primeiro (dias, exercícios, contagem de séries) e um dia por vez; o limite de 12.000 caracteres não sobe | Gustavo, 23/12 |

## Passos
- [x] 1. Regra `dominio/agente.creditosParaTela` (tom e fração que resta) — commit/run: —
- [x] 2. `AnelProgresso`, `DicaDeTexto` e `PainelDoAgente` (janela, coluna e folha do celular) — commit/run: —
- [x] 3. Testes: jest da regra, das cores e da peça; e2e do assistente em 390 e 1280, claro e escuro — commit/run: —
- [ ] 4. API: leitura do treino e da dieta em resumo + um dia por vez, com a medida de antes e depois — commit/run: —

## Fora do escopo
- Aviso ativo de créditos acabando e compra de créditos: ficam em [assistente-operacional-ia.md](assistente-operacional-ia.md).

## O que ficou para trás
- Nada até aqui.
