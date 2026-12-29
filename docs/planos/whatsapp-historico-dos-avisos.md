# WhatsApp: histórico dos avisos para o treinador

Situação: Em andamento · Onde: branch `avisos-historico` · Atualizado: 29/12/2026

## Objetivo
O treinador vê, na tela do WhatsApp e na ficha do aluno, o que foi enviado e por que algo não saiu.

## Decisões
| # | Decisão | Valor | Quem decidiu |
| --- | --- | --- | --- |
| 1 | Telefone e texto da mensagem | não aparecem | Gustavo (pedido de 29/12) |
| 2 | Quem vê | `WHATSAPP_ALTERAR` e `ALUNO_LER`, só os próprios alunos quando a trava estiver ligada | Claude, a confirmar |
| 3 | Índice novo | nenhum (histórico apagado em 180 dias) | Claude |

## Passos
- [x] 1. Servidor: `GET /whatsapp/avisos` e `GET /alunos/{id}/avisos-pelo-whatsapp`, com testes da área — commit nesta branch
- [ ] 2. Telas, ajuda e e2e em 390 e 1280 px — commit/run: —

## Fora do escopo
- Ligar a chave do WhatsApp ou chamar a Meta.

## O que ficou para trás
- Avisos de cobrança aparecem para quem tem `WHATSAPP_ALTERAR` sem `FINANCEIRO_LER` (decisão do Gustavo).
- A descrição da permissão ainda diz só "conexão e modelos".
- Só quatro códigos de erro da Meta têm frase própria; conferir na documentação.
