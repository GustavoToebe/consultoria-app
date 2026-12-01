# Modelos prontos de dieta: itens que abrem sem valor (01/12)

Situação: Chia, ovo e pão de forma corrigidos (V130); frutas e legumes seguem sem valor (decisão do Gustavo) · Onde: branch `editores-planejamento-01-12` (worktree `consultoria-app-editores-01-12`; a lista entrou no commit da frente, a correção do pão ainda sem commit) · Atualizado: 01/12/2026

Fonte: pedido do Gustavo em 01/12/2026 (item 4; D5 de [editores-planejamento-01-12.md](editores-planejamento-01-12.md)) e as decisões dele de 01/12 sobre as fontes (repassadas pela sessão principal). Gerada pelo teste `DietasPadraoIntegrationTest.todoModeloProntoAbreComKcalEmTodosOsItensMenosOsPendentesSemFonte`, que roda o `DietasPadraoService.garantir()` numa consultoria nova com o catálogo real (V002, V027, V030, V130) e grava a lista em `api/target/dietas-padrao-itens-sem-valor.md`. Validade: enquanto `receitas-padrao/dietas/*.json` e o catálogo não mudarem; para refazer, rode o teste e compare.

## Resumo

- 11 modelos, 241 itens. **Antes: 83 sem kcal nem macros** (5 alimentos). **Depois: 36** (só "Frutas (…)" e "Legumes (…)", que ficam sem valor por decisão do Gustavo).

| Alimento | Motivo (antes) | O que foi feito | Fonte |
|---|---|---|---|
| Semente de chia (10 itens) | manual (fora da TACO) | Corrigido: o item vira "Chia, semente", `manual: false`, alimento novo no catálogo (V130) | USDA FoodData Central, informado pelo Gustavo em 01/12: por 100 g, 486 kcal; carboidrato 42,1 g; fibra 34,4 g; proteína 16,5 g; gordura 30,7 g. Medida caseira da fonte: 1 colher de sopa = 12 g (não gravada: o catálogo só tem "gramas por unidade" e os itens estão em g). Micronutrientes (cálcio, fósforo, magnésio, potássio, ferro, zinco, ômega-3 e 6) não entram: o catálogo não tem campo. Fatores de correção e cocção: a estimativa nativa (`FatoresDeRendimento`), como todo o catálogo desde a V060 |
| Ovo, de galinha, inteiro, cozido/10minutos em `un` (18 itens) | TACO 488 sem gramas por unidade | Corrigido: o catálogo ganha 50 g por unidade (V130) e as dietas fazem a conta | Nutrientes: TACO 4ª ed., código 488. Peso: 50 g por unidade, decisão do Gustavo (01/12) para quando o modelo não diz outra medida |
| Pão de forma branco (19 itens) | manual | Corrigido: o item vira "Pão, trigo, forma, branco", `manual: false`, alimento novo no catálogo com 25 g por unidade (1 fatia) (V130). Os itens estão em g, então a conta sai direto por 100 g. O pedido inicial ("pão de forma tradicional" da TACO) foi trocado pela USDA por decisão do Gustavo: a TACO 4ª ed. só tem pães de forma de aveia, glúten, milho e trigo integral (código 52) | USDA FoodData Central, SR Legacy, "Bread, white, commercially prepared (includes soft bread crumbs)", FDC ID 174924, NDB 18069, registro de 04/2019, informado pelo Gustavo em 01/12: por 100 g, 266 kcal; proteína 8,85 g; gordura 3,33 g; carboidrato 49,42 g; fibra 2,70 g. Sódio (490 mg) não entra: o catálogo não tem campo. Não é o 174925 (torrado) |
| Frutas (…) (14 itens) | manual (escolha, não um alimento) | Ficou sem valor (Gustavo, 01/12) | — |
| Legumes (…) (22 itens) | manual (escolha, não um alimento) | Ficou sem valor (Gustavo, 01/12) | — |

## Decisões desta frente

| # | Decisão | Valor | Quem decidiu |
|---|---|---|---|
| L1 | Primeira rodada | Nenhuma correção sem fonte; lista entregue | Claude, 01/12, pela regra do pedido |
| L2 | Fontes | Chia pela USDA FoodData Central; ovo TACO 488 com 50 g por unidade; frutas e legumes sem valor. Pão: primeiro "pão de forma tradicional" da TACO (não existe na TACO); depois USDA FDC ID 174924 (NDB 18069), com 25 g por fatia | Gustavo, 01/12 |
| L3 | Onde fica o valor | No catálogo (`catalogo_alimento`): a chia e o pão como linhas novas (`fonte` com "USDA FoodData Central", e o FDC ID no pão) e o peso do ovo em `gramas_por_unidade`. Sem campo `fonte` no JSON: o item aponta para o alimento, que leva a fonte | Claude, 01/12 |
| L4 | Consultorias existentes | V130 (Java, número provisório): catálogo; ovo da biblioteca de origem `CATALOGO` sem gramas por unidade ganha 50 g; chia e pão copiados do catálogo se a consultoria não tem alimento com o nome; nas receitas `PADRAO` das dietas padrão só o item de chia, ovo ou pão do modelo (mesmo `uid`) ainda sem kcal recebe alimento e valores na quantidade gravada; receita `CONSULTORIA` não é lida; a versão da receita sobe; idempotente | Claude, 01/12 |
| L5 | Teste guarda | `PENDENTES_SEM_FONTE` só com frutas e legumes; igualdade e total fixo em 36 | Claude, 01/12 |

## Lista por modelo (antes e o que foi feito)

### Emagrecimento 1800 kcal (antes 10 sem kcal; depois 3)

| Item | Quantidades | Unidade | Motivo | O que foi feito |
|---|---|---|---|---|
| Pão de forma branco | 50 + 50 | g | manual | corrigido na V130: vira "Pão, trigo, forma, branco" (USDA FDC ID 174924, NDB 18069) |
| Ovo, de galinha, inteiro, cozido/10minutos | 2 + 2 | un | un sem gramas por unidade | corrigido na V130: TACO 488 com 50 g por unidade (Gustavo, 01/12) |
| Frutas (mamão, abacaxi, melão, morango, maçã ou kiwi) | 120 | g | manual | ficou na lista |
| Semente de chia | 10 + 10 + 10 | g | manual | corrigido na V130: vira "Chia, semente" (USDA FoodData Central, informado pelo Gustavo) |
| Legumes (brócolis, abobrinha, chuchu, beterraba, vagem ou tomate) | 100 + 100 | g | manual | ficou na lista |



### Manutenção 2200 kcal (antes 10 sem kcal; depois 3)

| Item | Quantidades | Unidade | Motivo | O que foi feito |
|---|---|---|---|---|
| Pão de forma branco | 75 + 50 | g | manual | corrigido na V130: vira "Pão, trigo, forma, branco" (USDA FDC ID 174924, NDB 18069) |
| Ovo, de galinha, inteiro, cozido/10minutos | 3 + 2 | un | un sem gramas por unidade | corrigido na V130: TACO 488 com 50 g por unidade (Gustavo, 01/12) |
| Frutas (mamão, abacaxi, melão, morango, maçã ou kiwi) | 120 | g | manual | ficou na lista |
| Semente de chia | 10 + 10 + 10 | g | manual | corrigido na V130: vira "Chia, semente" (USDA FoodData Central, informado pelo Gustavo) |
| Legumes (brócolis, abobrinha, chuchu, beterraba, vagem ou tomate) | 120 + 120 | g | manual | ficou na lista |



### Ganho de massa 3000 kcal (antes 10 sem kcal; depois 3)

| Item | Quantidades | Unidade | Motivo | O que foi feito |
|---|---|---|---|---|
| Pão de forma branco | 100 + 75 | g | manual | corrigido na V130: vira "Pão, trigo, forma, branco" (USDA FDC ID 174924, NDB 18069) |
| Ovo, de galinha, inteiro, cozido/10minutos | 3 + 3 | un | un sem gramas por unidade | corrigido na V130: TACO 488 com 50 g por unidade (Gustavo, 01/12) |
| Frutas (mamão, abacaxi, melão, morango, maçã ou kiwi) | 100 | g | manual | ficou na lista |
| Semente de chia | 15 + 10 + 10 | g | manual | corrigido na V130: vira "Chia, semente" (USDA FoodData Central, informado pelo Gustavo) |
| Legumes (brócolis, abobrinha, chuchu, beterraba, vagem ou tomate) | 150 + 150 | g | manual | ficou na lista |



### Emagrecimento 1500 kcal (antes 7 sem kcal; depois 4)

| Item | Quantidades | Unidade | Motivo | O que foi feito |
|---|---|---|---|---|
| Pão de forma branco | 50 | g | manual | corrigido na V130: vira "Pão, trigo, forma, branco" (USDA FDC ID 174924, NDB 18069) |
| Ovo, de galinha, inteiro, cozido/10minutos | 2 | un | un sem gramas por unidade | corrigido na V130: TACO 488 com 50 g por unidade (Gustavo, 01/12) |
| Frutas (mamão, abacaxi, melão, morango, maçã ou kiwi) | 100 + 120 | g | manual | ficou na lista |
| Semente de chia | 10 | g | manual | corrigido na V130: vira "Chia, semente" (USDA FoodData Central, informado pelo Gustavo) |
| Legumes (brócolis, abobrinha, chuchu, beterraba, vagem ou tomate) | 100 + 100 | g | manual | ficou na lista |



### Emagrecimento 1600 kcal (antes 5 sem kcal; depois 3)

| Item | Quantidades | Unidade | Motivo | O que foi feito |
|---|---|---|---|---|
| Pão de forma branco | 50 | g | manual | corrigido na V130: vira "Pão, trigo, forma, branco" (USDA FDC ID 174924, NDB 18069) |
| Ovo, de galinha, inteiro, cozido/10minutos | 2 | un | un sem gramas por unidade | corrigido na V130: TACO 488 com 50 g por unidade (Gustavo, 01/12) |
| Frutas (mamão, abacaxi, melão, morango, maçã ou kiwi) | 100 | g | manual | ficou na lista |
| Legumes (brócolis, abobrinha, chuchu, beterraba, vagem ou tomate) | 100 + 100 | g | manual | ficou na lista |



### Emagrecimento 2000 kcal (antes 5 sem kcal; depois 3)

| Item | Quantidades | Unidade | Motivo | O que foi feito |
|---|---|---|---|---|
| Pão de forma branco | 50 | g | manual | corrigido na V130: vira "Pão, trigo, forma, branco" (USDA FDC ID 174924, NDB 18069) |
| Ovo, de galinha, inteiro, cozido/10minutos | 2 | un | un sem gramas por unidade | corrigido na V130: TACO 488 com 50 g por unidade (Gustavo, 01/12) |
| Frutas (mamão, abacaxi, melão, morango, maçã ou kiwi) | 100 | g | manual | ficou na lista |
| Legumes (brócolis, abobrinha, chuchu, beterraba, vagem ou tomate) | 100 + 100 | g | manual | ficou na lista |



### Manutenção 2400 kcal (antes 6 sem kcal; depois 3)

| Item | Quantidades | Unidade | Motivo | O que foi feito |
|---|---|---|---|---|
| Pão de forma branco | 60 + 40 | g | manual | corrigido na V130: vira "Pão, trigo, forma, branco" (USDA FDC ID 174924, NDB 18069) |
| Ovo, de galinha, inteiro, cozido/10minutos | 3 | un | un sem gramas por unidade | corrigido na V130: TACO 488 com 50 g por unidade (Gustavo, 01/12) |
| Frutas (mamão, abacaxi, melão, morango, maçã ou kiwi) | 100 | g | manual | ficou na lista |
| Legumes (brócolis, abobrinha, chuchu, beterraba, vagem ou tomate) | 120 + 120 | g | manual | ficou na lista |



### Manutenção 2600 kcal (antes 7 sem kcal; depois 3)

| Item | Quantidades | Unidade | Motivo | O que foi feito |
|---|---|---|---|---|
| Pão de forma branco | 75 + 50 | g | manual | corrigido na V130: vira "Pão, trigo, forma, branco" (USDA FDC ID 174924, NDB 18069) |
| Ovo, de galinha, inteiro, cozido/10minutos | 3 + 2 | un | un sem gramas por unidade | corrigido na V130: TACO 488 com 50 g por unidade (Gustavo, 01/12) |
| Legumes (brócolis, abobrinha, chuchu, beterraba, vagem ou tomate) | 120 + 120 | g | manual | ficou na lista |
| Frutas (mamão, abacaxi, melão, morango, maçã ou kiwi) | 120 | g | manual | ficou na lista |



### Ganho de massa 2800 kcal (antes 7 sem kcal; depois 3)

| Item | Quantidades | Unidade | Motivo | O que foi feito |
|---|---|---|---|---|
| Pão de forma branco | 75 + 60 | g | manual | corrigido na V130: vira "Pão, trigo, forma, branco" (USDA FDC ID 174924, NDB 18069) |
| Ovo, de galinha, inteiro, cozido/10minutos | 3 + 2 | un | un sem gramas por unidade | corrigido na V130: TACO 488 com 50 g por unidade (Gustavo, 01/12) |
| Frutas (mamão, abacaxi, melão, morango, maçã ou kiwi) | 100 | g | manual | ficou na lista |
| Legumes (brócolis, abobrinha, chuchu, beterraba, vagem ou tomate) | 120 + 120 | g | manual | ficou na lista |



### Ganho de massa 3200 kcal (antes 8 sem kcal; depois 4)

| Item | Quantidades | Unidade | Motivo | O que foi feito |
|---|---|---|---|---|
| Pão de forma branco | 75 + 60 | g | manual | corrigido na V130: vira "Pão, trigo, forma, branco" (USDA FDC ID 174924, NDB 18069) |
| Ovo, de galinha, inteiro, cozido/10minutos | 3 + 2 | un | un sem gramas por unidade | corrigido na V130: TACO 488 com 50 g por unidade (Gustavo, 01/12) |
| Frutas (mamão, abacaxi, melão, morango, maçã ou kiwi) | 100 + 100 | g | manual | ficou na lista |
| Legumes (brócolis, abobrinha, chuchu, beterraba, vagem ou tomate) | 120 + 120 | g | manual | ficou na lista |



### Ganho de massa 3500 kcal (antes 8 sem kcal; depois 4)

| Item | Quantidades | Unidade | Motivo | O que foi feito |
|---|---|---|---|---|
| Pão de forma branco | 75 + 70 | g | manual | corrigido na V130: vira "Pão, trigo, forma, branco" (USDA FDC ID 174924, NDB 18069) |
| Ovo, de galinha, inteiro, cozido/10minutos | 3 + 2 | un | un sem gramas por unidade | corrigido na V130: TACO 488 com 50 g por unidade (Gustavo, 01/12) |
| Frutas (mamão, abacaxi, melão, morango, maçã ou kiwi) | 100 + 100 | g | manual | ficou na lista |
| Legumes (brócolis, abobrinha, chuchu, beterraba, vagem ou tomate) | 120 + 120 | g | manual | ficou na lista |
