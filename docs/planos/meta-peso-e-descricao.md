# Meta de peso em kg e descrição nos modelos

Situação: Em andamento · Onde: branch `meta-peso-e-descricao` · Atualizado: 28/12/2026

## Objetivo
A equipe define a meta de peso em kg e o cartão mostra quanto falta; modelos de treino e dieta ganham descrição (#18 e #63).

## Decisões
| # | Decisão | Valor | Quem decidiu |
| --- | --- | --- | --- |
| 1 | Fazer as duas | aprovado em 27/12 | Gustavo |
| 2 | Quem define a meta | só a equipe (`ALUNO_SENSIVEL_ALTERAR`); o aluno vê | Claude |
| 3 | Texto da linha | nunca afirma "meta atingida" | Claude |

## Passos
- [x] 1. Banco, API, contrato e domínio — commit desta entrega
- [x] 2. Telas (ficha, cartão de peso, editor de modelo) e ajuda, com guias PDF e JSON do assistente gerados — `e2e/meta-em-kg-e-descricao.spec.ts` (390/1280, claro/escuro) — commit/run: —
- [ ] 3. Revisão, renumerar migration se preciso, CI e merge — commit/run: —

## Fora do escopo
- Aluno definir a própria meta.

## O que ficou para trás
- Aluno sem nenhum peso registrado não vê a meta no app.
