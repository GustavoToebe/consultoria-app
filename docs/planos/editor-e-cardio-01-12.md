# Editor e cardio (F4, onda 1 de 01/12)

Situação: Em andamento (onda 1 entregue sem commit; onda 2 depois da F3 e da F1) · Onde: branch `editor-e-cardio-01-12` (saiu de `editores-planejamento-01-12`, base `59d50786`) · Atualizado: 01/12/2026

## Objetivo
Cumprir três pedidos da reunião de 28/11 (repetidos em 30/11) no editor de treino: o cardio sem os campos da musculação
(R1128-C13), os cards de cardio que faltavam, bike, caminhada e corrida (R1128-C12), e o fim da seta que parecia "voltar"
(R1128-C11), com um jeito claro de levar o exercício para outro dia.

## Decisões
| # | Decisão | Valor | Quem decidiu |
| --- | --- | --- | --- |
| D1 | A "seta" do C11 | É a ← → do cabeçalho da sessão ("Mover sessão para antes/depois"): no print R1128-C11 o cursor está na →, e não havia controle de mover exercício entre sessões (verificação V1 de 28/11). As setas saíram; mover a sessão foi para o ⋯ dela, com nome. | executor (evidência: print e V1) |
| D2 | Mover exercício de dia | "Mover para outra sessão…" no ⋯ do exercício: lista as sessões com o rótulo das abas ("Qua · Peito"), a atual desabilitada; o exercício vai para o fim do destino, solto do grupo (o grupo de origem que cai abaixo do mínimo se desfaz, a regra da lixeira), mesmo uid; aviso com Desfazer. Sem arrastar entre sessões. | coordenador (pedido) |
| D3 | Campos do cardio | Fica: nome de exibição (obrigatório), vídeo e observação. Sai: cadência, isometria, o ⓘ e "Alternativas de troca". Cadência/isometria já gravadas não são apagadas: o cardio não as mostra no editor, no resumo, no PDF nem ao aluno (`temCadenciaEIsometria`). A API continua aceitando o formato. | Gustavo (28/11 e 30/11: "Vou arrumar"); nome e observação ficam por B2-23 |
| D4 | O que são os "cards de cardio" | Os exercícios de cardio da biblioteca da consultoria, que aparecem na folha "Escolher cardio" do "Adicionar cardio" (print R1128-C12: só "Bike", sem tipo). | executor (evidência: print C12 e B2-23 "se você clicar em bike, ele vai adicionar o card normal") |
| D5 | Cards padrão | Bike (BIKE), Caminhada (OUTRO: não há tipo Caminhada e `api/tipos.ts` é de outro dono) e Corrida (CORRIDA_AO_AR_LIVRE), modalidade CARDIO, origem MANUAL (como os suplementos padrão; `exercicio.origem` não tem PADRAO), medidas no padrão. Só nome e tipo, nada de valor de saúde. Lista única `biblioteca/CardiosPadrao`. | executor |
| D6 | Quem recebe | As consultorias existentes pela V128 (Java, `consultoria_id` explícito) e as novas pelo `ReceitaService.garantirPadrao` (`BibliotecaService.garantirCardiosPadrao`). Nome que a consultoria já tem, ativo ou excluído, sem caixa, fica de fora: não duplica o "Bike" do Saraiva nem volta o que o treinador excluiu. | coordenador (pedido) + executor (regra do nome) |
| D7 | Tiros e Hyrox (30/11) | Não entram: são protocolos dentro do bloco (o intervalado já cobre "5 tiros de 1 min / 30 s") e "cards individuais" ficaram para "as próximas semanas", sem desenho. | executor (fala do Gustavo em 30/11) |

## Passos
- [x] 1. Regra pura do cardio sem cadência e isometria (`dominio/execucaoDoExercicio.temCadenciaEIsometria`, `textoExecucao`, `textosDeExecucao`; `dominio/camposDaSerie.resumoDosExtras`) com jest — commit/run: —
- [x] 2. `CartaoExercicio`: cardio sem cadência, isometria, ⓘ e alternativas; erro herdado de cadência não abre a seção; jest — commit/run: —
- [x] 3. Regra pura `dominio/moverParaOutraSessao` (mover e destinos) com jest; "Mover para outra sessão…" no ⋯ do `CartaoExercicio`; ligado no `EditorDeTreino` (só no `propsDoExercicio`) — commit/run: —
- [x] 4. `CartaoSessao` sem as setas ← →; "Mover sessão para antes/depois" no ⋯ da sessão; jest — commit/run: —
- [x] 5. API: `CardiosPadrao`, `BibliotecaService.garantirCardiosPadrao`, `ExercicioRepository.todosOsNomes`, chamada no `garantirPadrao`; V128 (Java) com `CardiosPadraoMigrationTest`; totais 123 → 124 em `FlywayMigrationIntegrationTest` e `PapeisBancoIntegrationTest` (na integração, com V125 a V127, o total passa a refletir as quatro); `BibliotecaIntegrationTest` e `ImportacaoIntegrationTest` contam a partir dos cardios padrão — commit/run: —
- [ ] 6. Ajuda (`ajuda/conteudo.ts`, fora da lista desta frente; mudar o texto obriga a regerar os PDFs dos guias): ficou para a integração aplicar uma vez e rodar `node scripts/guias/gerar.mjs`. Texto proposto: (a) no item "Lista de exercícios e inspetor", o ⋯ do exercício passa a citar **Mover para outra sessão…** ("lista os dias do plano e leva o exercício para o fim do escolhido, com Desfazer no aviso") e a ordem das sessões fica no ⋯ da sessão (**Mover sessão para antes/depois**); (b) em "Cardio e HIIT", item novo "O cardio no editor": "O exercício de cardio tem nome de exibição, vídeo e observação para o aluno; cadência, isometria e alternativas de troca são da musculação e não aparecem no cardio. Toda consultoria já começa com Bike, Caminhada e Corrida na Biblioteca, que aparecem em "Adicionar cardio"; outros você cadastra na Biblioteca, com o tipo de cardio." — commit/run: —
- [x] 7. E2e `e2e/editor-cardio-e-mover-01-12.spec.ts` (1366 e 390) e capturas `e2e/capturas-cardio-01-12.spec.ts` (1920 e 390, claro e escuro, só com `CAPTURAS_PASTA`), dados em `e2e/editor-cardio-e-mover.dados.ts` — commit/run: —
- [ ] 8. Onda 2: C01 (aquecimento) e C16 (erro no campo), depois da F3 e da F1 (mapa abaixo).

## Evidências (01/12, estado local sem commit sobre `59d50786`)
- App: `npx tsc --noEmit` ✅; `npx eslint` dos arquivos tocados ✅; jest `moverParaOutraSessao`, `execucaoDoExercicio`, `camposDaSerie`, `CartaoExercicio`, `CartaoSessao` ✅.
- E2e (uma rodada pela fila, `CI=1`, porta 8318, TEMP próprio): `editor-cardio-e-mover-01-12.spec.ts` (4) e `capturas-cardio-01-12.spec.ts` (4, com `CAPTURAS_PASTA`) ✅ 8 passed.
- API (`mvn -q -Dtest=...`): `CardiosPadraoMigrationTest` 2, `BibliotecaIntegrationTest` 11, `ImportacaoIntegrationTest` 44, `PapeisBancoIntegrationTest` 6, `CardioIntegrationTest` 5, `ReceitasPadraoGarantidasIntegrationTest` 3 ✅; `FlywayMigrationIntegrationTest` falhou na primeira rodada só na lista de descrições (faltava "cardios padrao na biblioteca"); corrigida, rodada de novo: 4 ✅.
- Invalida: outra frente mexer em `CartaoExercicio`, `CartaoSessao`, `EditorDeTreino` (`propsDoExercicio`) ou na lista de migrations.

## Mapa da onda 2 (base `59d50786`)
- **C01, aquecimento sem carga, RIR, descanso e técnica** (pedido do cliente; falta o "faço" do Gustavo e se "% da WS ou carga fixa" é um campo ou dois):
  - linhas da série aberta: `treinador/treino/LinhasDaSerie.tsx:66` (`LinhaDoTipoETecnica`, técnica em `:100`), `:112` (`LinhaDoVolume`, descanso em `:127`), `:198` (`LinhasDaSerie`) — **F3/F1**;
  - carga e RIR por série: `treinador/treino/CargaERirDaSerie.tsx:80` (RIR), `:93` e `:238` (dica do aquecimento); `treinador/treino/cargaDaSerie.ts:37`, `:44`, `:56` (NENHUMA ↔ % no aquecimento); formas de carga do papel `dominio/editorTreino.ts:74` (`AQUECIMENTO: ['PERCENTUAL_WS', 'CARGA_FIXA']`) — `editorTreino.ts` é tocado pela F3 (descanso);
  - grupo e tabela: `treinador/treino/EditorDoGrupoDeSeries.tsx` (`EditorGrupo`), `treinador/treino/TabelaDeBlocos.tsx` (colunas Carga/Descanso) — **F1/F3**;
  - validação e pontos: `dominio/validacaoDeSerie.ts`, `dominio/validacaoDoTreino.ts`, `dominio/pontosParaRevisar.ts` — **F3**; espelho no servidor `ValidadorTreino` e metodologia padrão (`dominio/metodologiaPadrao.ts`, `Metodologia`), se o aquecimento deixar de aceitar RIR/técnica.
- **C16, erro genérico → campo em vermelho** (os dois concordaram; sem "faço"):
  - selo genérico "N problemas a corrigir": `treinador/treino/estadoDoExercicio.ts:21`;
  - abrir a seção com o erro no campo: `treinador/treino/CartaoExercicio.tsx` (`extrasComErro`/`extrasAbertos`, nome de exibição obrigatório);
  - erro do bloco de cardio no campo: `treinador/treino/EditorDoCardio.tsx:140` (`erroDoBloco`) e `BlocoDeCardio.tsx:53` (meus);
  - `Faixa`, `ParaOAluno` e `Nivel` vêm de `EditorDoGrupoDeSeries.tsx` (importados por `BlocoDeCardio.tsx:28` e `EditorDoCardio.tsx:22`) — **F1**;
  - lista de problemas e "ir ao primeiro": `dominio/validacaoDoTreino.ts` (`problemasDaSerieDeCardio` via `validacaoDeSerie`), `ContadoresDoTreino.tsx`, `pontosParaRevisar.ts` — **F3**.

## Fora do escopo
- Tipo de cardio "Caminhada" (pede CHECK novo, enum no servidor e `api/tipos.ts`, que é de outro dono): anotado em D5.
- Cards próprios por tipo (tiros, Hyrox, crossfit): D7.
- Arrastar exercício entre sessões.
- Limpar cadência/isometria ao trocar um exercício para cardio (`comModalidade` em `dominio/editorTreino.ts`, tocado pela F3): o dado fica oculto (D3).

## O que ficou para trás
- Texto da ajuda e PDFs dos guias (passo 6), na integração.
- Caminhada aparece como "Cardio · Outro" na folha (não há tipo Caminhada): o Gustavo pode querer o tipo novo.
- Não rodados: `ArquiteturaTest` (a V128 importa `biblioteca.CardiosPadrao`, como a V028 importa `SuplementosPadrao`) e `SeedHistoricoDemoIntegrationTest` (o seed agora cria 3 cardios a mais).
- Cadência ou isometria inválida gravada num exercício que virou cardio continua sendo erro da validação local (`validacaoDoTreino.ts`, F3) e do `ValidadorTreino`, num campo que o cardio não mostra. Raro (só exercício trocado para cardio com valor inválido).
