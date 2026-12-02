# Modo simples do editor de treino

Situação: Pronto para teste local (sem push; aguardando ok escrito do Gustavo) · Onde: branch `modo-simples-do-editor` (worktree `consultoria-app-modo-simples`, saída de `origin/lote-01-12` `20fc691b`; sem push até o ok escrito do Gustavo) · Atualizado: 01/12/2026

Origem: pedido R1130-C02 (treinador "basicão" que só faz "4 de 12"). Base de dados: nenhuma mudança; **sem migration, sem API**.

## Objetivo
Dar ao treinador que só prescreve "N séries × repetições, descanso" um editor enxuto: no lugar da tabela SÉRIES, **uma linha** "N séries · Trabalho · repetições · descanso". O editor avançado não muda (exceto o segmentado Simples · Avançado no topo e a correção da quebra de linha do descanso). O "modo" é só a forma de ver: nada é guardado no treino; cada linha simples vira N séries de trabalho normais, e o aluno, o PDF, o histórico e o volume seguem iguais.

## Decisões
| # | Decisão | Valor | Quem decidiu |
| --- | --- | --- | --- |
| D1 | Sem formato novo: uma linha simples = N `Serie` de trabalho iguais (uids preservados ao mudar N: mantém as `min(N, antigo)` primeiras, acrescenta clones da última, tira do fim). Nada de "este treino é simples". | pedido | Gustavo (ajuste 1) |
| D2 | Um exercício é **simples** quando todas as séries são do mesmo tipo de papel TRABALHO e iguais entre si em repetições, descanso, carga e **RIR (igual em todas, ou nenhuma tem)**, sem técnica, sem carga em %, **sem RPE nem observação da série** e fora de grupo (superset etc.). Qualquer outro caso é **Avançado** (selo, tabela atual, somente leitura no simples). Campos do cartão (cadência, isometria, observação do exercício, alternativas, progressão) não tornam o exercício avançado. | revista em 02/12 (D19) | Claude; D19 do Gustavo |
| D3 | ~~Esforço (RIR/RPE) uniforme entre as séries é preservado no simples (invisível).~~ **Substituída pela D19 revista** (02/12): o RIR igual em todas as séries aparece na linha; o resto do esforço (RIR diferente, RPE) é Avançado. | substituída | Gustavo (D19) |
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
| D17 | Ajuste do teste local (02/12): o aviso "Mudar para o modo Simples?" deixa de ser `PainelConfirmacao` de 480 px com "e mais N" e vira uma `Folha` (680 px no PC, tela cheia no celular) com resumo numa frase, lista **completa** rolável agrupada por sessão (nome à esquerda, recursos à direita ou embaixo no celular, numa linha de texto suave separada por " · ") e rodapé fixo ("Continuar no Avançado" e "Mudar para o Simples"). Sem peça compartilhada nova nem alterada. O diálogo passou de `alertdialog` para `dialog` (a `Folha`); "Mudar para o Simples" espera a folha fechar antes de gravar `?modo=` (a `Folha` mexe no histórico). | pedido | Gustavo (02/12) |
| D18 | Ajuste do teste local (02/12): "Novo treino" abre numa `Folha` de 680 px (só treino; dieta e mobilidade seguem 600) e "Como você quer montar" são dois cartões selecionáveis lado a lado (empilhados em 390 px), com o `radiogroup` nomeado, setas do teclado e o selo neutro "Recomendado" só quando a pessoa nunca escolheu; seleção igual à do `OpcaoCartao` (neutra). Os cartões são locais em `CartaoPlanos.tsx` porque `OpcaoCartao` não tem canto para o selo nem setas. | pedido | Gustavo (02/12) |
| D19 | **O Simples nunca esconde dado da série; o que conta como simples aparece na linha** (Gustavo, 02/12; opção C depois de medir que a metodologia padrão dá RIR 0 à WS, o que deixaria quase todo o conteúdo existente como Avançado). **Simples:** RIR igual em todas as séries (inclusive 0, que a tela escreve "0 (Falha)"): a linha mostra o RIR como mostra a carga fixa, com um ⓘ de uma frase; sem RIR, a linha não mostra nada dele e ele entra pelo menu "…" › "RIR (opcional)", ao lado de "Carga (opcional)"; gravar muda todas as séries e limpar tira de todas; a série nova (3 para 4) clona o RIR. **Avançado:** RIR diferente entre as séries (uma com e outra sem também conta; motivo "RIR diferente por série"), RPE em qualquer série ("RPE") e observação da série ("Observação da série"; no cardio, só a observação). Cadência, isometria e alternativas seguem sem tornar avançado; carga fixa igual segue simples. **Exercício criado no Simples nasce sem RIR** (`paraOSimples`): o RIR só aparece se a pessoa o escolher. Versão anterior da D19 (RIR igual = Avançado, 02/12 de manhã) foi revista no mesmo dia; commit `564dc07f` e o seguinte (`d7ca4eed`). | pedido | Gustavo (02/12) |

## Passos
- [x] 1. Plano + índice (este arquivo) — commit `481048e6`
- [x] 2. `plano-front`: desenho dentro do editor atual (tabela SÉRIES → uma linha, selo, aviso de voltar ao simples, "Novo treino", dia vazio, 390 px) — feito pelo `plano-front` antes do código; decisões D9 a D16 acima
- [x] 3. Regra pura em `dominio/modoSimples.ts` (+ preferência `modoDoEditor`) com jest — commits `ac600c35`, `6ce934fa` (`modoSimples.test.ts`, 31 testes; `preferencias.test.ts`)
- [x] 4. Tela: segmentado, linha simples, selo "Avançado", aviso, dia vazio, herança, "Novo treino", cardio, descanso — commit `26b14791` (jest dos componentes novos)
- [x] 5. e2e: criar no simples, alternar sem perder nada, voltar ao simples com exercício avançado, importado com tipos, aluno vendo igual — commits `11dd6627`, `140d8304` (`editor-modo-simples.spec.ts`, 10 casos; `novo-treino-modo.spec.ts`)
- [x] 6. Capturas lado a lado (26 PNG em `Documents\capturas\modo-simples-01-12\`) e relatório (`RELATORIO.md` na mesma pasta) — spec `capturas-modo-simples-01-12.spec.ts`
- [x] 7. Bateria completa na árvore integrada (base `origin/main` `20fc691b`, sem rebase necessário): tsc limpo, lint 0 erros, jest 661 suítes / 17.083 testes, build, e2e 4679 passed / 789 skipped / 1 falha intermitente que passou isolada (ver relatório)
- [ ] 8. PR (só depois do #127 no main e do ok escrito do Gustavo; sem merge) — bloqueado: Gustavo vai testar localmente primeiro; nada foi enviado

## Fora do escopo
- Qualquer mudança no editor avançado além do segmentado e da quebra do descanso (perguntar antes).
- Arrastar a aba da sessão e "Mover para…" no cabeçalho (D8).
- Sincronizar a preferência entre aparelhos (pediria API/migration).
- Avisos de lesão e alergia nos editores (lote-02-12, `restricoes-do-aluno`).

## O que ficou para trás
- Decisões a confirmar com o Gustavo: D6 (nunca escolheu → editor aberto direto fica Avançado), D8 (arrastar aba / "Mover para…" não feitos), D14 (segmentado neutro), D2/D3/D5/D15/D16.
- Linha simples mostra Carga "—" (o avançado mostra "Carga de trabalho"); descanso aparece "90 s" no simples e "1 min 30 s" no avançado.
- `aparencia-e-preferencias.spec.ts` ajustado (não o app): vizinha dos avisos passou a 'layout' e a tolerância de diferença de coluna foi de 160 para 200 px, porque a nova linha "Modo do editor de treino" muda o equilíbrio das colunas.
- Preferência por pessoa **neste aparelho** (sem API): não sincroniza entre aparelhos.
- Sem e2e: modelos Dia/Receita do Planejamento; aplicar "dia pronto" / "Copiar de outro dia" de fato. Sem verificar: aparelho nativo, tema Areia, contraste do selo "Avançado" sobre `faixaForte`, possível piscada Avançado→Simples ao abrir com preferência SIMPLES enquanto as preferências carregam.
- Já existia: "Salvar como receita" cortado em 390 px no avançado (não mexido).
- Intermitente fora do escopo: `aluno-layout-historico.spec.ts:148` (1280, "fim: peso/fotos") falhou sob carga na suíte inteira e passou isolada (15 passed); `editor-mobilidade` 1920 idem numa rodada anterior.
