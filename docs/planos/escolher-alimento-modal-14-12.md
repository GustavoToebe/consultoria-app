# Escolher alimento no padrão do "Escolher exercício"

Situação: Concluída em 15/12/2026 · Onde: branch `front/escolher-alimento-modal` · Atualizado: 15/12/2026

## Objetivo
Trocar alimento, Adicionar alimento e Adicionar substituto (editor de dieta) passam a usar o mesmo modal do "Escolher
exercício": busca, "Filtrando: … · Limpar filtros", painel de filtros com contagens (ao lado em ≥ 1440, por cima de 1024 a
1439, etapa "Filtros (N)" abaixo), lista em `listbox` com ícone e a marca "Atual". Nenhuma regra muda: a quantidade sugerida
do substituto, os macros e o que é salvo continuam os mesmos.

## Decisões
| # | Decisão | Valor | Quem decidiu |
| --- | --- | --- | --- |
| D1 | Casca genérica | `treinador/FolhaDeEscolhaDaBiblioteca` (folha nos três modos, barra com chips, listbox com teclado, Mostrar mais); o exercício e o alimento só dizem itens, filtros e a linha. O comportamento do exercício não muda | Gustavo (pedido de 14/12) |
| D2 | Macro predominante | O macro que mais pesa nas kcal (P e C × 4, G × 9), a mesma regra de `dominio/substitutos`; independe da base. Sem macros = nenhum (fora do filtro) | sessão |
| D3 | Origem | Derivada de `fonte` + `origem` do alimento: "TACO" e "Batel Grill" pela fonte; senão "Catálogo" (CATALOGO), "Importado" (IMPORTACAO) ou "Consultoria" (MANUAL). "Criados por você" fica de fora: o alimento não guarda o autor | sessão |
| D4 | Trocar mostra o atual | O alimento trocado aparece com "Atual" e escolhê-lo só fecha (como o exercício); antes ele sumia da lista | Gustavo (pedido de 14/12) |
| D5 | "Mais parecido com o atual" | Só no substituto: mesmo macro predominante primeiro, depois a menor diferença entre a kcal da quantidade sugerida e a do item; sem quantidade sugerida, no fim | sessão (dados que já existem) |
| D6 | Legenda e explicação no ⓘ | A legenda P, C, G, Fibra e a frase da quantidade sugerida vão para o ⓘ do cabeçalho da lista (`ui/DicaDeTexto`, texto) | Gustavo (pedido de 14/12) |

## Passos
- [x] 1. Casca genérica `treinador/FolhaDeEscolhaDaBiblioteca` e o exercício nela; `ChipsComContagem` e o rótulo do `FiltroDeGrupos` viraram parâmetros — commit: ver o PR
- [x] 2. Regras puras do alimento (`dominio/escolhaDoAlimento`; `equivalencia` e `macroPredominante` em `dominio/substitutos`, a conta igual) com jest — commit: ver o PR
- [x] 3. `FolhaAlimentos` na casca (ícone do grupo, origem, "Atual", quantidade sugerida, filtros com contagens, "Mais parecido com o atual") — commit: ver o PR
- [x] 4. e2e `escolher-alimento-modal` (adicionar, trocar, substituto, filtros e contagens, celular, temas e "sem faixa vazia" do modal de 1280 a 3440) e os e2e de dieta e do exercício — commit: ver o PR

## Fora do escopo
- `importacao/BuscaNaBiblioteca` e a escolha da planilha completa: são buscas de termo da importação, não este modal.
- Suplementos e "Outros" (`FolhaSuplementos`, `FolhaErgogenicos`): outra lista.

## O que ficou para trás
- "Criados por você" na Origem: o alimento não guarda quem o criou (só `origem` MANUAL, CATALOGO ou IMPORTACAO e a `fonte`).
- A medida "sem faixa vazia" do modal foi feita só no "Adicionar substituto" (o pedido); o "Escolher exercício" segue sem guarda de faixa própria.
