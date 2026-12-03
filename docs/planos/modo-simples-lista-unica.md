# Modo Simples como lista única (sem painel do exercício)

Situação: **Implementado e commitado localmente (03/12/2026), sem push; aguarda o teste do Gustavo** (ok escrito dado em 03/12; commits `e2367ac4`, `ef28d841`, `5bcad607`) · Onde: branch `modo-simples-do-editor` (continuação de `modo-simples-do-editor.md`; sem push, sem PR novo, sem OTA, sem APK) · Atualizado: 03/12/2026

Origem: mensagem do Gustavo de 03/12 ("o Simples ficou diferente do desenho"): hoje o Simples mantém a estrutura do Avançado (lista à esquerda, exercício aberto à direita) e só troca a tabela de séries por uma linha. Quer o Simples como **lista única**, com Séries, Repetições e Descanso na própria linha. O **Avançado não muda em nada**. A referência é a tela "2 · Editor no modo simples" (o print não chegou ao Claude: o plano segue o texto do pedido; conferir o desenho antes do ok).

## 0. Como é hoje (base do plano)
- `EditorDeTreino.tsx` monta, por sessão, `ComColunas` → `ListaArrastavel`: com duas colunas (`duas`), `ListaDeExercicios` (esquerda, `ItemDaListaDeExercicios`) + `InspetorDoExercicio` (o exercício escolhido) + `ResumoDaSessao` fixo a partir de 1600 px (`tres`); com uma coluna, `CartaoExercicio` empilhado (aberto só o escolhido) e as abas `EscolhaDoExercicio` a partir de 3 exercícios.
- O Simples só entra dentro do `CartaoExercicio` (`simples` → `SimplesLinhaDeSeries` no lugar do `EditorSeries`) e no selo "Avançado" do item da lista. O resto (faixa "Nome de exibição e instruções", "Alternativas de troca", inspetor, seleção) é o do Avançado.
- Regra pura em `dominio/modoSimples.ts` (`linhaSimples`, `aplicarLinhaSimples`, `motivosAvancados`, `herdarDoDeCima`, `paraOSimples`): **não muda de forma**, só ganha os padrões do item 3.
- Exercício em grupo (superset…) já conta como avançado (`motivosAvancados` inclui `grupoUid`).

## 1. Layout do Simples
| # | O que | Como |
| --- | --- | --- |
| 1.1 | Linha única por exercício, sem coluna da esquerda nem painel | Nova peça `LinhaDoExercicioSimples` (em `treinador/treino/`): alça + número, nome, embaixo "grupo muscular · equipamento" e a observação (se houver), campos **Séries**, **Repetições**, **Descanso** (os controles do `SimplesLinhaDeSeries`, extraídos para `CamposDaLinhaSimples` com rótulo dentro, digitando ou escolhendo da lista), Carga e RIR em texto só quando preenchidos (como já é, com o ⓘ do RIR), "…". |
| 1.2 | Cardio | Mesma linha, selo "Cardio", só **Duração**. Cardio avançado (distância, ritmo, zona, intervalado) cai no 1.3. |
| 1.3 | Exercício avançado | Mesma linha, selo "Avançado", resumo das séries (`descreverSeries`/`resumoDaLista`, já usados) e "Editar no Avançado" no lugar dos campos (a ação `editarNoAvancado` já existe). |
| 1.4 | Menu "…" | Observação para o aluno · Nome de exibição e vídeo · Alternativas de troca · Trocar exercício · Carga (opcional) · RIR (opcional) · Mover (cima, baixo, outra sessão) · Excluir. O menu é a `FolhaDeAcoes` (já existe, usada em `CartaoPlanos`). "Nome de exibição e instruções" e "Alternativas de troca" **deixam de ser faixas** no Simples (só existem no menu). |
| 1.5 | Fim da lista | O bloco `AdicionarProximoExercicio` (busca, "Adicionar exercício", "Adicionar cardio", "Modelos prontos"), sem "Criar grupo". |
| 1.6 | Larguras | `duas`/`tres` deixam de escolher cartão × inspetor no Simples: a lista usa a largura; a partir de 1600 px o `ResumoDaSessao` fica à direita (mesma coluna fixa do Avançado, `FixoAbaixoDaBarra`); abaixo disso, a faixa compacta de hoje. Em 390 px a linha empilha: nome em cima, campos embaixo (grade de 2, como hoje). Sem as abas `EscolhaDoExercicio` no Simples. |

## 2. O que sai do Simples (só da visão; o conteúdo do treino não muda)
- Colunas "Tipo" e "Carga" da linha de séries: a carga continua aparecendo em texto quando preenchida (vem do menu "Carga (opcional)").
- Seletor de Metodologia da "Configuração do plano": `ConfiguracaoDoTreino` ganha a prop `simples`; ficam Objetivo e Orientações gerais, e o cartão **sempre abre recolhido** (hoje abre aberto se o plano não tem sessão ou título; no Simples só abre sozinho com erro dentro, pelo "Ir à pendência").
- "Criar grupo": `aoCriarGrupo` não é passado no Simples.
- "Séries por tipo": o `ResumoDaSessao` ganha `semTipos` no Simples e mostra só as séries por grupo muscular (totais e pontos para revisar ficam).

## 3. Exercício novo não nasce com erro
Regra pura, em `herdarDoDeCima` (e testes em `modoSimples.test.ts`), só para o que nasce no Simples:
- Com exercício simples de força acima (e o novo é de força): herda séries, repetições e descanso, como já faz.
- Primeiro da sessão, ou o de cima é avançado ou cardio, e o novo é de força: **3 séries, 10 a 12 repetições, 60 s** (séries de trabalho normais; sem RIR, como a regra D19).
- Cardio novo: a regra do pedido não diz. **Proposta: 1 bloco contínuo de 20 min, editável**, para o cardio também não nascer em vermelho. Preciso do seu ok neste número (pergunta 1).
- A pendência "Sem séries"/"Sem prescrição" só aparece se o treinador apagar o campo (o validador e o `estadoDoExercicio` não mudam). No Avançado o exercício novo continua nascendo sem séries, como hoje.
- Troca de exercício (não é criar) e "Usar receita"/colar treino não mudam.

## 4. Respostas pedidas
**4.1 Reaproveitado × novo**
- Reaproveita sem mudar: `ListaArrastavel`, `ItemArrastavel`, `AlcaDeArraste`; `CartaoSessao` (cabeçalho da sessão, totais, faixa compacta); `ResumoDaSessao` e `FixoAbaixoDaBarra`; `AdicionarProximoExercicio`; `SimplesSessaoVazia`; `SegmentoDoModo` e o aviso de voltar ao Simples; `FolhaBiblioteca`, `FolhasDoTreino` (receita, modelos, trocar em todas); `FolhaDeAcoes`; `SimplesCargaOpcional` e `SimplesRirOpcional`; `AlternativasDoExercicio` e os campos de nome/vídeo/observação (movidos para folhas); a regra de `dominio/modoSimples.ts`, `estadoDoExercicio` e `problemasDoExercicio`.
- Novo: `LinhaDoExercicioSimples`, `CamposDaLinhaSimples` (extraído do `SimplesLinhaDeSeries`, que deixa de existir como componente de cartão), `ListaSimples` (um `View` com a lista e o fim da lista), as folhas do menu (`FolhaObservacaoDoExercicio`, `FolhaNomeEVideo`, `FolhaAlternativas`, que reaproveitam os campos de hoje), `semTipos`/`simples` nas props de `ResumoDaSessao` e `ConfiguracaoDoTreino`.
- Sai do caminho do Simples e **do código** depois da troca: as props `simples`/`aoMudarParaAvancado` do `CartaoExercicio` e o selo "Avançado" do `ItemDaListaDeExercicios`. Isso devolve `CartaoExercicio`, `ListaDeExercicios` e `InspetorDoExercicio` ao desenho só do Avançado e é a melhor prova de que o Avançado não mudou (diff do Avançado = só remoções do Simples).

**4.2 Arrastar, Desfazer, "Ir à pendência"**
- Arrastar: a mesma `ListaArrastavel`; a alça fica no começo da linha e a lista é uma coluna só (arraste vertical, mais simples que hoje). "Mover para cima/baixo" e "Mover para outra sessão" ficam no "…" como acessibilidade do arraste.
- Desfazer: nada muda. Todo campo da linha sai por `aoMudar` → `editor.alterarConteudo` (o mesmo histórico, "Desfazer: <rótulo>" e "Alterações não salvas"); excluir, mover de sessão e trocar em todas continuam com o `comDesfazer`/`comDesfazerNoAviso` de hoje.
- "Ir à pendência" (`irAoPrimeiro`, `irAoPonto`): sem painel, escolher o exercício vira **rolar até a linha** (já existem `idDoExercicio` e `mostrarAbaixoDaBarra`) e focar o primeiro campo inválido dela (`aria-invalid`) ou, para "série sem descanso", o campo Descanso (o seletor `[aria-label^="Descanso:"]` do `irAoPonto` serve se a linha mantiver esse nome). Pendência de nome vazio, vídeo, observação ou alternativa (que agora moram em folhas): a folha correspondente abre sozinha com o campo em erro; a linha ganha a borda vermelha de sempre. `abrirGrupo` (abas de série) não se aplica ao Simples.

**4.3 Exercício selecionado ao trocar o modo**
- O estado de seleção (`exercicioSelecionadoUid`) é do editor, não do modo: nada se perde. No Simples ele não pinta painel; passa a ser "o último exercício tocado" (foco/menu/"Editar no Avançado") e dá só um realce leve na linha. Simples → Avançado: o Avançado abre com esse exercício escolhido no painel e rola até ele (hoje, sem seleção, abre sem nenhum). Avançado → Simples: a lista rola até a linha do exercício que estava aberto e a realça. "Editar no Avançado" continua levando direto ao exercício daquela linha. O aviso de voltar ao Simples (exercícios avançados) segue como está.

**4.4 "…" abre folha ou edita embaixo da linha?**
- **Recomendo folha** (a `Folha` do projeto; no PC lateral/centro, no celular de baixo) para Observação, Nome de exibição e vídeo, Alternativas de troca e Trocar exercício (este já é folha). Motivo: são 1 a 3 campos longos ou listas; editar embaixo da linha empurra a lista (altura variável, pior em 390 px), recria as "faixas" que o pedido quer fora, e perde a lista inteira de vista. A folha também resolve o "Ir à pendência" (abre sozinha no campo).
- **Carga e RIR (opcional)**: manter o editor curto que já existe (`SimplesCargaOpcional`/`SimplesRirOpcional`), que é um campo só: abre embaixo da linha e fecha ao concluir. É a única edição inline do menu. Se preferir tudo em folha, é troca de uma linha (pergunta 2).

**4.5 Testes existentes do modo simples**
- Reescrever: `e2e/editor-modo-simples.spec.ts` (sem clicar no exercício para abrir, sem inspetor; campos na linha; menu; pendência) e `SimplesLinhaDeSeries.test.tsx` (vira `LinhaDoExercicioSimples.test.tsx` + `CamposDaLinhaSimples.test.tsx`; saem os casos de Tipo/Carga em coluna).
- Mover: os casos `simples` de `CartaoExercicio.test.tsx` e `ListaDeExercicios.test.tsx` vão para o teste da linha nova; o `CartaoExercicio` e a lista voltam a ter só os casos do Avançado.
- Ajustar: `ConfiguracaoDoTreino` (sem metodologia, recolhido), `ResumoDaSessao` (`semTipos`), `modoSimples.test.ts` (padrões do item 3, cardio, vindo de avançado), as specs de captura (`capturas-modo-simples-01-12`, `capturas-editor-02-12`, `capturas-rir-02-12`, `capturas-ajustes-02-12`) e `modo-do-editor-na-conta` (só o que olha o editor).
- Sem mudança: `ModoDoEditor.test.tsx` (segmentado e aviso), `SimplesCargaOpcional.test.tsx`, `SimplesRirOpcional.test.tsx`, toda a regra de precedência (`preferencias`, `modoDoEditorDaConta`), a API e o Avançado.

## 5. Ondas (proposta, sem arquivo compartilhado entre agentes)
1. **Onda 1 (`executor`, Sonnet):** regra pura (padrões do item 3 em `herdarDoDeCima`, helper de resumo da linha avançada) + `modoSimples.test.ts`. Dono: `dominio/modoSimples*`.
2. **Onda 2 (`executor-front`, Opus), depois da regra:** `LinhaDoExercicioSimples`, `CamposDaLinhaSimples`, `ListaSimples`, folhas do menu, `semTipos`/`simples` em `ResumoDaSessao` e `ConfiguracaoDoTreino`, e os testes jest deles. Dono: arquivos novos + os dois componentes.
3. **Integração (sessão principal):** `EditorDeTreino.tsx` (único arquivo compartilhado: ramo do Simples, `irAoPrimeiro`/`irAoPonto`, seleção), remoção do que ficou sem uso em `CartaoExercicio`/`ListaDeExercicios`, e2e do editor e capturas.
4. **Revisão:** `revisor` no diff (foco: Avançado intocado, Desfazer, pendências) antes de declarar pronto. E2e completa uma vez, na árvore final.

## 6. Entrega (o que o Gustavo pediu)
Tabela item | status; capturas do Simples em 1280, 1920, 3440×1440 e 390, escuro, claro e Areia (sessão com exercícios, sessão vazia, exercício avançado na lista, cardio, "…" aberto, lista de repetições aberta) e as mesmas telas do Avançado; `tsc`, lint, jest e as specs e2e do editor; e2e completa uma vez no fim.

## Decisões do Gustavo (03/12, ok para implementar) e o que o desenho mostrou
- Cardio novo: 1 bloco contínuo de **20 min**, editável (campo Duração). Exercício novo de força: 3 séries × 10 a 12 × 60 s.
- Exercício novo herda **só séries, repetições e descanso** (nunca carga, RIR nem observação), do exercício simples do **mesmo tipo** mais próximo acima (pula Avançado, linha de grupo e outro tipo); sem base, os valores iniciais acima.
- Exercício em grupo criado no Avançado aparece como linha "Avançado · <tipo>" com "Editar no Avançado"; linhas do mesmo grupo juntas, linha de grupo sem alça e ninguém solto no meio do grupo; nenhuma ação do Simples desmonta ou reordena um grupo (teste jest exaustivo e e2e).
- Do desenho (que é arranjo, não captura): campos com o rótulo dentro, "Adicionar próximo exercício" e "Prévia para o aluno" abaixo do Resumo da sessão (a partir de 1440 px). Onde divergiu das decisões, valeu a decisão: sessões de descanso ficam como hoje; a lista de repetições usa o rótulo do app (AMRAP).
- Carga e RIR (opcional): o valor aparece na linha; o editor abre numa **folha** pelo ⋯, não num editor curto embaixo da linha como o Gustavo respondeu. **Desvio a decidir** (item "Pendências" abaixo).

## Entrega e evidências (03/12/2026, base `53ca28c4`)
- Código: `e2367ac4` (regra pura: `dominio/modoSimples`, `dominio/listaSimples`), `ef28d841` (UI: `ListaSimples`, `LinhaDoExercicioSimples`, `CamposDaLinhaSimples`, `AdicionarProximoNoSimples`, `PreviaDoExercicioSimples`, folhas, `EditorDeTreino`; remoção do que o Simples deixou em `CartaoExercicio`/`ListaDeExercicios` e do `SimplesLinhaDeSeries`), `5bcad607` (e2e e capturas). Os cartões do modo (`beb9cd89`) e os filtros do "Escolher exercício" (`7c1ee4a8`) seguem como commits próprios.
- Verificações: `tsc` sem erro; `eslint` sem erro; jest `src/treinador/treino` + `src/dominio` 463 suítes / 6670 testes; e2e `editor-modo-simples` 21 de 21; e2e completa uma vez na árvore final (03/12, 37 min): 4777 passaram, 1005 puladas (capturas), 8 falharam: 2 de agenda/unidade de carga passaram isoladas (intermitência); 2 de `novo-treino-modo` eram do texto dos cartões do modo (`beb9cd89` pôs ponto final nos tópicos e a spec não acompanhou), corrigidas e passando (7 de 7); 4 de `tela-larga.spec.ts:663` (dieta, `Ir para 12:00 · Almoço`) **falham também no código anterior (`53ca28c4`)**, sem relação com o editor de treino: ficam em Pendências.
- Avançado intocado: 60 capturas do Avançado (5 telas × 4 larguras × 3 temas), geradas no código anterior (`53ca28c4`) e no atual, são **idênticas byte a byte**.
- Revisão independente (`revisor`): sem regressão do Avançado; achados 1.1 (pendência em outra sessão não abria a folha), 1.2 (pendências que a linha não alcançava: só do grupo, linha Avançado, carga fixa sem valor), 1.3 (exercício novo com metodologia personalizada nascia Avançado) e 1.7 (cópia inútil da lista) corrigidos, com teste.
- Capturas (fora do repositório, pasta `capturas\`, nunca em commit): `Documents\capturas\modo-simples-03-12` (156 PNGs: Simples e Avançado, 1280, 1920, 3440×1440 e 390, escuro, claro e Areia) e `modo-simples-03-12-base-avancado` (as 60 do Avançado antes da mudança, para a comparação).

## Rodadas 2 e 3 (03/12/2026, mesma base `53ca28c4`)
- Decisão do Gustavo: **Carga e RIR ficam na folha** (sem editor embutido na linha). Rodada 2: seletor de modo também no topo dos dois modos (o Avançado só ganhou o seletor, subiu ~68 px; capturas antes e depois), Resumo com `semTrabalho`, cartões de modo e avisos ajustados. Commits: `fd37e6e3`, `7faba567`, `d8aa5496`.
- 3.1: `ui/ArrasteDaLista` só trata `null` como recusado; `undefined` mantém o "Desfazer" (função pura `acaoDoSoltar`, teste novo `ArrasteDaLista.test.tsx`); a lista devolve `null` quando recusa. 3.2: carga fixa **sem valor** é motivo de Avançado ("Falta a carga"; `motivosAvancados`) e `comCargaFixa(null)` só limpa carga fixa com valor, então editar outro campo da linha não troca mais a carga em silêncio. 3.3: a folha passa a tratar texto só de espaços como vazio (`observacaoDoTexto`, limite 1000) e o "ir à pendência" abre a folha certa (`folhaDaPendencia`); coberto por e2e, porque o `EditorDeTreino` não tem jest viável. Commit `5c6e6946`.
- Rodada 3 (tela larga, a partir de 1600 px de janela, `LARGURA_FAIXA_LARGA`): lista na largura toda; ordem alça, número, nome (largura fixa com reticências e nome inteiro no `title`), Séries, Repetições, Descanso, Carga/RIR quando preenchidos, Observação como campo na própria linha (mesmo limite e regra da folha; placeholder "Observação para o aluno"; grava no mesmo campo, com teste e2e); cardio com a observação depois da Duração; linha Avançado e de grupo com resumo e "Editar no Avançado", sem campo. Abaixo de 1600 px segue a rodada 2 (observação sob o nome, abrindo a folha). Largura do nome: `min(420, lista − 556 − 200)` (`larguraDoNomeNaLinha`; 420 com a lista a partir de 1176 px; 221 a 236 px em 1600 com o menu aberto; sem espaço para 200 px de nome, a linha volta ao arranjo da rodada 2). Commit `b86e7b59` (specs de captura em `22734638`).
- Verificações finais: `tsc` e `eslint` sem erro; jest completo 684 suítes / 17315 testes; e2e do editor 46 de 46 (30 só em `editor-modo-simples.spec.ts`). Capturas fora do repositório em `Documents\capturas\`: `modo-simples-03-12-rodada2` (168), `modo-simples-03-12-antes-2-5-avancado` (60) e `modo-simples-03-12-rodada3` (54: sessão, cardio, avançado e grupo em 1280, 1600, 1920 e 3440×1440, nos três temas, mais observação longa e nome longo em 3440).
- Causa das 4 falhas de dieta (`tela-larga.spec.ts:663`): o commit `06104666` (frente `dieta-totais-por-refeicao-e-opcao-01-12`) mudou o texto do botão em `PorRefeicao.tsx:22-27` (pai `81ba506f`) e a spec, na linha 668, procura o texto antigo; é spec velha, não regressão. Ajuste sugerido para quem cuidar da dieta: `/^12:00 · Almoço, 192 kcal, 59% do dia/`. Não corrigido aqui.
- Intermitentes registradas (passam isoladas): `agenda-calendario.spec.ts:1160` ("aviso de cruzamento (1280 px) › quantidade 0 não mostra aviso") e `unidade-de-carga.spec.ts:85` ("aluno em libras: digita 100 lb…", 390 px; a linha 141 espera "45,35 kg × 8").
- E2e completa da rodada final (03/12, 42,9 min, árvore em `22734638`): 4786 passaram, 1071 puladas (capturas), 8 falharam. 4 são o `tela-larga.spec.ts:663` já explicado; as outras 4 passaram isoladas: `planejamento-paginacao.spec.ts:18` (1280 e 390 px) e `pontos-de-atencao.spec.ts:181` (passaram na reexecução, 25 de 26 no lote) e `unidade-de-carga.spec.ts:85` (falhou de novo quando rodou junto das outras, passou sozinha aqui e no código anterior `06104666`). Intermitências sob carga, a registrar com spec e linha; nenhuma toca o editor de treino. A de agenda (`agenda-calendario.spec.ts:1160`) passou desta vez.

## Rodada 4 (03/12/2026, depois do merge do #135): sem "Prévia para o aluno" na coluna direita
- Pedido do Gustavo (relatado pela sessão de coordenação): "Pode arrancar essa 'Prévia para o aluno' pq já tem o 'ver como aluno'". Volta a valer a D10 de `modo-simples-do-editor.md`: a coluna direita do Simples (a partir de 1440 px) fica só com o "Resumo da sessão", e o "Ver como o aluno" do topo é a única prévia.
- Removidos: `PreviaDoExercicioSimples.tsx` (com o texto "Descanso de X s depois da série") e o teste dele, o uso em `ListaSimples.tsx` e o mock do jest. O e2e do 1440 (`editor-modo-simples.spec.ts`) agora confere a ausência da prévia e que o botão do topo continua. O Avançado não tinha esse painel (a prévia da série dele, `previaNoEditor`, é outra coisa e não mudou).

## Pendências (origem: esta frente; próximo responsável: Gustavo, salvo indicação)
1. Ao passar do Avançado ao Simples a lista não rola até o exercício escolhido (item 4.3 do plano, só a rolagem; "fica para depois").
2. Cardio conta nas "séries" do Resumo mas não entra nas barras; decidir se entra.
3. Em 1600 px com o menu aberto, o placeholder da observação fica cortado, e Carga + RIR preenchidos reduzem o campo de observação (mínimo 200 px).
4. O limite de 1600 px é da janela, não da área de conteúdo do editor: com o menu aberto a lista pode ter menos espaço que a janela sugere (o arranjo volta ao da rodada 2 se a lista tiver menos de 956 px).
5. Texto digitado na observação da linha e ainda sem blur se perde se a linha desmontar com o foco nela (confirma ao sair do campo e com Escape descarta).
6. Sem jest do `EditorDeTreino` (a parte do editor só tem o jest da lista e o e2e); `capturas-modo-simples-01-12` e `capturas-rir-02-12` foram ajustadas à UI nova mas só rodam com `CAPTURAS_PASTA`.
7. `tela-larga.spec.ts:663` (dieta em 1920, 2560 e 3440 px, 4 casos): spec desatualizada, causa e ajuste na seção acima (frente da dieta em tela larga).
8. Merge do PR #135 (autorizado pelo Gustavo em 03/12 depois do teste no 8089): rebase na `main`, migration renumerada para V137 e descrição do PR corrigida, CI verde, deploy e OTA de produção; ver o estado no `modo-simples-do-editor.md`. A web do 8089 foi reconstruída com o código desta frente (a API do 8089 segue pré-rebase). Worktree auxiliar `Documents\consultoria-app-bisect` (detached em `06104666`, `node_modules` próprio) pode ser removida.
