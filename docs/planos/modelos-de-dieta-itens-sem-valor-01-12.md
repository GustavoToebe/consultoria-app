# Modelos prontos de dieta: itens que abrem sem valor (01/12)

Situação: Lista entregue; nenhuma correção (nenhum item tem fonte no repositório) · Onde: branch `editores-planejamento-01-12` (worktree `consultoria-app-editores-01-12`, base `24619bc8`, sem commit desta frente) · Atualizado: 01/12/2026

Fonte: pedido do Gustavo em 01/12/2026 (item 4; D5 de [editores-planejamento-01-12.md](editores-planejamento-01-12.md)). Gerada pelo teste `DietasPadraoIntegrationTest.todoModeloProntoAbreComKcalEmTodosOsItensMenosOsPendentesSemFonte`, que roda o `DietasPadraoService.garantir()` numa consultoria nova com o catálogo real (V002, V027, V030) e grava a lista em `api/target/dietas-padrao-itens-sem-valor.md`. Validade: enquanto `receitas-padrao/dietas/*.json` e o catálogo não mudarem; para refazer, rode o teste e compare.

## Resumo

- 11 modelos, 241 itens; **83 abrem sem kcal nem macros**, todos por um de 5 alimentos:

| Alimento | Motivo | Por que não foi corrigido | Fonte a consultar (para o Gustavo) |
|---|---|---|---|
| Pão de forma branco | manual (fora da TACO) | A TACO só tem "Pão, trigo, forma, integral" (código 52), que é outro alimento | Rótulo de um pão de forma branco ou tabela oficial (ex.: TBCA/USP) |
| Semente de chia | manual (fora da TACO) | A TACO não tem chia (nem entre os 6 descartados de `dados/relatorios/taco-importacao.md`); "Linhaça, semente" é outro alimento | Rótulo ou TBCA/USP |
| Frutas (mamão, abacaxi, melão, morango, maçã ou kiwi) | manual (é uma escolha, não um alimento) | Trocar por uma fruta muda a prescrição do modelo: decisão do Gustavo | Na TACO: Mamão, Formosa, cru (225) ou Papaia, cru (226); Abacaxi, cru (164); Melão, cru (236); Morango, cru (239); Maçã, Fuji, com casca, crua (222) ou Argentina (221); Kiwi, cru (207) |
| Legumes (brócolis, abobrinha, chuchu, beterraba, vagem ou tomate) | manual (é uma escolha, não um alimento) | Mesmo motivo das frutas | Na TACO: Brócolis, cozido (100); Abobrinha, italiana, cozida (70); Chuchu, cozido (112); Beterraba, cozida (97); Vagem, crua (162, não há cozida); Tomate, com semente, cru (157) |
| Ovo, de galinha, inteiro, cozido/10minutos (em `un`) | TACO (código 488), mas a quantidade está em unidade e o catálogo não tem gramas por unidade | Nenhuma linha do catálogo (V002, V027, V030) tem `gramas_por_unidade`, e o projeto não tem tabela de medida caseira (só dados fictícios de teste e demo) | Tabela de medidas caseiras (IBGE/POF 2008-2009 ou Pinheiro et al.) para o peso do ovo; ou trocar o item para gramas com essa fonte |

- Nenhum item caiu em "nome sem correspondência única no catálogo": os 15 nomes não manuais acham o alimento (14 pelo catálogo, uma linha cada; o "Whey Protein" pela biblioteca, rótulo da V062). O ovo acha, mas fica sem valor pela unidade.

## Decisões desta frente

| # | Decisão | Valor | Quem decidiu |
|---|---|---|---|
| L1 | Correções | Nenhuma: nenhum dos 5 alimentos tem fonte verificável no repositório; valor sem fonte não entra (D5) | Claude, 01/12, pela regra do pedido |
| L2 | Migration para as consultorias existentes | Não feita: não há valor com fonte para preencher. As consultorias existentes continuam com os mesmos itens sem valor | Claude, 01/12 |
| L3 | Campo `fonte` no JSON | Não criado: sem item corrigido, não há o que citar | Claude, 01/12 |
| L4 | Teste guarda | `PENDENTES_SEM_FONTE` no teste, com o motivo de cada um; comparação por igualdade (item novo sem valor falha; item corrigido tem de sair da lista) e o total fixo em 83 (mais uma ocorrência de um pendente também falha) | Claude, 01/12 |

## Quando o Gustavo trouxer a fonte

1. Item da TACO: trocar o nome no JSON para o nome exato da TACO, `manual: false` (as frutas e legumes viram opções ou um item por fruta, se for a escolha).
2. Item fora da TACO (pão, chia): o valor de rótulo precisa entrar como alimento com fonte (catálogo por migration nova, ou alimento padrão como o Whey da V062), porque o item manual não tem número.
3. Ovo: gramas por unidade com a fonte citada (catálogo por migration nova).
4. Consultorias existentes: migration Java nova que preenche só o valor nulo do item das receitas `origem = 'PADRAO'` (casando nome da receita e `uid` do item), com `consultoria_id` explícito, idempotente.
5. Tirar o item de `PENDENTES_SEM_FONTE`.

## Lista por modelo (antes; depois = igual, nada corrigido)


### Emagrecimento 1800 kcal (10 itens sem kcal)

| Item | Quantidades | Unidade | Motivo | O que foi feito |
|---|---|---|---|---|
| Pão de forma branco | 50 + 50 | g | manual | ficou na lista |
| Ovo, de galinha, inteiro, cozido/10minutos | 2 + 2 | un | un sem gramas por unidade | ficou na lista |
| Frutas (mamão, abacaxi, melão, morango, maçã ou kiwi) | 120 | g | manual | ficou na lista |
| Semente de chia | 10 + 10 + 10 | g | manual | ficou na lista |
| Legumes (brócolis, abobrinha, chuchu, beterraba, vagem ou tomate) | 100 + 100 | g | manual | ficou na lista |

### Manutenção 2200 kcal (10 itens sem kcal)

| Item | Quantidades | Unidade | Motivo | O que foi feito |
|---|---|---|---|---|
| Pão de forma branco | 75 + 50 | g | manual | ficou na lista |
| Ovo, de galinha, inteiro, cozido/10minutos | 3 + 2 | un | un sem gramas por unidade | ficou na lista |
| Frutas (mamão, abacaxi, melão, morango, maçã ou kiwi) | 120 | g | manual | ficou na lista |
| Semente de chia | 10 + 10 + 10 | g | manual | ficou na lista |
| Legumes (brócolis, abobrinha, chuchu, beterraba, vagem ou tomate) | 120 + 120 | g | manual | ficou na lista |

### Ganho de massa 3000 kcal (10 itens sem kcal)

| Item | Quantidades | Unidade | Motivo | O que foi feito |
|---|---|---|---|---|
| Pão de forma branco | 100 + 75 | g | manual | ficou na lista |
| Ovo, de galinha, inteiro, cozido/10minutos | 3 + 3 | un | un sem gramas por unidade | ficou na lista |
| Frutas (mamão, abacaxi, melão, morango, maçã ou kiwi) | 100 | g | manual | ficou na lista |
| Semente de chia | 15 + 10 + 10 | g | manual | ficou na lista |
| Legumes (brócolis, abobrinha, chuchu, beterraba, vagem ou tomate) | 150 + 150 | g | manual | ficou na lista |

### Emagrecimento 1500 kcal (7 itens sem kcal)

| Item | Quantidades | Unidade | Motivo | O que foi feito |
|---|---|---|---|---|
| Pão de forma branco | 50 | g | manual | ficou na lista |
| Ovo, de galinha, inteiro, cozido/10minutos | 2 | un | un sem gramas por unidade | ficou na lista |
| Frutas (mamão, abacaxi, melão, morango, maçã ou kiwi) | 100 + 120 | g | manual | ficou na lista |
| Semente de chia | 10 | g | manual | ficou na lista |
| Legumes (brócolis, abobrinha, chuchu, beterraba, vagem ou tomate) | 100 + 100 | g | manual | ficou na lista |

### Emagrecimento 1600 kcal (5 itens sem kcal)

| Item | Quantidades | Unidade | Motivo | O que foi feito |
|---|---|---|---|---|
| Pão de forma branco | 50 | g | manual | ficou na lista |
| Ovo, de galinha, inteiro, cozido/10minutos | 2 | un | un sem gramas por unidade | ficou na lista |
| Frutas (mamão, abacaxi, melão, morango, maçã ou kiwi) | 100 | g | manual | ficou na lista |
| Legumes (brócolis, abobrinha, chuchu, beterraba, vagem ou tomate) | 100 + 100 | g | manual | ficou na lista |

### Emagrecimento 2000 kcal (5 itens sem kcal)

| Item | Quantidades | Unidade | Motivo | O que foi feito |
|---|---|---|---|---|
| Pão de forma branco | 50 | g | manual | ficou na lista |
| Ovo, de galinha, inteiro, cozido/10minutos | 2 | un | un sem gramas por unidade | ficou na lista |
| Frutas (mamão, abacaxi, melão, morango, maçã ou kiwi) | 100 | g | manual | ficou na lista |
| Legumes (brócolis, abobrinha, chuchu, beterraba, vagem ou tomate) | 100 + 100 | g | manual | ficou na lista |

### Manutenção 2400 kcal (6 itens sem kcal)

| Item | Quantidades | Unidade | Motivo | O que foi feito |
|---|---|---|---|---|
| Pão de forma branco | 60 + 40 | g | manual | ficou na lista |
| Ovo, de galinha, inteiro, cozido/10minutos | 3 | un | un sem gramas por unidade | ficou na lista |
| Frutas (mamão, abacaxi, melão, morango, maçã ou kiwi) | 100 | g | manual | ficou na lista |
| Legumes (brócolis, abobrinha, chuchu, beterraba, vagem ou tomate) | 120 + 120 | g | manual | ficou na lista |

### Manutenção 2600 kcal (7 itens sem kcal)

| Item | Quantidades | Unidade | Motivo | O que foi feito |
|---|---|---|---|---|
| Pão de forma branco | 75 + 50 | g | manual | ficou na lista |
| Ovo, de galinha, inteiro, cozido/10minutos | 3 + 2 | un | un sem gramas por unidade | ficou na lista |
| Legumes (brócolis, abobrinha, chuchu, beterraba, vagem ou tomate) | 120 + 120 | g | manual | ficou na lista |
| Frutas (mamão, abacaxi, melão, morango, maçã ou kiwi) | 120 | g | manual | ficou na lista |

### Ganho de massa 2800 kcal (7 itens sem kcal)

| Item | Quantidades | Unidade | Motivo | O que foi feito |
|---|---|---|---|---|
| Pão de forma branco | 75 + 60 | g | manual | ficou na lista |
| Ovo, de galinha, inteiro, cozido/10minutos | 3 + 2 | un | un sem gramas por unidade | ficou na lista |
| Frutas (mamão, abacaxi, melão, morango, maçã ou kiwi) | 100 | g | manual | ficou na lista |
| Legumes (brócolis, abobrinha, chuchu, beterraba, vagem ou tomate) | 120 + 120 | g | manual | ficou na lista |

### Ganho de massa 3200 kcal (8 itens sem kcal)

| Item | Quantidades | Unidade | Motivo | O que foi feito |
|---|---|---|---|---|
| Pão de forma branco | 75 + 60 | g | manual | ficou na lista |
| Ovo, de galinha, inteiro, cozido/10minutos | 3 + 2 | un | un sem gramas por unidade | ficou na lista |
| Frutas (mamão, abacaxi, melão, morango, maçã ou kiwi) | 100 + 100 | g | manual | ficou na lista |
| Legumes (brócolis, abobrinha, chuchu, beterraba, vagem ou tomate) | 120 + 120 | g | manual | ficou na lista |

### Ganho de massa 3500 kcal (8 itens sem kcal)

| Item | Quantidades | Unidade | Motivo | O que foi feito |
|---|---|---|---|---|
| Pão de forma branco | 75 + 70 | g | manual | ficou na lista |
| Ovo, de galinha, inteiro, cozido/10minutos | 3 + 2 | un | un sem gramas por unidade | ficou na lista |
| Frutas (mamão, abacaxi, melão, morango, maçã ou kiwi) | 100 + 100 | g | manual | ficou na lista |
| Legumes (brócolis, abobrinha, chuchu, beterraba, vagem ou tomate) | 120 + 120 | g | manual | ficou na lista |
