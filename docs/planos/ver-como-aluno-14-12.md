# Ver como o aluno igual ao celular (lote 5A, Plano-Mestre 14/12)

Situação: Pronto para revisão · Onde: branch `lote/ver-como-aluno` (de `integra/subida`) · Atualizado: 14/12/2026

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
| DI3 | Mantida (decisão do C34) |

## Decisões
| # | Decisão | Valor | Quem decidiu |
| --- | --- | --- | --- |
| 1 | O que depende do histórico do aluno (última carga, "Anterior", recordes, histórico, imagem, "Trocar só hoje") | Fica no mesmo lugar com o estado neutro de quem ainda não treinou ("—", 0, "Sem registro anterior") ou some, como no aluno sem histórico | Executor-front (regra do lote: estado neutro no mesmo lugar) |
| 2 | O que registra ou sai da prévia (Concluir, Descanso, copos de água, PDF, Lista de compras, Histórico) | Aparece no mesmo lugar, desabilitado com o motivo "Só o aluno abre isto no app dele." (`ui/emPrevia.MOTIVO_NA_PREVIA`) | Executor-front (C34: nada é registrado) |
| 3 | Navegação entre as telas (Começar treino, Próximo, Anterior, Lista do dia, Outras datas, Voltar) | Funciona dentro da folha, sem gravar o início do treino nem mudar de rota | Executor-front (advisor) |
| 4 | Guarda contra nova divergência | `e2e/ver-como-aluno-lado-a-lado.spec.ts` confere as mesmas peças, na mesma ordem, no aluno de verdade e na prévia (390 e 1280), e que só sai GET | Executor-front |

## Passos
- [x] 1. Capturas lado a lado e lista das diferenças (esta página) — sem commit
- [x] 2. Corrigir as diferenças reaproveitando os componentes do aluno — sem commit
- [x] 3. Verificação (14/12, local, sem commit): tsc e eslint limpos; jest 13 suítes / 2094 testes; e2e (CI=1) das specs do aluno, `ver-como-aluno*` e `sem-faixa-vazia` (5 resoluções): 962 passaram na primeira rodada e as 7 falhas (guarda nova e o ⓘ da refeição) foram corrigidas; rodada final de `ver-como-aluno*` (guarda nos temas claro, areia e escuro a 390 px e claro a 1280 px): 33 de 33; `exercicio-aluno`, `aluno-layout-exercicio`, `aluno-layout-treino-do-dia` e `concluir-treino` passaram de novo depois do `BotaoNaPrevia`
- [x] 4. Achados da revisão independente (14/12, local, sem commit): A1 a prévia volta ao topo da própria folha a cada troca de "tela" (`Entrada` chama `rolarAoInicio` da rolagem da folha; o `useRolagem` de fora rolava o editor; os `AlvoDeRolagem` ficaram sem uso e saíram); A2 o cabeçalho da prévia sobe de camada com o balão do ⓘ aberto (padrão do `ui/Cabecalho`); A3 novidade com aspas simples no YAML; A5 motivo lido uma vez (`BotaoNaPrevia` e copos da água); R1 a guarda roda também com "Concluir treino" ligado, e isso achou a "Nota" da prévia numa linha à parte (o `motivo` do `Botao` alargava a vaga): agora é `BotaoNaPrevia`, como no aluno. Guarda nova: volta ao topo depois de "Exercício …", "Anterior" e "Próximo" (390 e 1280), balão por cima de "Divisões da semana" e de "Água de hoje" (390 e 1280), e o retorno ligado (aluno × prévia, 390). As duas primeiras falham com as correções desfeitas (conferido). Verificação: tsc e eslint limpos; jest das áreas (aluno e plano) verde; e2e `ver-como-aluno*`, `exercicio-aluno`, `concluir-treino` e `agua-do-aluno` verdes (3 da água falharam uma vez com 4 specs em paralelo e passaram sozinhas: intermitência); `sem-faixa-vazia` dos editores de treino e dieta nas 5 resoluções: 55 de 55; capturas também no contraste alto (claro e escuro, 390)

## Fora do escopo
- Sessão do aluno de verdade ou `AlunoProvider` na prévia (gravaria pacote e fila no aparelho do treinador).

## Fica para depois
- Trocar de data em "Outras datas" (mesmo dia) não volta a prévia ao topo: a chave da "tela" é a sessão, não a data. O aluno troca de data por rota; anotado, sem correção neste lote.
- O ramo de prévia do `BotaoDaNota` (`aluno/NotaDoExercicio`, motivo "Na prévia nada é registrado.") ficou sem uso: a prévia usa o `BotaoNaPrevia`. O arquivo não é deste lote.
- Cartão da água do aluno real com os botões cheios (web larga): o motivo "Nenhum copo marcado neste dia." está no nome do "−" e no texto embaixo (lido duas vezes); anterior a este lote.
- Esc no balão do ⓘ da prévia fecha também a folha inteira: o `ui/AjudaDoCabecalho` segura só o `keydown` e o `Modal` da folha fecha no `keyup` (a `ui/DicaDeTexto` já segura os dois). Peça compartilhada, fora deste lote: fica com a sessão principal.
- A prévia não entrou no `sem-faixa-vazia`: daria para abri-la pelo `modal: { seletor, abrir }` (como a Lista de compras em `rotas-b.ts`), mas o arquivo não é deste lote (o item 2 do plano-mestre mexe nele) e a moldura de 420 px dentro da folha de 900 pediria `faixaAceita` (D5). Mediram-se os editores que a abrem, só no tema padrão (o teste não troca de tema).
