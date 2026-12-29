# WhatsApp: histórico dos avisos para o treinador

Situação: Em andamento · Onde: branches `avisos-historico` (servidor) e `avisos-historico-telas` (telas) · Atualizado: 29/12/2026

## Objetivo
O treinador vê, na tela do WhatsApp e na ficha do aluno, o que foi enviado e por que algo não saiu.

## Decisões
| # | Decisão | Valor | Quem decidiu |
| --- | --- | --- | --- |
| 1 | Telefone e texto da mensagem | não aparecem | Gustavo (pedido de 29/12) |
| 2 | Quem vê | `WHATSAPP_ALTERAR` e `ALUNO_LER`, só os próprios alunos quando a trava estiver ligada | Claude, a confirmar |
| 3 | Índice novo | nenhum (histórico apagado em 180 dias) | Claude |
| 4 | Avisos de cobrança (`ANTES`, `NO_DIA`, `DEPOIS`) sem `FINANCEIRO_LER` | não aparecem na lista, no total, nos totais do mês nem na ficha; filtro na consulta | Gustavo (29/12) |
| 5 | Exportação do aluno sem `FINANCEIRO_LER` | também sem os avisos de cobrança (`financeiro` já sai em `omitidas`) | Claude, a confirmar |
| 6 | Lugar na tela do WhatsApp | cartão no topo, acima da conexão e dos modelos (é o que se consulta no dia a dia) | Claude, a confirmar |
| 7 | Data e hora mostradas | a de criação do aviso, a mesma que ordena e filtra na API, em Brasília | Claude, a confirmar |
| 8 | Ficha com o aviso desligado | "Desligados; só o aluno pode ligar": o servidor não distingue quem desligou de quem nunca ligou | Claude, a confirmar |
| 9 | Cor de "Não enviado" | neutra, com o motivo ao lado; vermelho só em "Falhou" | Claude, a confirmar |

## Passos
- [x] 1. Servidor: `GET /whatsapp/avisos` e `GET /alunos/{id}/avisos-pelo-whatsapp`, com testes da área — commit nesta branch
- [x] 1b. Servidor: aviso de cobrança só com `FINANCEIRO_LER` (histórico, ficha e exportação) — commit/run: —
- [x] 2. Telas, ajuda e e2e em 390 e 1280 px (sem `FINANCEIRO_LER`, o filtro de tipo não oferece os de cobrança) — `e2e/whatsapp-avisos-enviados.spec.ts` e `dominio/avisosEnviados.test.ts` passaram no PC em 29/12, sem commit ainda
- [ ] 3. Lote de integração: suítes completas, CI e deploy — commit/run: —

## Fora do escopo
- Ligar a chave do WhatsApp ou chamar a Meta.

## O que ficou para trás
- A descrição da permissão ainda diz só "conexão e modelos".
- Só quatro códigos de erro da Meta têm frase própria; conferir na documentação.
