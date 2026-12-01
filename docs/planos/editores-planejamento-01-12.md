# Editores do Planejamento (01/12): modal de modelo de dieta, editor de dieta, mobilidade e modelos prontos

Situação: Em andamento · Onde: branch `editores-planejamento-01-12` (worktree `consultoria-app-editores-01-12`, saída da `origin/main` be46ab01) · Atualizado: 01/12/2026

Fonte: pedido do Gustavo em 01/12/2026 (conversa), capturas dele a ~2000 px. Validade: vale enquanto `FolhaReceitas.tsx`, `EditorDeDieta.tsx`, `SecoesDeMobilidade.tsx`, `ItemDeMobilidade.tsx` e `receitas-padrao/dietas/*.json` não mudarem; antes de reutilizar, conferir o commit da base. **Nada sobe antes de o Gustavo ver** (sem push da branch, sem PR, sem merge, sem push na `main`).

## Objetivo
Os editores do Planejamento passam a usar a largura da tela (dieta e mobilidade), o modal "Modelo de dieta" fica no formato de "Usar receita" e "Usar semana de treino", e todo modelo pronto de dieta abre com kcal em todos os itens que têm fonte.

## Alinhamento com a sessão de telas largas (`telas-tela-larga-30-11`)
Não há plano, branch nem texto dela no repositório nem nas worktrees (conferido em 01/12; o `design-e-front.md` não tem mudança pendente sobre dieta ou mobilidade). Vale a regra já registrada (28/11, 4.10): **o espaço que sobra vai para as colunas, nunca para os vãos**; vão fixo de 24 px; bloco centralizado. Não se mexe nas telas de Configurações nem em `dominio/colunasDoEditor.ts` (compartilhado com o questionário; o e2e trava 440/720/2428). Se a outra sessão registrar regra diferente, esta frente se alinha antes do merge.

## O que já estava pronto no main (conferido em 01/12 contra o bfbc11bf, "receita do treino em Mobilidade e Dieta")
As capturas "antes" saem do build do `origin/main` be46ab01, que já traz o `bfbc11bf`; as capturas do Gustavo (~2000 px) provavelmente são de antes do deploy de 30/11. Por elas:
- Dieta 2(a), tabela de alimentos: já preenche a coluna central até o Total do dia. Não refeito.
- Dieta 2(b), Orientações: já abre no inspetor (coluna central), no mesmo lugar das Observações e da Suplementação. Não refeito.
- Dieta 2(c), Observações: continua em ~620 px (72ch) com o resto vazio. Falta.
- Mobilidade, tabela da seção: já usa a largura da coluna. Faltam "Seções (N)" solto, "Adicionar próxima seção" de 260 px e a caixa vazia do Resumo.
- Item 1, modal "Modelo de dieta": não coberto pelo lote 30/11 (seguia a lista de cartões).

## Decisões
| # | Decisão | Valor | Quem decidiu |
| --- | --- | --- | --- |
| D1 | Modal "Modelo de dieta" | Mesma casca da `FolhaUsarSemana` (folha larga, lista à esquerda, prévia à direita, rodapé com aviso e "Usar este modelo"; celular em passos). Sem peça nova em `ui/` | Gustavo, 01/12 |
| D2 | Filtros do modal | Objetivo (emagrecimento, manutenção, ganho de massa) e origem (padrão do app, da consultoria) | Gustavo, 01/12 |
| D3 | Editor de dieta em tela larga | Tabela de alimentos usa a largura da coluna central; Orientações abre no mesmo lugar dos outros complementos; Observações usa a largura disponível. Muda o uso local da `LARGURA_TEXTO_CORRIDO`, nunca o valor do token | Gustavo, 01/12 |
| D4 | Editor de mobilidade | Tabela da seção usa a largura; "Adicionar próxima seção" é continuação da lista; Resumo e pendências resolvidos; "Seções (N)" integrado | Gustavo, 01/12 |
| D5 | Modelos prontos de dieta | Primeiro a lista dos itens sem valor por modelo; depois só o que tem fonte citada (TACO quando houver equivalente; rótulo ou tabela oficial para o manual; gramas por unidade da TACO ou da medida caseira do projeto). Valor sem fonte não entra: fica na lista para o Gustavo | Gustavo, 01/12 |
| D7 | Prévia (acréscimo de 01/12) | Sai o botão "Prévia" de dentro de cada série e de cada item/bloco (treino: série; dieta: item de alimento, Orientações e Observações). Entra um único "Ver como o aluno" no cabeçalho, reaproveitando `treinador/plano/FolhaVerComoAluno` e a prévia da mobilidade; sem peça nova. Treino: Semanas de treino, Dias de treino e Receitas de séries (a receita mostra as séries como o aluno as vê num exercício); dieta: modelo e dieta do aluno (a dieta inteira). No editor de treino do aluno sai a prévia da série e fica só o botão do topo | Gustavo, 01/12 |
| D8 | Paginação (acréscimo de 01/12) | Uma peça única em `ui/` (números de página, anterior/próxima, "X–Y de N"; compacta no celular; `nav` com rótulo e página atual anunciada), usada nas 11 listas do Planejamento (Treino, Dieta, Pacotes, Mobilidade, Atualização, Anamnese, Inscrição, Semanas de treino, Dias de treino, Receitas de séries e a lista de Metodologias). Página fixa (ex.: 20), lista toda numa página quando couber; busca e filtros voltam à página 1; a página sobrevive a abrir um modelo e voltar. Se a API devolve a lista inteira, pagina no app; se a rota já pagina, usa a dela | Gustavo, 01/12 |
| D6 | Capturas | 1366, 1920 e 2560 px e 390 px, escuro e claro, antes e depois, em `Documents\capturas\editores-01-12\{antes,depois}\`; antes = build da `origin/main` sem mudança | Gustavo, 01/12 |

## Passos
- [ ] 1. Plano e índice (este arquivo) — commit: —
- [ ] 2. Capturas "antes" (build de referência `dist-e2e-antes`) — commit: —
- [ ] 3. T-001 modal "Modelo de dieta" — commit: —
- [ ] 4. T-002 editor de dieta em tela larga — commit: —
- [ ] 5. T-003 editor de mobilidade — commit: —
- [ ] 6. T-004 modelos prontos de dieta: lista dos itens sem valor, correções com fonte, teste que garante kcal — commit: —
- [ ] 6b. T-005 prévia: sai a Prévia por série/item/bloco e entra "Ver como o aluno" no cabeçalho (treino e dieta; mobilidade conforme o mapa); capturas do cabeçalho e da prévia aberta em 1920 e 390 — commit: —
  - Acréscimo de 01/12 (pedido do Gustavo): o modelo de uma refeição também tem o "Ver como o aluno" no cabeçalho, com só a refeição na aba Dieta do aluno (`planoDaRefeicao` em `dominio/previaDoAluno.ts`); e2e `ver-como-aluno-refeicao-01-12.spec.ts`, capturas `depois/ver-como-aluno-refeicao-*` (1366 e 390, claro e escuro) — commit: —
- [ ] 6c. T-006 paginação das listas do Planejamento (peça única em `ui/`, regra pura com teste, e2e numa lista com mais de uma página, capturas a 1920 e 390) — commit: —
- [ ] 7. Verificação: typecheck, lint, jest, e2e das telas tocadas, `mvn verify` (a API muda), capturas "depois" — commit: —
- [ ] 8. Relatório ao Gustavo (antes/depois e lista do item 4) — commit: —

## Fora do escopo
- Telas de Configurações (sessão `telas-tela-larga-30-11`).
- Valor nutricional sem fonte.

## O que ficou para trás
- (a preencher na entrega; cada sobra também vai para "Pendências soltas" no README)
- T-004: chia (USDA FoodData Central, informada pelo Gustavo), ovo em `un` (TACO 488 com 50 g por unidade) e pão de forma branco (USDA FoodData Central, SR Legacy, FDC ID 174924 / NDB 18069, 25 g por fatia; o pedido do "pão tradicional da TACO" foi trocado pela USDA por decisão do Gustavo, porque a TACO não tem o item) corrigidos pela V130 (consultorias novas e existentes). Seguem sem kcal só "Frutas (…)" e "Legumes (…)", 36 itens (decisão do Gustavo). Detalhe em [modelos-de-dieta-itens-sem-valor-01-12.md](modelos-de-dieta-itens-sem-valor-01-12.md).
