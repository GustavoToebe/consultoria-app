# Treinos concluídos: selos em cor e registro em modal

Situação: Em andamento (código pronto, sem commit) · Onde: branch `front/treinos-concluidos-modal` (base `origin/main` 841cd0de) · Atualizado: 11/12/2026

## Objetivo
A lista "Treinos concluídos" do Início e o registro do treino ficam mais legíveis: selos em chip colorido, séries verdes ou
âmbar, e o registro sai do painel lateral para um modal grande, organizado em blocos, que passa pelos treinos da lista sem
fechar. Nenhum dado, contagem, regra, API ou permissão muda.

## Pedido (Gustavo, 11/12, noite; resumo)
1. Lista: selo "N recordes" na cor de Recordes (negrito), "Observação" em âmbar com balão, sem selo a célula vazia (sem "—");
   "Séries" verde com ✓ quando completas e âmbar quando não (mesmo texto); números em algarismos tabulares sem mono; linha com
   recorde com barra fina à esquerda.
2. Registro em modal de ~900 px (até 90% da altura, corpo rolando): cabeçalho (iniciais, aluno, sessão e data, "Abrir ficha
   do aluno" e ✕); quadros Início · Duração · Séries · Resultado · Esforço (barra de 10 segmentos); "Recordes" (só se houver);
   "Observação do aluno" (só se houver); "Exercícios" com 🏆 no que teve recorde e as séries nos selos da "Prescrição no
   envio"; rodapé "‹ Anterior", "Próximo ›" e "Fechar"; ← → e Esc; tela cheia no celular, quadros em 2 colunas.
3. Complemento: nota do aluno por exercício em bloco âmbar destacado, chip "Nota" no nome, chip "N notas do aluno" no topo que
   rola até a primeira; mesmo estilo da "Observação do aluno". Conferir (sem mudar) se o selo "Observação" conta as notas.

## Decisões
| # | Decisão | Valor | Quem decidiu |
| --- | --- | --- | --- |
| D1 | Cor de Recordes | `cores.conquista` (a do quadro "Recordes" do Início, `CartaoMini` com `enfase: 'violeta'`) e `conquistaSuave` no chip | executor-front, pelo pedido |
| D2 | Modal só para a lista | O registro da ficha e do "Notas no treino" continua na `FolhaTreinoConcluido`; os dados e o comportamento passaram para `useRegistroDoTreino`, usado pelas duas | executor-front |
| D3 | Cabeçalho | `Folha` ganhou `subtitulo` e `iconeDoTitulo` (opcionais, aditivos): título = aluno, subtítulo = "Dia · Sessão · dd/mm/aaaa"; o nome do diálogo é "aluno, subtítulo" | executor-front |
| D4 | Selo das séries | O mesmo `SeloDaSerieNaTela` da Prescrição no envio (exportado); texto do registro (`textoDaSerieFeita`, rest-pause "7+4 = 11") e cor pelo **papel** (a API manda o nome do tipo, não o código): Top set sai índigo (papel de trabalho) e série sem papel sai neutra | executor-front |
| D5 | Anterior/Próximo (desvio do pedido) | Só na página aberta da lista (20 por página), com os filtros dela; na ponta, o botão fica desabilitado com o motivo. Trocar de página muda o endereço, que briga com o passo da folha no histórico (`shortcut:` no código) | executor-front |
| D6 | Quadros | Desenho do `CartaoDeIndicador` (`aparenciaDoIndicador`): pintados só com situação (Séries, Resultado); Esforço neutro com a barra colorida | executor-front |
| D7 | Notas e observação | Bloco `atencaoSuave` com borda esquerda `atencao`, balão e rótulo em `atencao`, texto em `texto` (4,5:1 medido nas 9 paletas × contraste alto × bordas reforçadas) | executor-front, pelo pedido |
| D8 | `Selo forte` | Prop aditiva no `ui/Selo` (semi-negrito) para o selo de recordes | executor-front |

## Conferência pedida (não mudou nada)
O selo "Observação" da lista (`comObservacao`, e o filtro "Só com observação") hoje conta **só** as notas por exercício com
texto (`TreinosConcluidosService` → `NotaDeExercicioRepository.sessoesComNotaDosAlunos`, `texto is not null`). O comentário
geral do treino ("Como foi o seu treino?", mostrado no modal como "Observação do aluno") **não** conta: um treino só com o
comentário fica sem o selo e fora do filtro, mas mostra o bloco no modal. Mudar a regra fica para depois do ok do Gustavo.

## Passos
- [x] 1. Regras puras com teste: `situacaoDasSeries`, `tomDoResultado`, `segmentosDoEsforco`, `textoDasNotasDoAluno`, `seriesDoQuadro`, `chaveDaLinha` (`dominio/treinosConcluidos`); `selosDasSeriesFeitas`, `comRecorde` (`dominio/treinoConcluidoNaFicha`) — commit: —
- [x] 2. Lista com selos em chip, séries na cor, números tabulares e barra do recorde — commit: —
- [x] 3. `ModalDoTreinoConcluido` + `useRegistroDoTreino` (a folha da ficha usa o mesmo) — commit: —
- [x] 4. Contraste do bloco da nota, do selo de recordes e das séries (`ui/contrasteDasPecas.test.ts`) — commit: —
- [x] 5. e2e novo `e2e/treinos-concluidos-modal.spec.ts` e entrada "Registro aberto" no guarda sem faixa vazia — commit: —

## Evidência (11/12/2026, worktree sem commit, base `origin/main` 841cd0de)
- jest inteiro: 776 suítes, 18 517 testes passando (`npx jest --maxWorkers=3`). `Folha.foco.test` falhou uma vez numa rodada
  parcial com a máquina carregada e passou sozinho e na rodada inteira.
- `tsc --noEmit` e eslint dos arquivos tocados: limpos.
- e2e (web exportada com `expo export --clear` na porta 8841, Chromium 1243, 2 workers):
  - `treinos-concluidos.spec.ts` (o de antes, sem nenhuma asserção trocada) 7/7 e `treinos-concluidos-modal.spec.ts` (novo) 7/7;
  - guarda `sem-faixa-vazia`: "Treinos concluídos" e "Treinos concluídos · Registro aberto" (modal medido por dentro) em
    1280×720, 1366×768, 1920×1080, 2560×1080 e 3440×1440, menu aberto e recolhido, mais as duas conferências gerais: verde;
  - specs que usam a folha da ficha e das notas (`inicio-notas-no-treino`, `treinador-treino-concluido-notas`,
    `placas-treinador`, `salvar-treino-esforco-01-12`, `alertas-de-troca`): 80/80.
- Contraste (`ui/contrasteDasPecas.test.ts`): bloco da nota e da observação (`texto` e `atencao` sobre `atencaoSuave`), selo
  de recordes (`conquista` sobre `conquistaSuave`) e séries na cor (`sucesso`/`atencao` sobre o cartão, o poço e o hover da
  linha) ≥ 4,5:1 nas 9 paletas × contraste alto × bordas reforçadas.
- Sem capturas (dispensadas no pedido). Não visto renderizado: altura do rodapé em 390 px com o motivo sob o botão
  desabilitado, cabeçalho com nome longo em 390 px, os cinco quadros numa linha em 900 px; o e2e confere as cores só no Areia.
- Revalidar se mudar: `ui/Folha`, `ui/Selo`, `aparenciaDoIndicador`, os tokens `conquista`/`atencaoSuave`, ou a rota
  `GET /treinos-concluidos`.

## Fora do escopo
- Passar de página pelo Anterior/Próximo (D5): pedido não cumprido à risca; "Treino N de M" conta a lista inteira.
- Contar o comentário do treino no selo "Observação" (aguarda o ok do Gustavo).
- O registro da ficha (painel lateral) não mudou de desenho.
