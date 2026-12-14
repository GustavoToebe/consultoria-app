# Satisfação respeita a trava "Só os próprios alunos" (lote 5E, 14/12)

Situação: Pronto, aguardando commit (app) · Onde: branch `lote/satisfacao-trava` (worktree `wt-satisfacao-trava`) · Atualizado: 14/12/2026

## Objetivo
Um perfil com a trava "Só os próprios alunos" não vê contagens nem nomes de alunos de outros responsáveis na Satisfação e não
pede avaliação à consultoria inteira. Fecha as Pendências (a) e (b) de `satisfacao-passo-a-passo-14-12.md`.

## Decisões
| # | Decisão | Valor | Quem decidiu |
| --- | --- | --- | --- |
| 1 | Leitura | `GET /satisfacao/painel` e `/respostas` recortados pelos alunos do escopo (`AlunosDoEscopo`) | Gustavo (lote 5E) |
| 2 | Pedir | `POST /satisfacao/pedir` e `GET /satisfacao/pedir/previa` dão 403 `PERMISSAO_NEGADA` ao perfil travado (`TravaDosAlunosProprios.NEGADAS`) | Gustavo (lote 5E) |
| 3 | App | "Pedir avaliação" (cabeçalho e passo 3) desabilitado com "Seu perfil vê só os próprios alunos. Peça a quem administra a consultoria."; não abre o diálogo nem chama a prévia. Ordem: sem `SATISFACAO_ALTERAR`, depois a trava, depois o estado da pesquisa (`dominio/satisfacao.motivoDeQuemPede`) | Gustavo (lote 5E) |

## Passos
- [x] 1. API: leitura recortada e pedir/prévia negados — commit af71e736
- [x] 2. App: regra pura + jest, tela (cabeçalho e passo a passo), e2e `satisfacao-trava-14-12.spec.ts` (390 e 1280) — sem commit

## Fora do escopo
- `GET|PUT /satisfacao/configuracao` segue aberto ao perfil travado com `SATISFACAO_ALTERAR` (liga e desliga a pesquisa da
  consultoria inteira, sem expor dado de aluno): decisão do Gustavo, em Pendências de `satisfacao-passo-a-passo-14-12.md`.

## O que ficou para trás
- `dominio/permissoes.API_FORA_DA_TRAVA` (espelho do `NEGADAS`) ainda não lista `/satisfacao/pedir`; a tela usa a trava direto.
