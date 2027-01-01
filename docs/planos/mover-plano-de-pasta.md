# Mover plano para outra pasta

Situação: Em andamento · Onde: branch `mover-para-outra-pasta` · Atualizado: 31/12/2026

## Objetivo
No menu ⋯ do treino, da dieta e da mobilidade, o treinador leva o mesmo plano para outra pasta aberta do mesmo aluno. A regra está em
`docs/regras/api-catalogo-e-planejamento.md`, item "Pastas".

## Decisões
| # | Decisão | Valor | Quem decidiu |
| --- | --- | --- | --- |
| D1 | Destino | Só pasta aberta do mesmo aluno; é o mesmo plano, com o período do destino | Gustavo |
| D2 | Origem vazia | Oferecer excluir, nunca automático | Gustavo |
| D3 | Liberação agendada | Recusar o movimento, dizendo como resolver. Proposta a confirmar | Claude |
| D4 | Plano publicado saindo de pasta finalizada ou com atualização respondida | Pode mover; uma linha de aviso na confirmação, sem passo a mais | Gustavo |

## Passos
- [x] 1. API, tela, Ajuda, novidade e testes — commit/run: —
  Estado local sem commit (31/12): classes Java de pasta (54 testes), e2e novo 5 vezes (50), 30 specs diretos (373, 12 pulados), jest das pastas mexidas (3004), typecheck.
- [ ] 2. Revisão de outro agente (permissão), PR em rascunho e lote — commit/run: —

## Fora do escopo
- Mover a pasta inteira, mover para outro aluno (já existe copiar) e cancelar um agendamento (não há rota).

## O que ficou para trás
- A prescrição da época da atualização segue a pasta atual do plano; para guardar a da época seria preciso gravar a pasta por versão
  (migration).
