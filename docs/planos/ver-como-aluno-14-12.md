# Ver como o aluno igual ao celular (lote 5A, Plano-Mestre 14/12)

Situação: Pronto para revisão · Onde: branch `lote/ver-como-aluno` (de `integra/subida`) · Atualizado: 15/12/2026

## Objetivo
O "Ver como o aluno" do treinador deve mostrar literalmente o que o aluno vê no celular (mesmos componentes, mesma ordem,
mesmos textos), e não uma reimplementação com outro título, outros botões e outra ordem. Continua só de leitura: nada é
gravado, nenhum push nem sincronização sai da prévia, e o `AlunoProvider` não é montado.

## Comparação lado a lado (antes da correção)
Capturas a 390 px, tema claro, mesmo plano fictício nas duas telas (`e2e/ver-como-aluno-lado-a-lado.spec.ts`, pasta das
capturas em `VER_COMO_CAPTURAS`, fora do repositório). Aluno = rotas `/aluno/treino`, `/aluno/sessao/sa`,
`/aluno/sessao/sa/sae1` e `/aluno/dieta`; prévia = `FolhaVerComoAluno` no editor de treino e de dieta.

### Gerais
| # | Aluno (celular) | Prévia (antes) |
| --- | --- | --- |
| G1 | Tela inteira | Folha de baixo, com metade da altura no celular |
| G2 | Título grande (h1) com o ⓘ "Sobre esta tela" | Título menor e a descrição solta em texto abaixo dele |
| G3 | Vão de 24 px entre os blocos (o da `Tela`) | Vão de 12 px |
| G4 | Barra de baixo (Início, Treino, Dieta, Mural, Histórico) | Não tem |

### Aba Treino
| # | Aluno | Prévia (antes) |
| --- | --- | --- |
| T1 | Sem o título do plano (25/11: é nome de trabalho; o seletor de planos some com um plano só) | Linha "Treino de outubro · 05/10 a 01/11" |
| T2 | "Baixar PDF do treino" no fim | Não tem |
| T3 | Treino por semanas: abas das semanas com "Agora" | Só a semana sugerida, sem abas |
| T4 | Mobilidade embaixo (quando o aluno tem plano de mobilidade) | Não tem (a prévia é do plano de treino) |

### Dia de treino
| # | Aluno | Prévia (antes) |
| --- | --- | --- |
| D1 | Seta de voltar ao lado do título, no topo fixo | Botão "← Divisões da semana" acima do título |
| D2 | Cartão do dia: selo "Hoje · 19/10/2026", "0 de 15 séries feitas" e a barra de progresso | Não tem |
| D3 | "Começar treino" (o principal da tela) | Não tem |
| D4 | "Outras datas" (as datas da divisão no período) | Não tem |
| D5 | Cartão dos equipamentos do dia (quando o treino tem) | Não tem |
| D6 | Nota "Cada série marcada fica salva no aparelho…" no fim | Não tem |
| D7 | Com "Concluir treino" ligado: resumo ao vivo (Duração, Volume, Séries) e "Concluir treino" | Não tem |

### Exercício
| # | Aluno | Prévia (antes) |
| --- | --- | --- |
| E1 | Topo fixo: seta, "Segunda - Peito e tríceps", "Exercício 1 de 5" e uma barra por exercício | Botão "← Lista do dia" e o subtítulo "Exercício 1 de 5 · Segunda · Peito e tríceps" |
| E2 | Ações "Como fazer" e "Descanso" ("Nota" só com "Concluir treino" ligado) | "Como fazer" e "Nota" desabilitada, sem "Descanso" |
| E3 | "Anterior" e "Lista do dia" no fim, e a nota do salvamento | Não tem |
| E4 | Barra de baixo "Próximo: Exercício sae2 ›" | Não tem |
| E5 | No grupo (bi-set, circuito): "Depois: <exercício>" e "Ir" | Só "Exercício N de M" |
| E6 | Imagem do exercício, "Trocar só hoje", histórico, "Anterior" (carga) e recordes | Não tem (dependem do histórico e das rotas do aluno) |

### Dieta
| # | Aluno | Prévia (antes) |
| --- | --- | --- |
| DI1 | Cartão "Água de hoje" (meta, copos e dias) no topo | Linha "Água: 2 L por dia" no cartão do plano |
| DI2 | Título com ⓘ (G2) e vão de 24 (G3) | Ver G2 e G3 |
| DI3 | "Lista de compras" e "Baixar PDF da dieta" ativos | Desabilitados com "Só o aluno abre isto no app dele." (decisão do C34, mantida) |

## Como ficou (depois da correção)
| # | Situação |
| --- | --- |
| G1 | Corrigida: `Folha telaCheiaNoCelular` (tela cheia no celular, 900 px no PC) |
| G2 | Corrigida: título nível 2 da folha com o mesmo ⓘ (`AjudaDoCabecalho`, sem "Saiba mais": é prévia) |
| G3 | Corrigida: vão de 24 (`espaco(3)`) |
| G4 | Mantida de propósito: a barra de baixo é a navegação do app do aluno, e na prévia levaria para fora dela |
| T1, T2, T3 | Corrigidas (título do plano fora; "Baixar PDF do treino" desabilitado com o motivo; abas das semanas com "Agora") |
| T4 | Mantida: a prévia é do plano de treino aberto no editor; a mobilidade tem a própria prévia |
| D1 a D7 | Corrigidas com as peças do aluno (`aluno/treino/PecasDoDia`, extraídas da rota do dia e usadas pelas duas): cartão do dia, "Começar treino", equipamentos, "Outras datas", cardio e observação, nota do salvamento; resumo ao vivo e "Concluir treino" quando o "Concluir treino" está ligado |
| E1 a E5 | Corrigidas: `TopoDoExercicio` (encostado nas bordas, com o fundo do aluno), "Descanso" e "Histórico" desabilitados com o motivo (`aluno/BotaoNaPrevia`: o motivo não alarga a vaga, e as duas ações ficam com a mesma largura do celular), "Anterior"/"Lista do dia", nota, "Próximo" no rodapé da folha, "Depois:"/"Ir" no grupo; "Nota" só com o "Concluir treino" ligado, como no aluno |
| E6 | Estado neutro: sem imagem própria (a prévia não baixa a imagem do aluno) e sem "Trocar só hoje" (é escrita no aparelho) |
| DI1, DI2 | Corrigidas: `CartaoAguaDoDia` no topo, copos desabilitados com o motivo |
| DI3 | Mantida (decisão do C34) até 15/12; desde então a Lista de compras abre dentro da prévia (nota de 15/12) e o PDF continua desabilitado |

## Decisões
| # | Decisão | Valor | Quem decidiu |
| --- | --- | --- | --- |
| 1 | O que depende do histórico do aluno (última carga, "Anterior", recordes, histórico, imagem, "Trocar só hoje") | Fica no mesmo lugar com o estado neutro de quem ainda não treinou ("—", 0, "Sem registro anterior") ou some, como no aluno sem histórico | Executor-front (regra do lote: estado neutro no mesmo lugar) |
| 2 | O que registra ou sai da prévia (Concluir, Descanso, copos de água, PDF, Histórico; a Lista de compras até 15/12) | Aparece no mesmo lugar, desabilitado com o motivo "Só o aluno abre isto no app dele." (`ui/emPrevia.MOTIVO_NA_PREVIA`) | Executor-front (C34: nada é registrado) |
| 5 | Lista de compras na prévia (15/12) | Habilitada: abre a tela da lista do aluno dentro da folha, com o estado só na memória; o botão sai do editor da dieta do aluno e fica no do modelo | Gustavo (15/12) |
| 3 | Navegação entre as telas (Começar treino, Próximo, Anterior, Lista do dia, Outras datas, Voltar) | Funciona dentro da folha, sem gravar o início do treino nem mudar de rota | Executor-front (advisor) |
| 4 | Guarda contra nova divergência | `e2e/ver-como-aluno-lado-a-lado.spec.ts` confere as mesmas peças, na mesma ordem, no aluno de verdade e na prévia (390 e 1280), e que só sai GET | Executor-front |

## Passos
- [x] 1. Capturas lado a lado e lista das diferenças (esta página) — sem commit
- [x] 2. Corrigir as diferenças reaproveitando os componentes do aluno — sem commit
- [x] 3. Verificação (14/12, local, sem commit): tsc e eslint limpos; jest 13 suítes / 2094 testes; e2e (CI=1) das specs do aluno, `ver-como-aluno*` e `sem-faixa-vazia` (5 resoluções): 962 passaram na primeira rodada e as 7 falhas (guarda nova e o ⓘ da refeição) foram corrigidas; rodada final de `ver-como-aluno*` (guarda nos temas claro, areia e escuro a 390 px e claro a 1280 px): 33 de 33; `exercicio-aluno`, `aluno-layout-exercicio`, `aluno-layout-treino-do-dia` e `concluir-treino` passaram de novo depois do `BotaoNaPrevia`
- [x] 4. Achados da revisão independente (14/12, local, sem commit): A1 a prévia volta ao topo da própria folha a cada troca de "tela" (`Entrada` chama `rolarAoInicio` da rolagem da folha; o `useRolagem` de fora rolava o editor; os `AlvoDeRolagem` ficaram sem uso e saíram); A2 o cabeçalho da prévia sobe de camada com o balão do ⓘ aberto (padrão do `ui/Cabecalho`); A3 novidade com aspas simples no YAML; A5 motivo lido uma vez (`BotaoNaPrevia` e copos da água); R1 a guarda roda também com "Concluir treino" ligado, e isso achou a "Nota" da prévia numa linha à parte (o `motivo` do `Botao` alargava a vaga): agora é `BotaoNaPrevia`, como no aluno. Guarda nova: volta ao topo depois de "Exercício …", "Anterior" e "Próximo" (390 e 1280), balão por cima de "Divisões da semana" e de "Água de hoje" (390 e 1280), e o retorno ligado (aluno × prévia, 390). As duas primeiras falham com as correções desfeitas (conferido). Verificação: tsc e eslint limpos; jest das áreas (aluno e plano) verde; e2e `ver-como-aluno*`, `exercicio-aluno`, `concluir-treino` e `agua-do-aluno` verdes (3 da água falharam uma vez com 4 specs em paralelo e passaram sozinhas: intermitência); `sem-faixa-vazia` dos editores de treino e dieta nas 5 resoluções: 55 de 55; capturas também no contraste alto (claro e escuro, 390)

## Nota de 15/12: lista de compras dentro da prévia (pedido do Gustavo)
Pedido: "colar a lista de compras dentro do Ver como o aluno". A DI3 muda (decisão 5):
- Na aba Dieta da prévia, "Lista de compras" fica habilitada e abre outra "tela" da prévia (sem rota, como Começar treino e Próximo): a `aluno/ListaDeComprasDoAluno` (corpo extraído em `CorpoDaListaDeCompras`) com o conteúdo da prévia (salvo ou não) e os fatores já buscados. Título "Lista de compras" com a seta, que volta à dieta sem fechar a folha; a faixa da D4 continua no topo (é o selo da prévia).
- Nada no aparelho: o estado vem de `useListaNaMemoria` (o mesmo `useLista` do `useListaDoAparelho`, sem o `RepositorioLocal`), guardado no `PreviaDaDieta`: período, opções, marcações, ajustes e itens adicionados valem enquanto a folha está aberta (sobrevivem à volta para a dieta) e somem ao fechar. Não lê a lista guardada de ninguém nem grava uma.
- "Baixar PDF da lista" desabilitado com o motivo padrão (`useEmPrevia`; o PDF leva o nome e a marca do pacote do aluno).
- Marcar comprado, "Ajustar lista" e "Adicionar item" funcionam na memória (nada é registrado; a folha do item abre por cima da prévia e o Esc fecha só ela).
- O botão "Lista de compras" saiu da linha "Refeições" do editor da dieta do aluno (edição e visualização); fica no modelo de dieta (inclusive o de uma refeição). A `FolhaListaDeCompras` continua, só para o modelo. Era o único outro ponto de entrada (`tipo: 'compras'` do `FolhasDaDieta`).
- Ajuda atualizada (`ajuda/conteudo.ts`, "Ver como o aluno" e "Conferir a lista antes de publicar"): falta gerar os guias em PDF. Novidade `app/novidades/2026-12-15-lista-de-compras-no-ver-como-aluno.md`.
- Asserções de e2e alteradas por esta decisão (nenhuma afrouxada): `ver-como-aluno.spec.ts` (o motivo aparece 1 vez, só o PDF; a lista habilitada), `ver-como-aluno-refeicao-01-12.spec.ts` (lista habilitada), `lista-de-compras.spec.ts` (a folha da prévia do treinador passa a ser aberta no modelo de dieta, com as mesmas conferências), `editor-inspetor-sobras.spec.ts` e `tela-larga.spec.ts` (a borda direita da linha "Refeições" passa a ser medida pelo "Colar dieta (Docs / PDF)", agora a última ação da linha). Caso novo: `ver-como-aluno-lista.spec.ts` (abrir na prévia, faixa, período e opção, PDF desabilitado, voltar, nada no `localStorage`/IndexedDB, 3 temas, 390 e 1280; variações por dia; abas das semanas do treino com "Agora").
- Fica para a sessão principal: `e2e/sem-faixa-vazia/rotas-b.ts` ("Plano · Dieta · Lista de compras") abre a folha pelo editor da dieta do aluno e precisa apontar para o modelo; o item C34 do `AGENTS.md` raiz ainda diz "lista de compras e PDF desabilitados"; os vídeos de `e2e/marketing/` (`fatia-01-treino-dieta.ts`, `videos/dieta-mobilidade.marketing.ts`, `videos/p06b.marketing.ts`) clicam o botão no editor do aluno.
- Limite: ao voltar da lista, a dieta da prévia remonta e a variação escolhida à mão volta à de hoje.

## Fora do escopo
- Sessão do aluno de verdade ou `AlunoProvider` na prévia (gravaria pacote e fila no aparelho do treinador).

## Fica para depois
- Trocar de data em "Outras datas" (mesmo dia) não volta a prévia ao topo: a chave da "tela" é a sessão, não a data. O aluno troca de data por rota; anotado, sem correção neste lote.
- O ramo de prévia do `BotaoDaNota` (`aluno/NotaDoExercicio`, motivo "Na prévia nada é registrado.") ficou sem uso: a prévia usa o `BotaoNaPrevia`. O arquivo não é deste lote.
- Cartão da água do aluno real com os botões cheios (web larga): o motivo "Nenhum copo marcado neste dia." está no nome do "−" e no texto embaixo (lido duas vezes); anterior a este lote.
- Esc no balão do ⓘ da prévia fecha também a folha inteira: o `ui/AjudaDoCabecalho` segura só o `keydown` e o `Modal` da folha fecha no `keyup` (a `ui/DicaDeTexto` já segura os dois). Peça compartilhada, fora deste lote: fica com a sessão principal.
- A prévia não entrou no `sem-faixa-vazia`: daria para abri-la pelo `modal: { seletor, abrir }` (como a Lista de compras em `rotas-b.ts`), mas o arquivo não é deste lote (o item 2 do plano-mestre mexe nele) e a moldura de 420 px dentro da folha de 900 pediria `faixaAceita` (D5). Mediram-se os editores que a abrem, só no tema padrão (o teste não troca de tema).
