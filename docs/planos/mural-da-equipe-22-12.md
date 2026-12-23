# Mural da equipe reorganizado (22/12)

Pedido do Gustavo em 22/12: reorganizar Comunidade › Mural no painel do treinador. Base: `origin/main` mais a branch `desafios` (PR #495).

| Passo | O quê | Estado | Evidência |
| --- | --- | --- | --- |
| 1 | Tela do treinador (lista, filtros, ordem, cartões, avisos) | feito | typecheck, lint, jest 20005, e2e da área 521 |
| 2 | API: filtros, ordem, `ate`/`desde`, `lidoEm`, medidas das fotos e redução (V221, número provisório) | feito | `MuralDaEquipeIntegrationTest` 11/11 |
| 3 | Revisão independente e correções (limite de redução de foto, página máxima) | feito | 22/12 |
| 5 | App do aluno: fotos com espaço reservado, carregar mais, data na fonte do texto, reações como na equipe | feito (branch `mural-aluno-22-12`, `069cbb185` e `50b40b760`); PR pendente, depois do mural | `e2e/comunidade-mural-aluno-22-12.spec.ts`; 23/12, sobre o merge com o `lote-22-12` (sem commit): tsc, jest do recorte (225), API (16) e e2e de 6 specs (412, 50 pulados) |
| 4 | PR depois do #495, renumerando a V221 acima da maior da `main` | pendente | — |

## O que ficou para trás
- API do aluno: `?largura=` em `GET /aluno/comunidade/mural/fotos/{id}` feito em 22/12 (`JpegDoMural.naLargura`). Opcional: `tipo` repetível, `ate` e `lidoEm` em `GET /aluno/comunidade/mural`, que trocam até 3 pedidos por página por um.
- Em `ordem=REACOES` um item pode repetir entre páginas; o app descarta o repetido e um item pode só aparecer ao recarregar.
