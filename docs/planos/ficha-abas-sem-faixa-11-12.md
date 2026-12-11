# Ficha do aluno: abas sem faixa vazia (Acompanhamento equilibrado e guarda nas seis abas)

Situação: Concluída em 11/12/2026 (sem commit) · Onde: branch front/ficha-abas-sem-faixa (base origin/main 7642b3b0, sem commit) · Atualizado: 11/12/2026

## Objetivo
Na aba Acompanhamento da ficha do aluno, as duas colunas terminam na mesma linha e os estados vazios não deixam área em
branco dentro do cartão. O teste-guarda "sem faixa vazia" passa a medir as seis abas da ficha com o aluno com dados e sem
dados, para o defeito não voltar. Só visual e organização: nenhum dado, regra ou contagem muda.

## Pedido (Gustavo, 11/12/2026, fim da tarde; literal)
Ficha do aluno › aba "Acompanhamento": a coluna da esquerda (Frequência e mobilidade, Treinos concluídos, Recordes da
semana) termina bem antes da direita (Água, Evolução das respostas) e deixa uma faixa vazia embaixo. Só visual e
organização: nenhum dado, regra ou contagem muda.
1. Colunas terminando na mesma linha, com a regra combinada nas outras telas: (a) primeiro equilibre o conteúdo entre as
   colunas (mova cartões se aproximar as alturas; por exemplo, "Recordes da semana" pode ir para a direita, ou "Água" para
   a esquerda). Escolha a ordem que deixar as alturas mais próximas, mantendo "Frequência e mobilidade" no topo. (b) Depois,
   o último cartão de cada coluna estica até a base (flex-grow). O conteúdo dele fica no topo, e o estado vazio fica
   centralizado no espaço que sobrar.
2. "Treinos concluídos" sem treinos tem uma faixa vazia DENTRO do cartão, abaixo do texto "Nenhum treino concluído nos
   últimos 14 dias". Tire essa área vazia. O estado vazio usa o mesmo padrão dos outros cartões (ícone pequeno + texto +
   ação, se houver uma). Confira o mesmo em "Recordes da semana".
3. Descubra por que o teste-guarda "sem-faixa-vazia" não pegou esta aba e inclua as abas da ficha do aluno (Resumo,
   Planos, Acompanhamento, Evolução, Contratos, Ficha do aluno) no guarda, com aluno com dados e aluno sem dados. Isso é
   ACRESCENTAR verificação, não afrouxar nenhuma. Se o guarda acusar outras abas, corrija-as também e liste no relatório.
4. Temas claro, escuro e areia; tokens do tema.
Testes: e2e da aba Acompanhamento com aluno com dados e sem dados (colunas terminando juntas, tolerância de 24px; estados
vazios sem faixa interna); teste-guarda reforçado verde em 1280, 1366, 1920, 2560 e 3440 em todas as abas da ficha. Nunca
mude asserção só para passar. Não precisa de capturas.

## Por que o guarda não pegava
- As duas colunas do Acompanhamento só existem com 1000 px por coluna (2560 e 3440). Lá o último bloco DECLARADO de cada
  pilha esticava; o da esquerda era "Trocas de exercício", que não desenha nada quando o aluno não trocou exercício na
  semana (o caso real; também com 403). O crescimento caía num cartão que não existia e Recordes da semana, que nem
  aceitava `esticar`, ficava curto: a faixa embaixo da esquerda.
- A única entrada do Acompanhamento no guarda (`rotas-a.ts`) usava um aluno COM troca: a própria prova de "tela pronta"
  era o texto de uma troca ("Supino com halteres"). Com troca, o cartão Trocas era o último e esticava, e a medida de colunas
  passava. O caminho real (sem troca) nunca foi medido.
- Não havia entrada com o aluno sem dados, nem a aba Contratos. A faixa DENTRO do cartão Treinos concluídos (a folha do
  treino, fechada, era filha do cartão e abria um corpo de 40 px em branco) também não aparece nas medidas do guarda, que
  contam a borda do cartão como desenho; ela fica no e2e próprio da aba.
- Prova: as entradas novas rodadas contra a base sem a correção (evidência abaixo).

## Decisões
| # | Decisão | Valor | Quem decidiu |
| --- | --- | --- | --- |
| 1 | Arranjo das colunas | Pilhas equilibradas pela altura medida (`ui/PilhasEquilibradas`, a mesma regra da aba Evolução ao lado): o 1º abre a esquerda, o 2º a direita, os outros vão à mais baixa; o último de cada pilha estica | Executor-front, pelo pedido (1a + 1b) |
| 2 | Ordem | Frequência e mobilidade (topo da esquerda) › Evolução das respostas (topo da direita) › Água › Treinos concluídos › Recordes da semana › Trocas de exercício | Executor-front |
| 3 | Por que não uma ordem fixa | Medido em 2560 (altura natural): Frequência 247, Água 356 (132 sem registro), Treinos 807 com 8 treinos e 70 sem, Recordes 181 e 70, Trocas 181 ou nada, Evolução das respostas ~890 com gráfico e ~70 sem. Treinos e respostas variam em sentido contrário: a ordem de antes deixava 222 px (cheio) e ~830 px (o aluno do pedido); "Recordes à direita" 188 e ~1020; "Água à esquerda" 982 e 71. Com a ordem 2 equilibrada (estimado com os vazios antigos): ~160, ~70 e ~20 px antes de esticar. Medido depois, com o `Vazio` (~215 px por cartão vazio): no aluno do pedido a esquerda (Frequência, Água, Treinos e Recordes) passa a direita em ~220 px e a Evolução das respostas estica isso, com o conteúdo no topo | Executor-front |
| 4 | Evolução das respostas abre a direita | É o cartão que mais varia; abrindo a direita, os outros a equilibram. No aluno do pedido a Água vai para a esquerda (uma das opções do pedido). Assim o teste "duas pilhas" de `tela-larga-ficha.spec.ts` passou a esperar Evolução das respostas no topo da direita (a mudança é do layout pedido; o resto da asserção ficou igual) | Executor-front |
| 5 | Bloco que não desenha nada | Medido com altura 0, não ocupa a pilha, não leva vão e não estica: o vão virou margem só entre os que aparecem e estica o último que aparece (`dominio/pilhasEquilibradas.pecasDaPilha`). Vale também para a Evolução | Executor-front |
| 6 | Duas pilhas só com dois blocos que sempre aparecem | As Trocas não contam (nunca um cartão sozinho de um lado e o vão do outro) | Executor-front |
| 7 | Estado vazio | `Vazio` de `ui/Estados` (ícone + texto, sem ação: nenhum dos três tem) no corpo de Treinos concluídos (halter), Recordes da semana (medalha, só na ficha) e Evolução das respostas (gráfico de linha); mesmos textos de antes, uma vez só (a faixa fica com o título; nas respostas, com a explicação do cartão). Esticado, o corpo ocupa a sobra (`preencher`) e o vazio fica no meio dela, como a Anamnese | Pedido (item 2) |
| 8 | Folha do treino concluído | Saiu de dentro do cartão (fechada não desenha nada, mas abria o corpo em branco) | Executor-front |
| 9 | Guarda | Bloco próprio `e2e/sem-faixa-vazia/rotas-ficha.ts` (+ `dados-a/ficha-sem-dados.ts`, uma linha em `rotas.ts`): Contratos com dados, Acompanhamento sem treino/recorde/troca na semana e as seis abas com o aluno recém-cadastrado | Pedido (item 3) |
| 10 | Contratos (mestre-detalhe, tela larga) | A linha estica e os dois cartões crescem até a base (`alignItems: 'stretch'` + `flexGrow`), o conteúdo no topo | Executor-front, pelo guarda |
| 11 | Resumo em três colunas sem atividade | A Atividade recente vira cartão com o `Vazio` (ícone + "Nenhum evento disponível.") no meio, só como 3ª coluna (`emColuna`); numa coluna continua a linha de apoio sem cartão (guia de 11/11, pág. 31) | Executor-front, pelo guarda |

## Passos
- [x] 1. Medir alturas e confirmar a causa na base (export da base, porta 8701) — sem commit
- [x] 2. Entradas novas do guarda rodadas contra a base — sem commit
- [x] 3. Pilhas equilibradas no Acompanhamento, bloco de altura 0, vazios no padrão — sem commit
- [x] 4. Verificações (tsc, eslint, jest, e2e da aba, specs da ficha, guarda nas cinco resoluções) — sem commit

## Abas que o guarda acusou e como ficaram
Contra a base (sem correção, entradas novas, 40 testes): 14 reprovados.
- **Ficha · Acompanhamento (sem treino na semana)**, 2560 e 3440: coluna da esquerda acabando 790 px antes da base (o defeito do pedido). Corrigido pelas decisões 1 a 8.
- **Ficha · Contratos (com dados)**, nas cinco resoluções: a lista do mestre-detalhe (360 px) acabava 225 px antes do detalhe. Corrigido pela decisão 10.
- **Ficha sem dados · Resumo**, 3440 (depois da correção de `pronta`): a 3ª coluna só com a linha "Atividade recente: nenhum evento disponível." deixava uma faixa de 1080 × 912 px. Corrigido pela decisão 11.
- Os outros vermelhos da base eram `pronta` errada (Resumo sem dados) e tempo esgotado com a máquina carregada (Acompanhamento 1366, Contratos sem dados 3440); passaram depois com `--timeout` maior.
- Acompanhamento sem dados passava no guarda na base, mas com a faixa DENTRO do cartão Evolução das respostas esticado (só a faixa do título e o resto em branco): o e2e da aba cobre.

## Evidência
Estado local sem commit sobre 7642b3b0, 11/12/2026; web exportada (`expo export --clear`, `EXPO_PUBLIC_NOVIDADES_FICTICIAS=1`) na porta 8701, Chromium 1243 (o 1248 não existe na máquina), workers=2. Validade: até mudar a ficha, as pilhas ou o guarda.
- Base: `sem-faixa-vazia.spec.ts` só com as entradas novas: 26 passaram, 14 reprovaram (acima).
- Depois: guarda em todas as entradas da ficha (16 entradas × 1280, 1366, 1920, 2560 e 3440, menu aberto e recolhido) + as duas conferências de lista: 81 passaram, 1 reprovou (Resumo sem dados 3440, corrigido); as 15 entradas com "Resumo" rodadas de novo depois da correção: 15 passaram.
- `ficha-acompanhamento-colunas.spec.ts` (novo): com dados, sem treino na semana e sem dados × 390, 1280, 1920, 2560 e 3440: 15 passaram.
- Conferido na tela renderizada: Acompanhamento cheio, sem treino e sem dados e Contratos em 2560 claro, escuro e areia, 1280 claro e 390 escuro.
- Specs existentes da ficha (alertas-de-troca, ficha-em-abas, tela-larga-ficha, padroes-do-acompanhamento, ficha-dados, visto-e-semana, agua-ficha-grafico, contratos, layouts-e-contratos, ficha-resumo-em-cartoes, ciclo-menstrual, treinos-concluidos, leitura-da-atualizacao, regras-de-atencao-ficha): 275 passaram, 82 pulados, 1 reprovou por corrida (tela-larga-ficha "3440 px: acompanhamento em duas pilhas", 0 pedidos de `sessoes-concluidas` no instante da conferência, máquina carregada); rodado de novo isolado com `--repeat-each=2`: 8 de 8 passaram.
- jest completo: 12171 passaram; 2 suítes de `treinador/layouts` (fora do diff) estouraram o tempo de 5 s com a máquina carregada; sozinhas, `TelaLayouts` passou e `useLayoutsAtivos` estourou de novo por tempo.
- Os 82 pulados são as capturas condicionadas (`test.skip` sem `E2E_CAPTURAS`/`CAPTURAS_TELA_LARGA_GRUPO`), não corrida serial.
- Cobertura do guarda na ficha: com dados, Resumo, Planos, Acompanhamento, Evolução e Ficha do aluno já existiam (`rotas-a.ts`, `ABAS_DA_FICHA`); entram Contratos com dados, Acompanhamento sem treino na semana e as seis abas sem dados (`rotas-ficha.ts`).
- Divergência registrada: a Atividade recente vazia é "linha de apoio, sem cartão" (guia de 11/11, pág. 31); só como 3ª coluna do Resumo (2560 com o menu aberto em diante) ela vira cartão com o `Vazio`, porque a linha solta deixava a coluna oca (1080 × 912 px). Abaixo disso nada muda. Não vista renderizada nos temas (só pelo guarda).
- Não vistos renderizados: Revisão › Evolução (usa o mesmo `CartaoEvolucaoRespostas`; `leitura-da-atualizacao` passou) e a Atividade recente em cartão.
- tsc e eslint dos arquivos tocados sem erro; jest de `dominio/pilhasEquilibradas` e `dominio/colunasDaFicha`: 36 passaram.

## Fora do escopo
- Medida genérica de "corpo de cartão em branco" no guarda (valeria para todas as rotas): ficou no e2e da aba.

## O que ficou para trás
- (nada até aqui)

## Decisão do Gustavo (11/12, noite)

Atividade recente vazia vira cartão com `Vazio` na 3ª coluna do Resumo (2560+ com menu aberto): "Pode virar cartão". Diverge do guia de 11/11, pág. 31, só nessa largura.
