# Modo simples do editor de treino

Situação: Em andamento · Onde: branch `modo-simples-do-editor` (worktree `consultoria-app-modo-simples`, saída de `origin/lote-01-12` `20fc691b`; sem push até o ok escrito do Gustavo) · Atualizado: 01/12/2026

Origem: pedido R1130-C02 (treinador "basicão" que só faz "4 de 12"). Base de dados: nenhuma mudança; **sem migration, sem API**.

## Objetivo
Dar ao treinador que só prescreve "N séries × repetições, descanso" um editor enxuto: no lugar da tabela SÉRIES, **uma linha** "N séries · Trabalho · repetições · descanso". O editor avançado não muda (exceto o segmentado Simples · Avançado no topo e a correção da quebra de linha do descanso). O "modo" é só a forma de ver: nada é guardado no treino; cada linha simples vira N séries de trabalho normais, e o aluno, o PDF, o histórico e o volume seguem iguais.

## Decisões
| # | Decisão | Valor | Quem decidiu |
| --- | --- | --- | --- |
| D1 | Sem formato novo: uma linha simples = N `Serie` de trabalho iguais (uids preservados ao mudar N: mantém as `min(N, antigo)` primeiras, acrescenta clones da última, tira do fim). Nada de "este treino é simples". | pedido | Gustavo (ajuste 1) |
| D2 | Um exercício é **simples** quando todas as séries são do mesmo tipo de papel TRABALHO e iguais entre si em repetições, descanso, carga e esforço, sem técnica, sem carga em %, sem observação de série diferente e fora de grupo (superset etc.). Qualquer outro caso é **Avançado** (selo, tabela atual, somente leitura no simples). Campos do cartão (cadência, isometria, observação, alternativas, progressão) não tornam o exercício avançado. | proposta | Claude, a confirmar |
| D3 | Esforço (RIR/RPE) uniforme entre as séries é preservado no simples (a linha não o mostra; novas séries clonam a última). Esforço diferente por série = Avançado. | conservadora | Claude, a confirmar |
| D4 | Cardio é simples só com **duração** (sem distância, ritmo, zona nem intervalado); a linha mostra só Duração. | pedido (R1128-C13) | Gustavo |
| D5 | Preferência `modoDoEditor` (`SIMPLES` \| `AVANCADO` \| nulo = nunca escolheu) fica em `Preferencias` (AsyncStorage `treinos:<usuarioId>:preferencias`), como `previaNoEditor`: **por pessoa neste aparelho**, sem API. Não sincroniza entre aparelhos (limite aceito; sincronizar pediria API/migration). | pedido ("preferências que já existem") | Claude, a confirmar |
| D6 | "Nunca escolheu": o "Novo treino" abre com **Simples recomendado e marcado**; o editor aberto direto (URL, plano existente) com preferência nula **mantém o editor de hoje (Avançado)**, para o editor avançado e os e2e dele ficarem intactos. Quem marca "Usar este modo nos próximos treinos" passa a abrir sempre no modo guardado. | leitura conservadora | Claude, **confirmar com o Gustavo** |
| D7 | Treino importado da planilha abre no modo preferido; exercícios com aquecimento, feeder, back off, técnica ou % aparecem com selo "Avançado" (somente leitura no simples); os só de séries de trabalho ficam editáveis. | pedido (ajuste 6) | Gustavo |
| D8 | Ajuste 3 (sem setas ← → no cabeçalho da sessão): **já atendido** (as setas viraram "Mover sessão para antes/depois" no menu "…" em `CartaoSessao`). Arrastar a aba e "Mover para…" mudariam o cabeçalho do avançado: **não entram** sem o ok do Gustavo. | conservadora | Claude, **decidir com o Gustavo** |
| D9 | A herança do exercício de cima (séries, repetições, descanso) só vale **no simples**, quando o de cima é simples e da mesma natureza (força × cardio). No avançado, `adicionarExercicio` nasce como hoje. | conservadora | Claude |
| D10 | Sem painel "Prévia para o aluno" na coluna direita (nem no dia vazio): só o "Ver como o aluno" do topo. A "Prévia para o aluno" por série do editor avançado (`EditorDoGrupoDeSeries`) não muda. | pedido (ajuste 2) | Gustavo |
| D11 | Carga opcional no simples: no "…" do exercício ("Carga (opcional)"), em kg ou na unidade da pessoa; vazia, a carga fica como estava (ou a padrão da metodologia). | pedido (ajuste 7) | Gustavo |
| D12 | Descanso com vários valores quebrando linha na tabela do avançado: correção só de layout em `TabelaDeBlocos` (texto "1 min 30 s, 2 min" de `resumoDoBloco.juntar` não muda). | pedido | Gustavo |
| D13 | Avisos de lesão e alergia do lote-02-12 esperam este PR; arquivos combinados com a sessão gusta-ec em 01/12 (ela fica com dieta, API e o componente próprio do aviso de treino). | combinado | Gustavo / gusta-ec |
| D14 | Segmentado Simples · Avançado = o `ui/Escolha compacta` de hoje (seleção neutra, igual ao Faixa · Exata · AMRAP); a cor de ação só nos botões. Mudar o `Escolha` para a cor de ação seria design system (suíte e2e inteira): **não feito**. | conservadora | Claude, **confirmar com o Gustavo** |
| D15 | "Criar grupo" (superset) continua no simples; o exercício agrupado passa a Avançado (somente leitura, "Editar no Avançado"). | conservadora | Claude, a confirmar |
| D16 | O segmentado e o modo valem também nos modelos do Planejamento (semana e dia). O modo vem da URL `?modo=simples\|avancado` (mantida; o segmentado só muda a visão e não grava preferência nem marca "Alterações não salvas"), depois da preferência, depois Avançado. | conservadora | Claude, a confirmar |

## Passos
- [ ] 1. Plano + índice (este arquivo) — commit/run: —
- [ ] 2. `plano-front`: desenho dentro do editor atual (tabela SÉRIES → uma linha, selo, aviso de voltar ao simples, "Novo treino", dia vazio, 390 px) — commit/run: —
- [ ] 3. Regra pura em `dominio/modoSimples.ts` (+ preferência `modoDoEditor`) com jest — commit/run: —
- [ ] 4. Tela: segmentado, linha simples, selo "Avançado", aviso, dia vazio, herança, "Novo treino", cardio, descanso — commit/run: —
- [ ] 5. e2e: criar no simples, alternar sem perder nada, voltar ao simples com exercício avançado, importado com tipos, aluno vendo igual — commit/run: —
- [ ] 6. Capturas lado a lado (avançado × simples, claro e escuro, 1920 e 390 px; modal, aviso, dia vazio) e relatório — commit/run: —
- [ ] 7. Rebase sobre `origin/main` depois do #127, bateria completa (tsc, lint, jest, build, e2e), revisão — commit/run: —
- [ ] 8. PR (só depois do #127 no main e do ok escrito do Gustavo; sem merge) — commit/run: —

## Fora do escopo
- Qualquer mudança no editor avançado além do segmentado e da quebra do descanso (perguntar antes).
- Arrastar a aba da sessão e "Mover para…" no cabeçalho (D8).
- Sincronizar a preferência entre aparelhos (pediria API/migration).
- Avisos de lesão e alergia nos editores (lote-02-12, `restricoes-do-aluno`).

## O que ficou para trás
- (preencher na entrega; cada sobra também vai para "Pendências soltas" do README)
