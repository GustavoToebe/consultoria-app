# Tempos de entrega (pedido do Gustavo, 31/12)

Situação: Concluído (medido em 02/01/2027, só leitura das execuções do GitHub; base `e494a1f61`)

Dez lotes, contados a partir de 31/12. Minutos. **Espera**: de "pronta para a suíte" (fora de rascunho) até a suíte começar.
**Suíte**: do começo ao veredito. **Produção**: do merge até a publicação terminar. **Total**: de "pronta" até no ar.
#637 e #653 foram abertas já prontas: nelas, "pronta" é a criação da execução da suíte.

| # | Lote | Espera | Suíte | Produção | Total | Observação |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | #637 | 40,9 | 12,7 | 6,9 | 62,5 | Fila presa |
| 2 | #635 | 9,9 | 12,7 | 6,9 | 31,3 | Fila |
| 3 | #645 | 0,3 | 16,6 | 8,1 | 27,2 | |
| 4 | #636 | 0,6 | 15,9 | 9,2 | 28,0 | |
| 5 | #649 | 0,5 | 12,7 | 8,4 | 23,4 | |
| 6 | #650 | 0,4 | 12,8 | 2,4 | 17,6 | Primeira publicação com a imagem já montada |
| 7 | #640 | 229,9 | 15,4 | 5,9 | 252,8 | Rodadas canceladas e vermelhas antes da que valeu |
| 8 | #653 | 1,1 | 14,0 | 2,4 | 19,3 | |
| 9 | #652 | 24,5 | 13,0 | 2,6 | 41,7 | Rodada anterior antes da que valeu |
| 10 | #654 | 0,4 | 12,6 | 6,8 | 21,4 | |
| | Mediana | 0,9 | 12,9 | 6,8 | 27,6 | |

## Antes e depois

Medianas. **Antes**: 6 lotes da noite de 30/12 para 31/12 (suíte em 16 partes). **Depois**: 38 merges de 31/12 à noite a 02/01.

| O que | Antes | Depois |
| --- | --- | --- |
| Preparo de cada parte, até o primeiro teste | ~61 s | ~57 s |
| Testes de uma parte (mediana; a mais lenta) | 15,7 min; ~20 | 8,6 min; ~12 |
| `montar` (4 suítes de cada lado) | 3,4 a 5,5 min | 42 a 51 s em 3; 3,8 min na outra |
| Suíte inteira | 25,9 min | 14,3 min |
| Do merge até no ar | 8,4 min | 5,1 min |
| Da criação da execução que valeu até no ar | 37,9 min | 23,9 min |

A última linha usa o mesmo começo dos dois lados e não conta as rodadas anteriores à que valeu. A amostra do "antes" é pequena.

Publicação na `main` (execução "Testar e publicar"): 7,7 min antes de `IMAGENS_NA_SUITE` (15 execuções), 2,7 min depois (43).
A web foi construída na `main` em 1 de 42. A API, em 18 de 40: 17 por migration nova desde a última publicação (regra de
segurança, fica como está) e 1 sem suíte inteira aprovada.

Imagens (comprimidas, lotes #699 e #702): API 159 MB, web 91 MB; os dois lotes somam 386 MB, contando camada repetida uma vez.

`app/.dockerignore` (#659): a imagem da web montada no PR levava 5,2 min antes (14 execuções) e 5,8 depois (29). Sem ganho
visível.

## Cache do Metro no build de produção: não fazer

A regra era só ficar com 2 min ou mais de ganho por publicação. A `main` quase nunca constrói a web (1 de 42), a montagem no PR
roda ao lado da suíte (que demora mais) e o cache do repositório já está em 10,7 GB, acima dos 10 GB, e um cache novo tiraria
espaço do dos testes. Reabrir só se a `main` voltar a construir a web com frequência.
