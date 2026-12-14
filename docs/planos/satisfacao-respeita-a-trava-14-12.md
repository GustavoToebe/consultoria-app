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
| 2b | Configuração | `PUT /satisfacao/configuracao` dá 403 `PERMISSAO_NEGADA` ao perfil travado (entrada com o método na frente em `NEGADAS`); o GET segue aberto. No app, interruptores, "Ligar pesquisa" e os passos 1 e 2 ficam desabilitados com o motivo | Coordenação, em nome do Gustavo (14/12), pode mudar |
| 3 | App | "Pedir avaliação" (cabeçalho e passo 3) desabilitado com "Seu perfil vê só os próprios alunos. Quem administra a consultoria pode pedir a avaliação."; não abre o diálogo nem chama a prévia. Ordem: sem `SATISFACAO_ALTERAR`, depois a trava, depois o estado da pesquisa (`dominio/satisfacao.motivoDeQuemPede`) | Gustavo (lote 5E) |

## Passos
- [x] 1. API: leitura recortada e pedir/prévia negados — commit af71e736
- [x] 2. App: regra pura + jest, tela (cabeçalho e passo a passo), e2e `satisfacao-trava-14-12.spec.ts` (390 e 1280)
- [x] 3. Revisão: A1 (travado não cai no passo a passo se a pesquisa já foi salva), A2 (vazio fala dos alunos dele), A4 (frase do motivo)
- [x] 4. PUT da configuração negado (API) e controles desabilitados com o motivo (app)

## Fora do escopo
- O GET da configuração segue aberto ao perfil travado (só mostra a configuração, sem dado de aluno).

## O que ficou para trás
- `dominio/permissoes.API_FORA_DA_TRAVA` (espelho do `NEGADAS`) lista `/satisfacao/pedir`, mas só aceita caminho: falta o `PUT /satisfacao/configuracao` (a tela usa a trava direto). Dois textos do passo a passo ainda falam "você" ao travado (`COMO_FUNCIONA_A_SATISFACAO[0]` e o passo 3).
