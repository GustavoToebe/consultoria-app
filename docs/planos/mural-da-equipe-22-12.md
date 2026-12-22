# Mural da equipe reorganizado (22/12)

Pedido do Gustavo em 22/12: reorganizar Comunidade › Mural no painel do treinador. Base: `origin/main` mais a branch `desafios` (PR #495).

| Passo | O quê | Estado | Evidência |
| --- | --- | --- | --- |
| 1 | Tela do treinador (lista, filtros, ordem, cartões, avisos) | feito | typecheck, lint, jest 20005, e2e da área 521 |
| 2 | API: filtros, ordem, `ate`/`desde`, `lidoEm`, medidas das fotos e redução (V261, número provisório) | feito | `MuralDaEquipeIntegrationTest` 11/11 |
| 3 | Revisão independente e correções (limite de redução de foto, página máxima) | feito | 22/12 |
| 4 | PR depois do #495, renumerando a V261 acima da maior da `main` | pendente | — |

## O que ficou para trás
- App do aluno (fotos em tamanho cheio, salto de layout, só as 50 últimas, data em fonte mono, 5 reações): segundo PR, aguarda o Gustavo.
- Em `ordem=REACOES` um item pode repetir entre páginas; o app descarta o repetido e um item pode só aparecer ao recarregar.
