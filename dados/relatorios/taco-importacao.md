# Importação da TACO — relatório

GERADO por `scripts/catalogo/gerar_taco.py`. Não editar à mão.

- Fonte: NEPA/UNICAMP. Tabela Brasileira de Composição de Alimentos – TACO. 4. ed. rev. e ampl. Campinas: NEPA/UNICAMP, 2011.
- Planilha: `dados/fontes/taco/Taco-4a-Edicao.xlsx` (sha256 `a66b8ec528daeabc63bc2b015fc9bd8c6d76b941c2fc0ed93a4311d449302d14`).
- Alimentos na planilha: **597**. Entram no catálogo: **591**. Descartados: **6**.

## Marcadores gravados como 0

`Tr` (traço) e `NA` (não aplicável) viram 0; `Tr` fica registrado em `tracos` e a tela mostra "Tr".

| Nutriente | Tr | NA |
|---|---|---|
| kcal | 0 | 2 |
| proteina | 6 | 10 |
| gordura | 30 | 2 |
| carboidrato | 0 | 10 |

Alimentos com a energia `NA` (gravada como 0 kcal, conforme a legenda da planilha): 516 Sal, dietético, 517 Sal, grosso.

## Fibra (V089)

Coluna "Fibra" da planilha, em g por 100 g. `Tr` e `NA` seguem os demais nutrientes (viram 0; o `Tr` entra em `tracos`), mas a fibra sem análise **não descarta** o alimento: fica nula ("—" na tela), nunca zero.

- Alimentos do catálogo com fibra gravada: **579** de 591, sendo `Tr`: **7** e `NA`: **218** (gravados como 0).
- Sem fibra (nula): **12**.

| Nº | Alimento | Motivo |
|---|---|---|
| 280 | Bacalhau, salgado, refogado | '*' (análise sendo reavaliada, segundo a legenda) |
| 330 | Carne, bovina, almôndegas, cruas | '*' (análise sendo reavaliada, segundo a legenda) |
| 331 | Carne, bovina, almôndegas, fritas | '*' (análise sendo reavaliada, segundo a legenda) |
| 387 | Croquete, de carne, cru | campo vazio na planilha (análise não solicitada) |
| 388 | Croquete, de carne, frito | campo vazio na planilha (análise não solicitada) |
| 415 | Hambúrguer, bovino, cru | '*' (análise sendo reavaliada, segundo a legenda) |
| 416 | Hambúrguer, bovino, frito | '*' (análise sendo reavaliada, segundo a legenda) |
| 417 | Hambúrguer, bovino, grelhado | '*' (análise sendo reavaliada, segundo a legenda) |
| 442 | Quibe, frito | campo vazio na planilha (análise não solicitada) |
| 537 | Estrogonofe de carne | campo vazio na planilha (análise não solicitada) |
| 538 | Estrogonofe de frango | campo vazio na planilha (análise não solicitada) |
| 548 | Sarapatel | campo vazio na planilha (análise não solicitada) |

## Resíduos negativos gravados como 0

O carboidrato é calculado por diferença e, em alguns alimentos, sobra um resíduo negativo minúsculo (até -0,05 g). O PDF imprime 0,0; gravamos 0. Abaixo de -0,05 o alimento seria descartado.

| Nº | Alimento | Valor na planilha |
|---|---|---|
| 288 | Corimba, cru | carboidrato -0.0267 |
| 322 | Tucunaré, filé, congelado, cru | carboidrato -0.0450 |
| 337 | Carne, bovina, capa de contra-filé, sem gordura, grelhada | carboidrato -0.0067 |
| 400 | Frango, fígado, cru | carboidrato -0.0233 |

## Descartados

Valor sem análise, em branco ou impossível: o alimento fica fora do catálogo (nunca vira zero).

| Nº | Alimento | Grupo | Motivo |
|---|---|---|---|
| 450 | Iogurte, sabor abacaxi | Leite e derivados | kcal: '*' (análise sendo reavaliada, segundo a legenda); proteina: '*' (análise sendo reavaliada, segundo a legenda); gordura: '*' (análise sendo reavaliada, segundo a legenda); carboidrato: '*' (análise sendo reavaliada, segundo a legenda) |
| 457 | Leite, de vaca, desnatado, UHT | Leite e derivados | kcal: '*' (análise sendo reavaliada, segundo a legenda); proteina: '*' (análise sendo reavaliada, segundo a legenda); gordura: '*' (análise sendo reavaliada, segundo a legenda); carboidrato: '*' (análise sendo reavaliada, segundo a legenda) |
| 458 | Leite, de vaca, integral | Leite e derivados | kcal: '*' (análise sendo reavaliada, segundo a legenda); proteina: '*' (análise sendo reavaliada, segundo a legenda); gordura: '*' (análise sendo reavaliada, segundo a legenda); carboidrato: '*' (análise sendo reavaliada, segundo a legenda) |
| 472 | Cana, aguardente | Bebidas (alcoólicas e não alcoólicas) | proteina: campo vazio na planilha (análise não solicitada); gordura: campo vazio na planilha (análise não solicitada); carboidrato: campo vazio na planilha (análise não solicitada) |
| 540 | L | Outros alimentos industrializados | nome inválido na planilha ('L'); fica de fora |
| 591 | Coco, verde, cru | Nozes e sementes | kcal: '*' (análise sendo reavaliada, segundo a legenda); proteina: '*' (análise sendo reavaliada, segundo a legenda); gordura: '*' (análise sendo reavaliada, segundo a legenda); carboidrato: '*' (análise sendo reavaliada, segundo a legenda) |

## Conferência com o PDF oficial

PDF: sha256 `2002aec5615b5b1395aaa8fa675635bbb7f712c33f278af5e332f1cac8f108c8` (TACO 4ª ed., 2011, Tabela 1). Compara energia, proteína, lipídeos, carboidrato e fibra de cada alimento: o valor da planilha, arredondado como o PDF imprime (kcal inteiro, gramas com 1 casa; a fibra entra na conferência), precisa ser igual ao impresso; `Tr`/`NA`/`*` precisam coincidir. Nada foi corrigido: a planilha oficial vale e o Gustavo decide.

- Alimentos com a linha inteira lida do PDF e conferidos: **578**.
- Divergências: **0**.
- Não conferidos por leitura do PDF: **19** (ver abaixo).
- Nomes diferentes entre planilha e PDF: **1**.

### Divergências

_Nenhum._

### Nomes diferentes

| Nº | Planilha | PDF |
|---|---|---|
| 540 | L | Feijoada |

### Não conferidos

| Nº | Alimento | Motivo |
|---|---|---|
| 259 | Azeite, de dendê | linha do PDF com colunas em branco; posição dos valores incerta |
| 260 | Azeite, de oliva, extra virgem | linha do PDF com colunas em branco; posição dos valores incerta |
| 267 | Óleo, de babaçu | linha do PDF com colunas em branco; posição dos valores incerta |
| 268 | Óleo, de canola | linha do PDF com colunas em branco; posição dos valores incerta |
| 269 | Óleo, de girassol | linha do PDF com colunas em branco; posição dos valores incerta |
| 270 | Óleo, de milho | linha do PDF com colunas em branco; posição dos valores incerta |
| 271 | Óleo, de pequi | linha do PDF com colunas em branco; posição dos valores incerta |
| 272 | Óleo, de soja | linha do PDF com colunas em branco; posição dos valores incerta |
| 387 | Croquete, de carne, cru | linha do PDF com colunas em branco; posição dos valores incerta |
| 388 | Croquete, de carne, frito | linha do PDF com colunas em branco; posição dos valores incerta |
| 442 | Quibe, frito | linha do PDF com colunas em branco; posição dos valores incerta |
| 472 | Cana, aguardente | linha do PDF com colunas em branco; posição dos valores incerta |
| 513 | Fermento em pó, químico | linha do PDF com colunas em branco; posição dos valores incerta |
| 516 | Sal, dietético | linha do PDF com colunas em branco; posição dos valores incerta |
| 517 | Sal, grosso | linha do PDF com colunas em branco; posição dos valores incerta |
| 519 | Tempero a base de sal | linha do PDF com colunas em branco; posição dos valores incerta |
| 537 | Estrogonofe de carne | linha do PDF com colunas em branco; posição dos valores incerta |
| 538 | Estrogonofe de frango | linha do PDF com colunas em branco; posição dos valores incerta |
| 548 | Sarapatel | linha do PDF com colunas em branco; posição dos valores incerta |

## Leitura direta (V161)

Regra (Gustavo): `Tr` = 0 com a marca em `tracos`; `NA` e o campo vazio = **nulo** (sem dado, "—" na tela), nunca 0; `*` (análise sendo reavaliada) nunca entra. A V002 e a V089 gravaram `NA` como 0: a V161 anula esses zeros só nas linhas da TACO, grava o sódio e insere os itens que a regra nova aceita. Nada muda em `alimento` nem nas dietas.

- Reconciliação: **591** na V002 + **2** novos = **593** itens da TACO. Continuam de fora: **4**.

### Novos

| Nº | Alimento | Grupo | Sem dado (nulo) |
|---|---|---|---|
| 472 | Cana, aguardente | Bebidas (alcoólicas e não alcoólicas) | proteina, gordura, carboidrato, fibra |
| 540 | Feijoada | Outros alimentos industrializados | — |

### Continuam de fora

| Nº | Alimento | Motivo |
|---|---|---|
| 450 | Iogurte, sabor abacaxi | kcal: '*' (análise sendo reavaliada, segundo a legenda); proteina: '*' (análise sendo reavaliada, segundo a legenda); gordura: '*' (análise sendo reavaliada, segundo a legenda); carboidrato: '*' (análise sendo reavaliada, segundo a legenda) |
| 457 | Leite, de vaca, desnatado, UHT | kcal: '*' (análise sendo reavaliada, segundo a legenda); proteina: '*' (análise sendo reavaliada, segundo a legenda); gordura: '*' (análise sendo reavaliada, segundo a legenda); carboidrato: '*' (análise sendo reavaliada, segundo a legenda) |
| 458 | Leite, de vaca, integral | kcal: '*' (análise sendo reavaliada, segundo a legenda); proteina: '*' (análise sendo reavaliada, segundo a legenda); gordura: '*' (análise sendo reavaliada, segundo a legenda); carboidrato: '*' (análise sendo reavaliada, segundo a legenda) |
| 591 | Coco, verde, cru | kcal: '*' (análise sendo reavaliada, segundo a legenda); proteina: '*' (análise sendo reavaliada, segundo a legenda); gordura: '*' (análise sendo reavaliada, segundo a legenda); carboidrato: '*' (análise sendo reavaliada, segundo a legenda) |

### Nome corrigido

| Nº | Planilha | Catálogo |
|---|---|---|
| 540 | L | Feijoada |

Conferido no PDF da mesma edição (Tabela 1) e no CSV do brolesi/taco (`data/processed/taco/taco_composicao.csv`).

### `NA` gravado como 0 que vira nulo

| Nutriente | Itens | Nº |
|---|---|---|
| kcal | 2 | 516, 517 |
| proteina | 10 | 259, 260, 267, 268, 269, 270, 271, 272, 516, 517 |
| gordura | 2 | 516, 517 |
| carboidrato | 10 | 259, 260, 267, 268, 269, 270, 271, 272, 516, 517 |
| fibra | 218 | 259, 260, 261, 262, 263, 264, 265, 266, 267, 268, 269, 270, 271, 272, 273, 274, 275, 276, 277, 278, 279, 282, 283, 284, 285, 286, 287, 288, 289, 290, 291, 292, 293, 294, 295, 296, 297, 298, 300, 301, 302, 303, 304, 305, 307, 308, 310, 311, 312, 313, 314, 315, 316, 317, 318, 319, 320, 321, 322, 323, 326, 327, 328, 329, 332, 333, 334, 335, 336, 337, 338, 339, 341, 342, 343, 344, 345, 346, 347, 348, 349, 350, 351, 352, 353, 354, 355, 356, 357, 358, 359, 360, 361, 362, 363, 364, 365, 366, 367, 368, 369, 370, 371, 372, 373, 374, 375, 376, 377, 378, 379, 380, 381, 382, 383, 384, 385, 391, 392, 393, 394, 395, 396, 397, 398, 399, 400, 402, 403, 404, 405, 406, 407, 408, 409, 410, 411, 412, 413, 414, 418, 419, 420, 421, 422, 423, 424, 425, 426, 427, 428, 429, 430, 431, 432, 433, 434, 435, 436, 437, 438, 439, 443, 444, 445, 447, 448, 449, 453, 454, 456, 459, 460, 461, 462, 463, 464, 465, 466, 467, 468, 469, 470, 471, 474, 475, 476, 477, 479, 480, 481, 482, 483, 484, 485, 486, 487, 488, 489, 490, 492, 493, 494, 501, 502, 503, 507, 508, 510, 513, 515, 516, 517, 518, 522, 524, 529, 536 |

### Sódio

Coluna "Sódio" da planilha, em mg por 100 g. Com valor: **585** (sendo `Tr`: **64**, gravados como 0 e marcados em `tracos`). Sem dado (nulo): **8**.

| Nº | Alimento |
|---|---|
| 259 | Azeite, de dendê |
| 260 | Azeite, de oliva, extra virgem |
| 267 | Óleo, de babaçu |
| 268 | Óleo, de canola |
| 269 | Óleo, de girassol |
| 270 | Óleo, de milho |
| 271 | Óleo, de pequi |
| 272 | Óleo, de soja |

