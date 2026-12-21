# Substitutos da dieta por calorias

Situação: Entregue (PR #401, merge `9e3d31032` em 18/12/2026, 7 checks verdes) · Onde: main · Atualizado: 18/12/2026

## Objetivo
O substituto de um alimento da dieta passa a entregar as mesmas calorias do original (pedido do Saraiva), pela mesma conta e pelo mesmo seletor "Manter" do "Trocar alimento", e o aluno vê a quantidade e a kcal de cada opção.

## Decisões
| # | Decisão | Valor | Quem decidiu |
| --- | --- | --- | --- |
| 1 | Base da equivalência do substituto | Calorias por padrão (opção A); o seletor "Manter: Calorias \| Carboidrato \| Proteína \| Gordura \| Quantidade" é o da troca | Gustavo, 18/12 |
| 2 | Uma regra só | `calcularTroca` (`dominio/trocaPorEquivalencia.ts`) serve a troca e o substituto; `dominio/substitutos.ts` só a chama (`paraSubstituto`: sem medida caseira, passo de 5 g ou ½ unidade) | Gustavo, 18/12 |
| 3 | Diferença que sobra | "≈ mesmas calorias" abaixo de 5 kcal; senão "diferença de +8 kcal" (`textoDoResto`) | Gustavo, 18/12 |
| 4 | Substituto antigo | Não muda sozinho; fora do padrão de calorias, o editor mostra "Recalcular pelas calorias" | Gustavo, 18/12 |
| 5 | kcal do substituto | Campo `kcal` opcional no substituto (JSON da dieta, sem migration); o aluno só vê com o modo de exibição que mostra kcal; PDF não muda | Claude (a confirmar) |
| 6 | Sem o macro escolhido no alimento | Não há equivalência (não cai em outra base): o alimento fica indisponível com o motivo; troque o "Manter" | Claude (a confirmar) |

## Passos
- [x] 1. Regra única, tipos e testes de domínio — jest verde
- [x] 2. Backend: `Substituto.kcal` anulável + validação + testes — ValidadorDietaTest e DietaAvancadaIntegrationTest verdes
- [x] 3. Editor do treinador: seletor Manter no substituto, kcal e diferença por linha, "Recalcular pelas calorias" — e2e `dieta-alimento-aberto-14-12` e `escolher-alimento-modal` (28 passaram, 5 resoluções e 360/390/430)
- [x] 4. Aluno: "ou Macarrão · 110 g · 154 kcal" (só no modo que mostra kcal) — `SubstitutosDoItem.test.tsx`
- [x] 5. e2e guarda de largura nas telas mexidas (as 5 resoluções já existentes + celular 360/390/430)

## Fora do escopo
- PDF da dieta com kcal do substituto; macro predominante como opção pré-selecionada.

## O que ficou para trás
- Abaixo de 50 g o "Trocar alimento" arredonda de 1 em 1 g; o substituto mantém 5 g (pedido). Se quiserem uma regra só também no passo, é uma linha em `arredondarNoPasso`.
- Substituto digitado à mão sem kcal gravada continua sem kcal para o aluno até o "Recalcular pelas calorias".
- Substituto com macros (para a barra de proteína da marcação): feito na frente de marcação (`marcar-alimentos-da-dieta-18-12.md`).
