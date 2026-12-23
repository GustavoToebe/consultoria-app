# Prévia "O que o aluno vê" (Recebimento)

Situação: Em andamento · Onde: branch previa-recebimento-22-12 · Atualizado: 22/12/2026

## Objetivo
O treinador vê em Financeiro › Recebimento a mesma tela que o aluno vai ver, com a forma de pagamento que está configurando, antes de salvar.

## Decisões
| # | Decisão | Valor | Quem decidiu |
| --- | --- | --- | --- |
| D1 | Aparelhos | O seletor Web, iPhone e Android sai: com as chaves das lojas ligadas (padrão), os três são iguais. Chave desligada vira uma linha de texto | Gustavo, 22/12 |
| D2 | Peças | As do aluno (`ConteudoDoMeuPlano`, `ConteudoDoAcessoPausado`), nunca uma cópia | Gustavo, 22/12 |
| D3 | Situações | A vencer, Vencida, Acesso pausado, Paga | Gustavo, 22/12 |
| D4 | Em aberto a vencer | Neutro na tela do aluno; vermelho só na vencida; valores tabulares sem mono | Gustavo, 22/12 |
| D5 | Pix | "Copiar código Pix", o botão que o aluno tem hoje; a chave nunca aparece escrita | Peça real do aluno |
| D6 | Três colunas | As formas esticam só até o fim do meio (11/12); a prévia fica fora dessa linha, porque muda de altura com a situação | Execução, 22/12 |

## Passos
- [ ] 1. Peças do aluno sem busca, exemplo em `dominio/previaDoRecebimento`, prévia nova e testes — commit/run: —

## Fora do escopo
- API, contrato e qualquer forma de recebimento nova.

## O que ficou para trás
- Nada.
