# CI e publicação mais rápidas, sem custo

Situação: Em andamento · Onde: branch `ci-rodada-4` · Atualizado: 31/12/2026

## Passos

| # | Item | Estado |
| --- | --- | --- |
| 1 | Commit que só grava o número do PR não reinicia a CI | Em uso: o número entra uma vez, no lote |
| 2 | Só o `ajuda-do-assistente.json` mudou em `api/`: roda os testes que leem o arquivo | Feito neste PR; estreia na primeira mudança só do JSON |
| 3 | Preparo das partes da e2e | Feito neste PR |
| 4 | Equilíbrio das partes pelo tempo dos specs | Conferido: a divisão está certa; a variação é da máquina |
| 5 | Montar as imagens enquanto a suíte roda | Só o plano, com ok antes de programar |

Sem tirar teste nem reduzir cobertura. Uma suíte inteira por vez até o limite da organização ser medido no plano pago.

## Medidas do preparo

| Trecho | Antes (medido) | Depois (estimativa) |
| --- | --- | --- |
| API no PR, só o JSON | 9 a 17 min | 2 a 3 min |
| Parte, antes do primeiro teste | 56 a 60 s | ~56 s |
| `montar` com cache do Metro | 48 a 70 s | 35 a 50 s |
| `montar` sem cache, push seguinte do mesmo PR | 197 s | 3 a 5 s |
