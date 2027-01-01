# Menos cliques no dia a dia

Situação: Em andamento · Onde: branch `menos-cliques-2-7` (partes 1 e 11 já na `main`) · Atualizado: 01/01/2027

## Objetivo
Encurtar os caminhos que o treinador repete todo dia, sem tirar os que já existem e sem encurtar confirmação de pagamento, publicar, excluir ou finalizar pasta.

## Decisões
| # | Decisão | Valor | Quem decidiu |
| --- | --- | --- | --- |
| D1 | A busca global acha alunos | pelo `GET /alunos` de sempre, com `ALUNO_LER`; telas primeiro, alunos embaixo | pedido (31/12); a ordem é da execução |
| D2 | Últimos alunos abertos | só em memória; nome de aluno não vai para o aparelho | execução |
| D3 | "Para revisar" e "Atrasados" em cima da lista | o mesmo filtro Atualização do painel; muda a D10 de `filtros-laterais.md` só para os dois | pedido (31/12) |
| D4 | Lista que falhou ou ainda carrega | o Resumo nunca oferece "Criar": criaria um segundo plano | execução |
| D5 | Cartão Hoje | "Começar treino" leva direto ao primeiro exercício por fazer; "Ver a lista" ao lado abre a lista do dia; "Continuar" e "Ver resumo" não mudam | pedido (31/12) |
| D6 | ✓ da próxima refeição no Início | só com a marcação ligada e refeição com horário (a ordem do dia não se adivinha); marcada, fica à vista com o ✓ até o horário passar | pedido; o horário é da execução |
| D7 | Marcar vários alimentos | peça `treinador/EscolhaDeVarios` (seleção e rodapé), sem depender da folha da biblioteca, para o item 9 usar em suplementos e ergogênicos; trocar continua um por vez | pedido (31/12) |
| D8 | "Enviar e abrir a próxima" | só em atualização aberta por uma lista; "Enviar feedback" continua, como secundário | pedido (31/12) |
| D9 | Última aba do Financeiro | preferência do aparelho; `?aba=` manda e também é guardada | pedido (31/12) |
| D10 | "Registrar pagamento" na linha | abre a mesma revisão de antes, com a mesma confirmação; continua no ⋯ | pedido (31/12) |
| D11 | Atalhos do Perfil | as favoritas primeiro, cada tela uma vez, só com a permissão | pedido (31/12) |

## Passos
- [ ] 1. Achar e abrir o aluno (PR 1): busca, lupa no Início, Treino/Dieta/Mobilidade no Resumo, WhatsApp e "Marcar compromisso" na ficha — commit/run: —
- [ ] 2. Dois filtros à vista em Alunos (PR 11) — commit/run: —
- [ ] 3. WhatsApp na linha da lista de Alunos (PR 1): `telefone` no `AlunoResumo` do `GET /alunos` e botão antes do lápis — commit/run: —
- [ ] 4. Início do aluno (PR 2): "Começar treino", "Ver a lista" e o ✓ da próxima refeição — commit/run: —
- [ ] 5. Trabalho repetido (PR 3): marcar vários alimentos e "Enviar e abrir a próxima" — commit/run: —
- [ ] 6. Financeiro (PR 4): última aba usada e "Registrar pagamento" na linha — commit/run: —
- [ ] 7. Atalhos no celular do treinador (PR 7) — commit/run: —

## Evidência
Toques contados em `app/e2e/menos-cliques-aluno.spec.ts`, em 390 e 1366 px, pelo caminho antigo e pelo novo no mesmo app. Passos 4 a 7: `app/e2e/menos-cliques-dia-a-dia.spec.ts`. Em 01/01/2027, ainda sem commit, sobre a `main` de 31/12: 28 casos verdes, 5 vezes seguidas (140/140), e 653 nos specs que mostram a lista de Cobranças; depois do ajuste da letra ampliada, 259 casos (o spec com mais um, `financeiro`, `financeiro-cobrancas-*`, `financeiro-movimentacoes`, `filtros-nas-listas` e `ajuda`). Toques antes → depois, iguais nas duas larguras: começar o treino 2 → 1; marcar a próxima refeição 2 → 1; adicionar 3 alimentos 6 → 5 (o 6 vem do código anterior, 2 por alimento; um alimento só passa de 2 para 3, pelo botão "Adicionar"); enviar e abrir a próxima 2 → 1; registrar pagamento 4 → 3; aba de sempre do Financeiro 1 → 0. Abrir Satisfação no celular: 2 → 1.

## Fora do escopo
- Repetir cardio, WhatsApp do Sem registro e escolher vários exercícios (já existem).

## O que ficou para trás
- Nada.
