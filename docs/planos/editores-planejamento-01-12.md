# Editores do Planejamento (01/12): modal de modelo de dieta, editor de dieta, mobilidade e modelos prontos

Situação: Em andamento · Onde: branch `editores-planejamento-01-12` (worktree `consultoria-app-editores-01-12`, saída da `origin/main` be46ab01) · Atualizado: 01/12/2026

Fonte: pedido do Gustavo em 01/12/2026 (conversa), capturas dele a ~2000 px. Validade: vale enquanto `FolhaReceitas.tsx`, `EditorDeDieta.tsx`, `SecoesDeMobilidade.tsx`, `ItemDeMobilidade.tsx` e `receitas-padrao/dietas/*.json` não mudarem; antes de reutilizar, conferir o commit da base. **Nada sobe antes de o Gustavo ver** (sem push da branch, sem PR, sem merge, sem push na `main`).

## Objetivo
Os editores do Planejamento passam a usar a largura da tela (dieta e mobilidade), o modal "Modelo de dieta" fica no formato de "Usar receita" e "Usar semana de treino", e todo modelo pronto de dieta abre com kcal em todos os itens que têm fonte.

## Alinhamento com a sessão de telas largas (`telas-tela-larga-30-11`)
Não há plano, branch nem texto dela no repositório nem nas worktrees (conferido em 01/12; o `design-e-front.md` não tem mudança pendente sobre dieta ou mobilidade). Vale a regra já registrada (28/11, 4.10): **o espaço que sobra vai para as colunas, nunca para os vãos**; vão fixo de 24 px; bloco centralizado. Não se mexe nas telas de Configurações nem em `dominio/colunasDoEditor.ts` (compartilhado com o questionário; o e2e trava 440/720/2428). Se a outra sessão registrar regra diferente, esta frente se alinha antes do merge.

## Decisões
| # | Decisão | Valor | Quem decidiu |
| --- | --- | --- | --- |
| D1 | Modal "Modelo de dieta" | Mesma casca da `FolhaUsarSemana` (folha larga, lista à esquerda, prévia à direita, rodapé com aviso e "Usar este modelo"; celular em passos). Sem peça nova em `ui/` | Gustavo, 01/12 |
| D2 | Filtros do modal | Objetivo (emagrecimento, manutenção, ganho de massa) e origem (padrão do app, da consultoria) | Gustavo, 01/12 |
| D3 | Editor de dieta em tela larga | Tabela de alimentos usa a largura da coluna central; Orientações abre no mesmo lugar dos outros complementos; Observações usa a largura disponível. Muda o uso local da `LARGURA_TEXTO_CORRIDO`, nunca o valor do token | Gustavo, 01/12 |
| D4 | Editor de mobilidade | Tabela da seção usa a largura; "Adicionar próxima seção" é continuação da lista; Resumo e pendências resolvidos; "Seções (N)" integrado | Gustavo, 01/12 |
| D5 | Modelos prontos de dieta | Primeiro a lista dos itens sem valor por modelo; depois só o que tem fonte citada (TACO quando houver equivalente; rótulo ou tabela oficial para o manual; gramas por unidade da TACO ou da medida caseira do projeto). Valor sem fonte não entra: fica na lista para o Gustavo | Gustavo, 01/12 |
| D6 | Capturas | 1366, 1920 e 2560 px e 390 px, escuro e claro, antes e depois, em `Documents\capturas\editores-01-12\{antes,depois}\`; antes = build da `origin/main` sem mudança | Gustavo, 01/12 |

## Passos
- [ ] 1. Plano e índice (este arquivo) — commit: —
- [ ] 2. Capturas "antes" (build de referência `dist-e2e-antes`) — commit: —
- [ ] 3. T-001 modal "Modelo de dieta" — commit: —
- [ ] 4. T-002 editor de dieta em tela larga — commit: —
- [ ] 5. T-003 editor de mobilidade — commit: —
- [ ] 6. T-004 modelos prontos de dieta: lista dos itens sem valor, correções com fonte, teste que garante kcal — commit: —
- [ ] 7. Verificação: typecheck, lint, jest, e2e das telas tocadas, `mvn verify` (a API muda), capturas "depois" — commit: —
- [ ] 8. Relatório ao Gustavo (antes/depois e lista do item 4) — commit: —

## Fora do escopo
- Telas de Configurações (sessão `telas-tela-larga-30-11`).
- Valor nutricional sem fonte.

## O que ficou para trás
- (a preencher na entrega; cada sobra também vai para "Pendências soltas" no README)
