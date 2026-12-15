# Item sem kcal e macros visível na linha do editor de dieta

Situação: Concluída em 15/12/2026 · Onde: branch `dieta-item-sem-valor` · Atualizado: 14/12/2026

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
| D8 | ⓘ do Total do dia | Abre a lista no fluxo, logo abaixo do título (não balão): o balão ficava por baixo da descrição e dos cartões, porque a linha do título do `Cartao` (ui/) não sobe de camada; mudar `ui/` ficou fora | Sessão, 15/12 |
| D10 | Linhas do aviso (15/12) | Uma linha por item, dentro da caixa: refeição primeiro em semibold (até 50% da linha, "Almoço · opção B" quando há mais de uma opção), alimento com reticências, seta no fim, linha inteira clicável; sublinhado só no hover/foco; texto completo no `title` e no nome acessível ("Mostrar refeição · alimento"); a caixa ocupa a largura da coluna | Pedido do Gustavo, 15/12 |
| D9 | Leitura (`/dietas/:id`) | O aviso lista os itens sem link (não há item para abrir); antes o "Mostrar o primeiro" não fazia nada | Sessão, 15/12 |

## Passos
- [x] 1. Regra pura (`itemSemValor`, `soFaltaFibra`, nome da refeição no `ItemSemValor`, lista do aviso) com jest — commit: —
- [x] 2. Linha do alimento (ícone, borda, fundo, "sem valor", dica da fibra, bloco com as duas saídas no item aberto) — commit: —
- [x] 3. Chip na refeição, links no aviso do Total do dia, ⓘ com as notas de parcial, opção B marcada — commit: —
- [x] 4. e2e da área (dieta-item-sem-valor-14-12, dieta-total-parcial-hotfix, fibra-do-alimento, total-do-dia-em-cartoes-11-12, modo-somente-leitura-dieta) e o teste-guarda "sem faixa vazia" nas rotas `Plano · Dieta` (nova entrada "itens sem valor"); typecheck, lint e jest verdes — commit: no PR
- [x] 5. Aviso em linhas (D10): `linksDoAviso` com `onde`/`alimento`, `TotalDoDia` com uma linha por item; e2e `dieta-aviso-sem-valor-linhas-15-12` (390, 1280 e 1920, nomes longos e dois alimentos iguais) e os da dieta verdes (68 de 68) — commit: no PR

## Fora do escopo
- Visualização em leitura da dieta (`RefeicaoEmLeitura`) e a prévia do modelo: não usam a linha do editor; não mudam.

## O que ficou para trás
- Nativo: o foco em "Trocar alimento" e "Informar valores" é só da web (no celular o item abre e o leitor segue a linha).
- Balão do ⓘ por cima: pede a linha do título do `ui/Cartao` subir de camada (peça compartilhada; não mexido).
