# Over sabe o sistema

Situação: Em andamento · Onde: branch `over-sabe-o-sistema-23-12` · Atualizado: 23/12/2026

## Objetivo
O assistente responde qualquer dúvida de uso do Overtraining (treinador e o que o aluno vê) com o passo a passo da Ajuda,
em vez de dizer que não sabe.

## Decisões
| # | Decisão | Valor | Quem decidiu |
| --- | --- | --- | --- |
| 1 | Fonte | A Ajuda (`app/src/ajuda/conteudo.ts`), gerada para `api/src/main/resources/ajuda/ajuda-do-assistente.json` | Gustavo, 23/12 |
| 2 | Escopo | Toda pergunta sobre o app; as travas seguem valendo para ações e dados | Gustavo, 23/12 |
| 3 | Busca | Por palavras (sem acento, plural, sinônimos curtos), até 5 tópicos e cerca de 6.000 caracteres; sem IA própria | `executor` |
| 4 | Recurso desligado | Tópico com `requer` não sai; o resultado nomeia o que está desligado | `executor` |

## Passos
- [x] 1. Gerador, espelho com teste, ferramenta `buscar_ajuda`, prompt e textos da Ajuda (gamificação, automações, Google Agenda, domínio de e-mail, nomes dos grupos do menu) — commit/run: —
- [ ] 2. PR com a CI verde — commit/run: —

## Fora do escopo
- Ferramentas de dados do que o Over ainda não lê (gamificação do aluno, agenda, retornos, desafios, automações, financeiro).

## O que ficou para trás
- Conferir com o provedor de verdade, em produção, se o modelo busca antes de responder.
