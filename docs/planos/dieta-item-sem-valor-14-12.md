# Item sem kcal e macros visível na linha do editor de dieta

Situação: Em andamento · Onde: branch `dieta-item-sem-valor` · Atualizado: 14/12/2026

## Objetivo
No editor de dieta, o item sem kcal, proteína, carboidrato ou gordura (ex.: "Frutas (mamão, abacaxi…)") aparece marcado na
própria linha, com caminho direto para resolver ("Trocar alimento" ou "Informar valores"). Nenhuma conta muda: o item
continua fora da soma e os totais continuam "parciais" como antes.

## Decisões
| # | Decisão | Valor | Quem decidiu |
| --- | --- | --- | --- |
| D1 | Regra do "sem valor" | Uma só, `itemSemValor` em `dominio/dieta.ts` (falta kcal, P, C ou G), a mesma do aviso do Total do dia | Pedido do Gustavo, 14/12 |
| D2 | Só falta a fibra | Sem ícone nem marca; a célula "—" ganha a dica "Fibra não informada para este alimento" | Pedido do Gustavo, 14/12 |
| D3 | Ícone ⚠ | Decorativo dentro do botão da linha (botão dentro de botão quebra a acessibilidade); tocar na linha abre o item | Sessão, 14/12 |
| D4 | "Informar valores" | Só no item manual (é o único com campos de kcal e macros); o item da biblioteca tem só "Trocar alimento" | Sessão, 14/12 (o código já era assim) |
| D5 | "Trocar alimento" | Abre a mesma folha de troca de hoje (`FolhasDaDieta`, tipo `trocar`); passa a valer também no item manual sem valor | Sessão, 14/12 |
| D6 | Chip da refeição | Conta os itens sem valor da opção A (é o subtotal que ele substitui); sem nenhum valor somado, diz só "N itens sem valor" | Sessão, 14/12 |
| D7 | Aviso do Total do dia | Até 5 links "Item · Refeição" e "e mais N"; cartão na largura do conteúdo; as notas de parcial vão para o ⓘ do título | Pedido do Gustavo, 14/12 |

## Passos
- [ ] 1. Regra pura (`itemSemValor`, `soFaltaFibra`, nome da refeição no `ItemSemValor`, lista do aviso) com jest — commit: —
- [ ] 2. Linha do alimento (ícone, borda, fundo, "sem valor", dica da fibra, bloco com as duas saídas no item aberto) — commit: —
- [ ] 3. Chip na refeição, links no aviso do Total do dia, ⓘ com as notas de parcial, opção B marcada — commit: —
- [ ] 4. e2e da área e o teste-guarda "sem faixa vazia" da dieta; PR e merge — commit/run: —

## Fora do escopo
- Visualização em leitura da dieta (`RefeicaoEmLeitura`) e a prévia do modelo: não usam a linha do editor; não mudam.

## O que ficou para trás
- (preencher na entrega)
