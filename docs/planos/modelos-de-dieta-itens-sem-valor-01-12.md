# Modelos prontos de dieta: itens que abrem sem valor (01/12)

Situação: Chia e ovo corrigidos (V130, provisória); pão de forma, frutas e legumes seguem sem valor · Onde: branch `editores-planejamento-01-12` (worktree `consultoria-app-editores-01-12`; a lista entrou no commit da frente, a correção ainda sem commit) · Atualizado: 01/12/2026

Fonte: pedido do Gustavo em 01/12/2026 (item 4; D5 de [editores-planejamento-01-12.md](editores-planejamento-01-12.md)) e a decisão dele de 01/12 sobre as fontes (repassada pela sessão principal). Gerada pelo teste `DietasPadraoIntegrationTest.todoModeloProntoAbreComKcalEmTodosOsItensMenosOsPendentesSemFonte`, que roda o `DietasPadraoService.garantir()` numa consultoria nova com o catálogo real (V002, V027, V030, V130) e grava a lista em `api/target/dietas-padrao-itens-sem-valor.md`. Validade: enquanto `receitas-padrao/dietas/*.json` e o catálogo não mudarem; para refazer, rode o teste e compare.

## Resumo

- 11 modelos, 241 itens. **Antes: 83 sem kcal nem macros** (5 alimentos). **Depois: 55** (3 alimentos: pão de forma, frutas e legumes).

| Alimento | Motivo (antes) | O que foi feito | Fonte |
|---|---|---|---|
| Semente de chia (10 itens) | manual (fora da TACO) | Corrigido: o item vira "Chia, semente", `manual: false`, alimento novo no catálogo (V130) | USDA FoodData Central, informado pelo Gustavo em 01/12: por 100 g, 486 kcal; carboidrato 42,1 g; fibra 34,4 g; proteína 16,5 g; gordura 30,7 g. Medida caseira da fonte: 1 colher de sopa = 12 g (não gravada: o catálogo só tem "gramas por unidade" e os itens estão em g). Micronutrientes (cálcio, fósforo, magnésio, potássio, ferro, zinco, ômega-3 e 6) não entram: o catálogo não tem campo. Fatores de correção e cocção: a estimativa nativa (`FatoresDeRendimento`), como todo o catálogo desde a V060 |
| Ovo, de galinha, inteiro, cozido/10minutos em `un` (18 itens) | TACO 488 sem gramas por unidade | Corrigido: o catálogo ganha 50 g por unidade (V130) e as dietas fazem a conta | Nutrientes: TACO 4ª ed., código 488. Peso: 50 g por unidade, decisão do Gustavo (01/12) para quando o modelo não diz outra medida |
| Pão de forma branco (19 itens) | manual | **Ficou na lista.** O Gustavo pediu o "pão de forma tradicional" da TACO, mas a TACO 4ª ed. não tem esse alimento: os pães de forma do catálogo (e da planilha, 597 linhas) são "Pão, aveia, forma", "Pão, glúten, forma", "Pão, milho, forma" e "Pão, trigo, forma, integral" (52). Escolher outro seria mudar o alimento | Para o Gustavo: confirmar qual usar (um dos quatro da TACO, ou rótulo/TBCA "pão de forma tradicional" com os valores) |
| Frutas (…) (14 itens) | manual (escolha, não um alimento) | Ficou sem valor (Gustavo, 01/12) | — |
| Legumes (…) (22 itens) | manual (escolha, não um alimento) | Ficou sem valor (Gustavo, 01/12) | — |

## Decisões desta frente

| # | Decisão | Valor | Quem decidiu |
|---|---|---|---|
| L1 | Primeira rodada | Nenhuma correção sem fonte; lista entregue | Claude, 01/12, pela regra do pedido |
| L2 | Fontes | Chia pela USDA FoodData Central; ovo TACO 488 com 50 g por unidade; frutas e legumes sem valor; pão pela TACO "pão de forma tradicional" (não existe na TACO: pendente) | Gustavo, 01/12 |
| L3 | Onde fica o valor | No catálogo (`catalogo_alimento`): a chia como linha nova (`fonte` = "USDA FoodData Central (informado pelo Gustavo em 01/12/2026), por 100 g") e o peso do ovo em `gramas_por_unidade`. Sem campo `fonte` no JSON: o item aponta para o alimento, que leva a fonte | Claude, 01/12 |
| L4 | Consultorias existentes | V130 (Java, número provisório): catálogo; ovo da biblioteca de origem `CATALOGO` sem gramas por unidade ganha 50 g; chia copiada do catálogo se a consultoria não tem alimento com esse nome; nas receitas `PADRAO` das dietas padrão só o item de chia ou ovo do modelo (mesmo `uid`) ainda sem kcal recebe alimento e valores na quantidade gravada; receita `CONSULTORIA` não é lida; a versão da receita sobe; idempotente | Claude, 01/12 |
| L5 | Teste guarda | `PENDENTES_SEM_FONTE` com pão, frutas e legumes; igualdade e total fixo em 55 | Claude, 01/12 |

## Quando o Gustavo decidir o pão

1. Alimento da TACO: trocar o nome do item no JSON para o nome exato, `manual: false`.
2. Rótulo ou TBCA: linha nova no catálogo com a fonte, como a chia.
3. Consultorias existentes: migration nova no molde da V130 (só valor nulo, receitas `PADRAO`, `uid` do item).
4. Tirar o pão de `PENDENTES_SEM_FONTE` e baixar o total.

## Lista por modelo (antes e o que foi feito)

### Emagrecimento 1800 kcal (antes 10 sem kcal; depois 5)

| Item | Quantidades | Unidade | Motivo | O que foi feito |
|---|---|---|---|---|
| Pão de forma branco | 50 + 50 | g | manual | ficou na lista |
| Ovo, de galinha, inteiro, cozido/10minutos | 2 + 2 | un | un sem gramas por unidade | corrigido na V130: TACO 488 com 50 g por unidade (Gustavo, 01/12) |
| Frutas (mamão, abacaxi, melão, morango, maçã ou kiwi) | 120 | g | manual | ficou na lista |
| Semente de chia | 10 + 10 + 10 | g | manual | corrigido na V130: vira "Chia, semente" (USDA FoodData Central, informado pelo Gustavo) |
| Legumes (brócolis, abobrinha, chuchu, beterraba, vagem ou tomate) | 100 + 100 | g | manual | ficou na lista |


### Manutenção 2200 kcal (antes 10 sem kcal; depois 5)

| Item | Quantidades | Unidade | Motivo | O que foi feito |
|---|---|---|---|---|
| Pão de forma branco | 75 + 50 | g | manual | ficou na lista |
| Ovo, de galinha, inteiro, cozido/10minutos | 3 + 2 | un | un sem gramas por unidade | corrigido na V130: TACO 488 com 50 g por unidade (Gustavo, 01/12) |
| Frutas (mamão, abacaxi, melão, morango, maçã ou kiwi) | 120 | g | manual | ficou na lista |
| Semente de chia | 10 + 10 + 10 | g | manual | corrigido na V130: vira "Chia, semente" (USDA FoodData Central, informado pelo Gustavo) |
| Legumes (brócolis, abobrinha, chuchu, beterraba, vagem ou tomate) | 120 + 120 | g | manual | ficou na lista |


### Ganho de massa 3000 kcal (antes 10 sem kcal; depois 5)

| Item | Quantidades | Unidade | Motivo | O que foi feito |
|---|---|---|---|---|
| Pão de forma branco | 100 + 75 | g | manual | ficou na lista |
| Ovo, de galinha, inteiro, cozido/10minutos | 3 + 3 | un | un sem gramas por unidade | corrigido na V130: TACO 488 com 50 g por unidade (Gustavo, 01/12) |
| Frutas (mamão, abacaxi, melão, morango, maçã ou kiwi) | 100 | g | manual | ficou na lista |
| Semente de chia | 15 + 10 + 10 | g | manual | corrigido na V130: vira "Chia, semente" (USDA FoodData Central, informado pelo Gustavo) |
| Legumes (brócolis, abobrinha, chuchu, beterraba, vagem ou tomate) | 150 + 150 | g | manual | ficou na lista |


### Emagrecimento 1500 kcal (antes 7 sem kcal; depois 5)

| Item | Quantidades | Unidade | Motivo | O que foi feito |
|---|---|---|---|---|
| Pão de forma branco | 50 | g | manual | ficou na lista |
| Ovo, de galinha, inteiro, cozido/10minutos | 2 | un | un sem gramas por unidade | corrigido na V130: TACO 488 com 50 g por unidade (Gustavo, 01/12) |
| Frutas (mamão, abacaxi, melão, morango, maçã ou kiwi) | 100 + 120 | g | manual | ficou na lista |
| Semente de chia | 10 | g | manual | corrigido na V130: vira "Chia, semente" (USDA FoodData Central, informado pelo Gustavo) |
| Legumes (brócolis, abobrinha, chuchu, beterraba, vagem ou tomate) | 100 + 100 | g | manual | ficou na lista |


### Emagrecimento 1600 kcal (antes 5 sem kcal; depois 4)

| Item | Quantidades | Unidade | Motivo | O que foi feito |
|---|---|---|---|---|
| Pão de forma branco | 50 | g | manual | ficou na lista |
| Ovo, de galinha, inteiro, cozido/10minutos | 2 | un | un sem gramas por unidade | corrigido na V130: TACO 488 com 50 g por unidade (Gustavo, 01/12) |
| Frutas (mamão, abacaxi, melão, morango, maçã ou kiwi) | 100 | g | manual | ficou na lista |
| Legumes (brócolis, abobrinha, chuchu, beterraba, vagem ou tomate) | 100 + 100 | g | manual | ficou na lista |


### Emagrecimento 2000 kcal (antes 5 sem kcal; depois 4)

| Item | Quantidades | Unidade | Motivo | O que foi feito |
|---|---|---|---|---|
| Pão de forma branco | 50 | g | manual | ficou na lista |
| Ovo, de galinha, inteiro, cozido/10minutos | 2 | un | un sem gramas por unidade | corrigido na V130: TACO 488 com 50 g por unidade (Gustavo, 01/12) |
| Frutas (mamão, abacaxi, melão, morango, maçã ou kiwi) | 100 | g | manual | ficou na lista |
| Legumes (brócolis, abobrinha, chuchu, beterraba, vagem ou tomate) | 100 + 100 | g | manual | ficou na lista |


### Manutenção 2400 kcal (antes 6 sem kcal; depois 5)

| Item | Quantidades | Unidade | Motivo | O que foi feito |
|---|---|---|---|---|
| Pão de forma branco | 60 + 40 | g | manual | ficou na lista |
| Ovo, de galinha, inteiro, cozido/10minutos | 3 | un | un sem gramas por unidade | corrigido na V130: TACO 488 com 50 g por unidade (Gustavo, 01/12) |
| Frutas (mamão, abacaxi, melão, morango, maçã ou kiwi) | 100 | g | manual | ficou na lista |
| Legumes (brócolis, abobrinha, chuchu, beterraba, vagem ou tomate) | 120 + 120 | g | manual | ficou na lista |


### Manutenção 2600 kcal (antes 7 sem kcal; depois 5)

| Item | Quantidades | Unidade | Motivo | O que foi feito |
|---|---|---|---|---|
| Pão de forma branco | 75 + 50 | g | manual | ficou na lista |
| Ovo, de galinha, inteiro, cozido/10minutos | 3 + 2 | un | un sem gramas por unidade | corrigido na V130: TACO 488 com 50 g por unidade (Gustavo, 01/12) |
| Legumes (brócolis, abobrinha, chuchu, beterraba, vagem ou tomate) | 120 + 120 | g | manual | ficou na lista |
| Frutas (mamão, abacaxi, melão, morango, maçã ou kiwi) | 120 | g | manual | ficou na lista |


### Ganho de massa 2800 kcal (antes 7 sem kcal; depois 5)

| Item | Quantidades | Unidade | Motivo | O que foi feito |
|---|---|---|---|---|
| Pão de forma branco | 75 + 60 | g | manual | ficou na lista |
| Ovo, de galinha, inteiro, cozido/10minutos | 3 + 2 | un | un sem gramas por unidade | corrigido na V130: TACO 488 com 50 g por unidade (Gustavo, 01/12) |
| Frutas (mamão, abacaxi, melão, morango, maçã ou kiwi) | 100 | g | manual | ficou na lista |
| Legumes (brócolis, abobrinha, chuchu, beterraba, vagem ou tomate) | 120 + 120 | g | manual | ficou na lista |


### Ganho de massa 3200 kcal (antes 8 sem kcal; depois 6)

| Item | Quantidades | Unidade | Motivo | O que foi feito |
|---|---|---|---|---|
| Pão de forma branco | 75 + 60 | g | manual | ficou na lista |
| Ovo, de galinha, inteiro, cozido/10minutos | 3 + 2 | un | un sem gramas por unidade | corrigido na V130: TACO 488 com 50 g por unidade (Gustavo, 01/12) |
| Frutas (mamão, abacaxi, melão, morango, maçã ou kiwi) | 100 + 100 | g | manual | ficou na lista |
| Legumes (brócolis, abobrinha, chuchu, beterraba, vagem ou tomate) | 120 + 120 | g | manual | ficou na lista |


### Ganho de massa 3500 kcal (antes 8 sem kcal; depois 6)

| Item | Quantidades | Unidade | Motivo | O que foi feito |
|---|---|---|---|---|
| Pão de forma branco | 75 + 70 | g | manual | ficou na lista |
| Ovo, de galinha, inteiro, cozido/10minutos | 3 + 2 | un | un sem gramas por unidade | corrigido na V130: TACO 488 com 50 g por unidade (Gustavo, 01/12) |
| Frutas (mamão, abacaxi, melão, morango, maçã ou kiwi) | 100 + 100 | g | manual | ficou na lista |
| Legumes (brócolis, abobrinha, chuchu, beterraba, vagem ou tomate) | 120 + 120 | g | manual | ficou na lista |
