# Editores: nenhuma linha aberta por padrão (11/12)

Situação: Implementado, aguardando integração (sem commit) · Onde: branch `front/editores-linhas-recolhidas` (base `origin/main` 7642b3b0, sem commit) · Atualizado: 11/12/2026

## Objetivo
Pedido do Gustavo (11/12/2026, fim da tarde): ao abrir um editor (treino, dieta e mobilidade, do aluno e modelos do
Planejamento), **nada vem expandido**. Hoje a "Série 1" do primeiro exercício (e o primeiro alimento da refeição) já abria
em edição. Agora:
- ao abrir a tela, trocar de sessão/dia, trocar de exercício/refeição/seção na lista e trocar pelo seletor
  Treino/Dieta/Mobilidade, todas as linhas (séries e blocos de cardio, alimentos, itens de mobilidade) começam recolhidas;
- continua havendo um exercício/refeição/seção **selecionado** (o editor mostra um), sem nenhuma linha dele aberta;
- só abrem sozinhas: o item recém-criado ("Nova série", "+ Novo bloco de cardio", "Item manual", alimento escolhido na
  busca, "Novo item"), em edição e com o foco no 1º campo; e a linha da pendência clicada, com o foco no campo;
- nada é lembrado entre aberturas da tela;
- a "Configuração do plano" continua recolhida (é da outra frente, não desta).

## Decisões
| # | Decisão | Valor | Quem decidiu |
| --- | --- | --- | --- |
| D1 | Onde se decidia a linha aberta | `EditorSeries` e `EditorDoCardio` tratavam o uid nulo como "o primeiro grupo/bloco"; `AlimentosDaOpcao` nascia com o 1º alimento. Mudou na origem: nulo = todas recolhidas (o uid desconhecido de uma mudança segue indo ao vizinho). A mobilidade já nascia recolhida. | Pedido (11/12) |
| D2 | Trocar de exercício/sessão no treino | `EditorDeTreino` esquece as séries abertas (`fecharSeries`) ao escolher outro exercício, ao tocar outro cartão (390) e ao trocar de sessão; o "ir à pendência" abre a série depois de escolher (mesmo lote). | Executor, pelo pedido |
| D3 | Trocar de seção na mobilidade | Escolher outra seção no índice fecha o item aberto (antes voltar à seção reabria). | Executor, pelo pedido |
| D4 | Validação da dieta | "Validar" (e trocar de refeição com erros) **não** abre mais o alimento com problema sozinho; só o clique na pendência ("N problemas · ir ao primeiro") abre o dele (sinal `{uids, vez}` do `EditorDeDieta` até `AlimentosDaOpcao`), e escolher outra refeição o esquece. A aba da opção com erro continua indo sozinha à opção (é a seleção, não uma linha). | Executor, pelo pedido ("só a pendência clicada") |
| D5 | Foco | Web: `ui/focarCampoDaLinhaAberta` foca o campo da região da linha aberta (o marcado com erro na pendência, senão o 1º campo de texto ou escolha). Série nova, bloco de cardio novo, alimento novo e o da pendência da dieta; a pendência da mobilidade foca o campo que falta (Nome, Prescrição ou Vídeo). Treino: o foco da pendência já existia (`ContadoresDoTreino`). Nativo: shortcut, só abre. | Executor |
| D6 | Lembrança | Nenhum estado de linha aberta ia ao aparelho (conferido: `useSecoesAbertas` e os editores não gravam). Nada a remover. Os painéis recolhíveis lembrados (lista, resumo) não são linhas e ficam como estão. | Conferido |
| D7 | Regra pura em `dominio/` | Não criada: a mudança é "nulo = recolhido" (tirar um padrão), sem regra nova que justifique módulo; coberta pelos jest dos componentes e pelo e2e. | Executor |
| D9 | Coluna do inspetor do treino | Com as séries recolhidas o exercício ficou mais baixo que a lista (o teste-guarda sem faixa vazia acusou 76 a 425 px nas 5 resoluções, em Plano · Treino e nos modelos de semana e de dia). A coluna do `InspetorDoExercicio` estica até a base da linha e o `CartaoExercicio` ganha `preencher` (cresce), o mesmo da refeição na dieta (01/12). Quando o exercício já é mais alto, nada muda. O inspetor com grupo ou vazio segue como era. | Executor, para cumprir o guarda |
| D8 | Exercício novo | O exercício novo fica escolhido (como antes) com as séries recolhidas; "item recém-criado" é a série/alimento/item que a pessoa cria. | Executor |

## Passos
- [x] 1. Origem da linha aberta: `EditorSeries`, `EditorDoCardio`, `AlimentosDaOpcao` (nulo = recolhido) — sem commit
- [x] 2. Trocas de seleção recolhem: `EditorDeTreino` (exercício/sessão), `SecoesDeMobilidade` (seção), dieta (pendência esquecida ao trocar de refeição) — sem commit
- [x] 3. Foco do item novo e da pendência (`ui/focarCampoDaLinhaAberta`, `SecoesDeMobilidade`) — sem commit
- [x] 4. Jest ajustados (abrem a linha antes do que conferiam): `AlimentosDaOpcao`, `CartaoRefeicao`, `EditorSeries.abas`, `EditorSeries.previa` — 69/69 verdes
- [x] 5. E2E novo `app/e2e/editores-linhas-recolhidas.spec.ts` (6 editores, 1280 e 390)
- [x] 6. Specs existentes que esperavam a primeira linha aberta passam a abri-la antes (mesma conferência); teste-guarda sem-faixa-vazia das rotas dos editores nas 5 resoluções

## Evidência
- Jest: `npx jest AlimentosDaOpcao CartaoRefeicao ItemDeMobilidade SecoesDeMobilidade src/treinador/treino/EditorSeries` → 8 suítes, 83 testes verdes.
- `npx tsc --noEmit` e `npx eslint` dos 32 arquivos .ts/.tsx tocados: verdes. O tsc pegou um estado usado antes da declaração em `SecoesDeMobilidade` (o "ir à primeira pendência" da mobilidade quebraria): corrigido e coberto no e2e novo.
- E2E novo `editores-linhas-recolhidas.spec.ts` (porta 8681, `expo export --clear`): 15/15. A 1ª rodada achou a pendência da dieta sem foco (a refeição que monta pelo clique é medida depois e troca a linha empilhada pela tabela) → o foco espera a medida.
- Jest `CartaoExercicio.test` 17/17; `tsc` e `eslint` verdes depois do D9.
- Teste-guarda sem-faixa-vazia (rotas dos editores do aluno e dos modelos, 1280/1366/1920/2560/3440): antes do D9, 45/60 (as 15 do treino vermelhas); depois, 59/60 + o que faltou (Plano · Dieta 1920, a tela não abriu a tempo com a máquina carregada) verde ao repetir.
- Specs afetados (os 58 arquivos dos editores, ~850 casos, `--workers=2`): falharam só os que esperavam a 1ª linha aberta, ajustados para abrir a linha antes. Na montagem final (com D9) rodaram de novo o spec novo (15/15), os de geometria do treino e os que só tinham rodado na montagem antiga: 208 passados e 1 timeout de `page.goto`, verde ao repetir (126 pulados são `capturas-*`, que só rodam com `CAPTURAS_PASTA`). Não foram repetidos com D9 os que passaram na montagem intermediária (já com as correções da dieta e da mobilidade): editor-inspetor-sobras, editor-mobilidade, editor-modo-simples, editor-serie-aberta, editor-series, editor-treino-barras, grupos-e-cardio, importar-treino, metodologia, placas, previa-da-serie, serie-que-some, series-metodologia, usar-receita-folha, ver-como-aluno e os de dieta. O D9 só muda a altura do inspetor quando ele é mais baixo que a lista. Falhas de carga da máquina (timeout de `newPage`, `ERR_ABORTED`, elemento que não fica "estável") passaram ao repetir.
- Tela conferida: Plano · Treino em 1280 e 1920 (exercício escolhido, séries recolhidas), pendência da dieta (alimento aberto) e a captura da falha em 1280 antes do D9.

## Fora do escopo
- "Configuração do plano" recolhida, moldura comum, seletor e cache (outras frentes). Risco de integração: se o cache da
  Frente 2 mantiver a tela montada ao trocar pelo seletor, o estado de linha aberta sobrevive à troca; o e2e desta frente
  não cobre o seletor (precisa da pasta e da Frente 2).

## O que ficou para trás
- —
