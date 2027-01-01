# Menos cliques no dia a dia

Situação: Em andamento · Onde: branch `menos-cliques-1-11` · Atualizado: 31/12/2026

## Objetivo
Encurtar os caminhos que o treinador repete todo dia, sem tirar os que já existem e sem encurtar confirmação de pagamento, publicar, excluir ou finalizar pasta.

## Decisões
| # | Decisão | Valor | Quem decidiu |
| --- | --- | --- | --- |
| D1 | A busca global acha alunos | pelo `GET /alunos` de sempre, com `ALUNO_LER`; telas primeiro, alunos embaixo | pedido (31/12); a ordem é da execução |
| D2 | Últimos alunos abertos | só em memória; nome de aluno não vai para o aparelho | execução |
| D3 | "Para revisar" e "Atrasados" em cima da lista | o mesmo filtro Atualização do painel; muda a D10 de `filtros-laterais.md` só para os dois | pedido (31/12) |
| D4 | Lista que falhou ou ainda carrega | o Resumo nunca oferece "Criar": criaria um segundo plano | execução |

## Passos
- [ ] 1. Achar e abrir o aluno (PR 1): busca, lupa no Início, Treino/Dieta/Mobilidade no Resumo, WhatsApp e "Marcar compromisso" na ficha — commit/run: —
- [ ] 2. Dois filtros à vista em Alunos (PR 11) — commit/run: —
- [ ] 3. WhatsApp na linha da lista de Alunos (PR 1): `telefone` no `AlunoResumo` do `GET /alunos` e botão antes do lápis — commit/run: —

## Evidência
Toques contados em `app/e2e/menos-cliques-aluno.spec.ts`, em 390 e 1366 px, pelo caminho antigo e pelo novo no mesmo app.

## Fora do escopo
- Repetir cardio, WhatsApp do Sem registro e escolher vários exercícios (já existem).

## O que ficou para trás
- Nada.
