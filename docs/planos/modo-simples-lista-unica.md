# Modo Simples como lista única (sem painel do exercício)

Situação: **Plano, aguardando o ok escrito do Gustavo** (nenhum código escrito) · Onde: branch `modo-simples-do-editor` (continuação de `modo-simples-do-editor.md`; sem push, sem PR novo, sem OTA, sem APK) · Atualizado: 03/12/2026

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

## Perguntas em aberto (preciso do seu ok)
1. Cardio novo: 1 bloco contínuo de **20 min**? (o pedido só fixa 3 × 10 a 12 × 60 s para força).
2. Carga e RIR (opcional): editor curto embaixo da linha (recomendado) ou folha como os outros itens do "…"?
3. Exercício em grupo (superset…) criado no Avançado aparece no Simples como linha "Avançado" com "Editar no Avançado" (como hoje, sem arrastar o grupo inteiro). Confirma?
