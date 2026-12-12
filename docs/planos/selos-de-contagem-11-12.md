# Selos de contagem na sessão e no resumo (11/12)

Situação: Em andamento · Onde: #251 (treino e mobilidade, na main) e branch front/selos-dieta-e-visualizacao (dieta e visualização, base origin/main 1e09d4a0, sem commit) · Atualizado: 12/12/2026

## Objetivo
As contagens em texto corrido dos editores ("6 exercícios · 25 séries · 9 de trabalho") viram os mesmos selos coloridos do
cabeçalho "Sessões" (7 sessões · 25 exercícios · 104 séries). Só visual: números e regras de contagem não mudam. No mesmo
print, o exercício sem grupo muscular em "Séries de trabalho por grupo" deixa de ser "—" e vira "Sem grupo", suave e por último.

## Pedido (literal do Gustavo, 11/12, fim da tarde)
1. "Resumo da sessão": a linha "6 exercícios · 25 séries · 9 de trabalho" vira selos iguais aos do cabeçalho de Sessões:
   mesmo componente, ícone, tamanho e cores (exercícios e séries com as mesmas cores de lá). "9 de trabalho" ganha um selo
   com a cor do tipo Working set (o mesmo token usado no card "Working set" do resumo e nos selos de série), com a dica
   "Séries de trabalho (Working set)".
2. Cabeçalho da sessão ("Segunda - Costas · Sem dia fixo · Treino · 6 exercícios · 25 séries · 9 de trabalho"): as
   contagens viram os mesmos selos. "Sem dia fixo · Treino" continua como texto.
3. Procure as outras linhas de contagem em texto corrido nos editores (treino, dieta, mobilidade, modelos do Planejamento,
   folha da Pasta) e aplique o mesmo componente onde for o mesmo tipo de informação. Liste no relatório onde aplicou.
4. Em "Séries de trabalho por grupo", o exercício sem grupo muscular (ex.: "Fora da biblioteca") aparece como "—". Mostre
   "Sem grupo", em tom suave, sempre por último na lista.
5. Temas claro, escuro e areia; tokens do tema (nada de cor fixa); regra "sem faixa vazia" com o teste-guarda verde em
   1280, 1366, 1920, 2560 e 3440.

Testes: jest do selo de contagem (com o "de trabalho"); e2e conferindo os selos no Resumo e no cabeçalho da sessão com os
números certos e "Sem grupo" no fim; teste-guarda nas 5 resoluções; specs que liam o texto corrido passam a conferir os
selos com os mesmos números. Sem capturas.

## Decisões
| # | Decisão | Valor | Quem decidiu |
| --- | --- | --- | --- |
| D1 | Peça | `treinador/plano/SeloContagem` (a das Sessões), com `dica` opcional e `LinhaDeContagens` (grupo com nome) | executor-front, pelo pedido ("mesmo componente") |
| D2 | Cor do "de trabalho" | `COR_DO_WORKING_SET` (`dominio/corDaSerie`, = `corDoTipoDeSerie('WORKING')`), a mesma chave do ladrilho WS e do selo da série | pedido |
| D3 | Ícone do "de trabalho" | `Target` (lucide); exercícios `Dumbbell`/ciano e séries `Layers`/violeta, como nas Sessões | executor-front |
| D4 | Dica | `title` no nó (web, como o selo da série no Prescrito) e o texto "N de trabalho, Séries de trabalho (Working set)" para o leitor; o selo sai da leitura | executor-front |
| D5 | Cabeçalho da sessão | `ui/CabecalhoDeGrupo` ganha o espaço opcional `contagens` depois do resumo; sem ele, igual a antes | executor-front |
| D6 | "Sem grupo" | `SEM_GRUPO = 'Sem grupo'` exportado de `dominio/inspetorDoTreino` (antes "—"); a ordenação já o punha por último; na tela, barra em `bordaCampo` e número em `textoSuave` (os nomes de grupo já são suaves) | pedido + executor-front |
| D7 | Item 3 | Aplicado no Resumo da mobilidade ("3 seções · 10 itens"); não aplicado nas linhas de item (refeição recolhida, exercício), no cartão da lista do Planejamento, na Folha da Pasta (contagem de aba) nem na visualização (arquivo de outra frente) | executor-front |

## Passos
- [x] 1. Selo "de trabalho" e `contagensDaSessao` — `SeloContagem.tsx`, `ContadoresDoTreino.tsx`, jest `SeloContagem.test.tsx`
- [x] 2. Resumo da sessão e cabeçalho da sessão em selos — `ResumoDaSessao.tsx`, `CartaoSessao.tsx`, `ui/CabecalhoDeGrupo.tsx`
- [x] 3. Resumo da mobilidade em selos — `ResumoDaMobilidade.tsx`, `SecoesDeMobilidade.tsx`
- [x] 4. "Sem grupo" — `dominio/inspetorDoTreino.ts` + jest
- [x] 5. e2e dos tocados — ver "Evidência"
- [x] 6. Teste-guarda sem-faixa-vazia (5 resoluções) — feito em 12/12 (ver "Evidência 12/12"); conferência visual nos temas não feita (sem capturas)

## Evidência
Estado local sem commit, base adc7277a, 11/12/2026. Vale enquanto `SeloContagem`, `ResumoDaSessao`, `CartaoSessao`, `CabecalhoDeGrupo` e `inspetorDoTreino` não mudarem.
- tsc limpo; eslint limpo nos arquivos tocados (src e e2e).
- jest: treinador/treino, mobilidade, plano, dieta, dominio e ui = 583 suítes, 10270 testes; a única falha (`SecoesDeMobilidade.test.tsx`, lia "2 seções · 3 itens") foi convertida para os selos com os mesmos números e passa.
- e2e (porta 8641, export com `--clear`): `selos-de-contagem` (390, 1280, 1920), `editor-clareza`, `editor-de-treino-reorganizado`, `editor-modo-simples`, `editor-mobilidade` = 139 ok, 8 pulados, 3 falhas de carga (tela não abriu / JSON vazio) que passaram ao rodar de novo sozinhas (4 ok).
- Pendente: teste-guarda sem-faixa-vazia nas rotas Plano · Treino, Plano · Treino · painéis recolhidos, Plano · Mobilidade, Modelo · Semana de treino, Modelo · Dia de treino e Modelo · Mobilidade; conferência visual nos três temas.

## Fora do escopo
- ~~`TreinoEmLeitura.tsx:80` (visualização do treino, usa `linhaDaSessao`): ficou em texto~~ — feito em "Dieta e visualização, 12/12".
- Folha da Pasta (`CartaoPastas.tsx:251/350`): a contagem é o número da aba (outro tipo de informação, outra peça).
- `treinador/planejamento/modelos.ts` `metadadosDoModelo` (cartão da lista do Planejamento): a `LinhaDaLista` só aceita texto.
- ~~`CartaoRefeicao.tsx:306` ("3 itens · 2 opções" da refeição recolhida)~~ — feito em "Dieta e visualização, 12/12". A linha do exercício segue fora (ver lá).

## O que ficou para trás
- (nada além do "Fora do escopo")

## Dieta e visualização, 12/12

Pedido do Gustavo (12/12): aplicar o mesmo padrão de selos na DIETA e na VISUALIZAÇÃO só leitura. Só visual: números e
regras de contagem não mudam. Branch `front/selos-dieta-e-visualizacao` (base origin/main 1e09d4a0), sem commit.

### Decisões
| # | Decisão | Valor | Quem decidiu |
| --- | --- | --- | --- |
| D8 | Refeição fechada | "3 itens · 2 opções" vira selos: itens `Apple`/`CIANO` (os do título "Refeições"), opções `Split`/`VIOLETA` (alternativas; violeta é a cor que a linha não usa). Uma opção só = só o selo dos itens. O texto e a ordem são os de `contagemDaRefeicao` (`contagensDaRefeicao` só reparte) | executor-front |
| D9 | `CabecalhoDoItem` | Ganha o espaço opcional `contagens` (abaixo do título, onde ia o `resumo`), como o D5 no `CabecalhoDeGrupo`; sem ele, igual a antes (complementos, pacote, questionário, `RefeicaoEmLeitura` não passam) | executor-front |
| D10 | Uma regra só para "Refeições" | `contagensDasRefeicoes` (em `CartaoRefeicao.tsx`) serve o editor e a `DietaEmLeitura`; antes cada um tinha a própria cópia da soma | executor-front |
| D11 | Cabeçalho da sessão na visualização | `TreinoEmLeitura` passa a `CabecalhoDeGrupo` com `resumo` = "Segunda · Treino" e `contagens` = `contagensDaSessao` (a função do editor), sem `semTrabalho` (a leitura não tem modo Simples; a linha antiga também não o usava). `linhaDaSessao` ficou sem uso e saiu (com o teste) | executor-front |
| D12 | Cardio na visualização | Fica como estava: a leitura usa `resumoDaSessaoPorContagem` (sem cardio). Trocar por `resumoDoTreino` poria o selo "Cardio N min" e o bloco Cardio na leitura, conteúdo novo além do "só visual"; é a troca de uma linha se o Gustavo quiser | executor-front (advisor) |

### Onde aplicou
- Editor de dieta (plano do aluno e modelo de dieta/refeição do Planejamento, o mesmo `EditorDeDieta`): refeição fechada
  (numa coluna, abaixo de 1280) em selos; "Refeições" já tinha selos (10/12) e passou a usar `contagensDasRefeicoes`.
- Visualização da dieta (`DietaEmLeitura`, plano e modelos): "Refeições" já em selos, agora pela mesma função do editor.
- Visualização do treino (`TreinoEmLeitura`, plano do aluno e modelos de semana e de dia): cabeçalho da sessão em selos. O
  Resumo da sessão da leitura já usava o `ResumoDaSessao` com os selos (#251); na faixa compacta (uma coluna) os totais
  ficam só no cabeçalho, como no editor.
- Visualização da mobilidade (`SecoesEmLeitura`): já tinha "Seções" e o `ResumoDaMobilidade` em selos (#251/10/12). Nada a fazer.

### Onde não aplicou (e por quê)
- Índice das refeições em duas colunas (a partir de 1280, `ItemDaListaDoEditor`, "540 kcal · 3 itens · 2 opções"): é a
  linha de um índice de ~248 px que mistura kcal e contagem e entra no nome acessível do botão; segue em texto, como o
  índice dos exercícios do treino. Consequência: em 1280+ não há refeição fechada, então os selos da refeição só aparecem
  numa coluna.
- Linha do exercício (`linhaDoExercicio`, "4 séries · 1 WU, 3 WS · Drop set"): é a composição por tipo com abreviações e a
  técnica, não um total de bloco; em selos viraria selo de tipo de série, que é outra peça (a tabela das séries já pinta o
  tipo). Fica em texto.
- "Semana: N variações por dia" no cartão do plano da `DietaEmLeitura`: é o valor de um campo dos dados do plano, não um total.
- Pacote (`EditorModelo`, "Semana de treino · Sessão A · Sessão B"): nomes, não contagens. Cartão da lista do
  Planejamento (`metadadosDoModelo`): a `LinhaDaLista` só aceita texto (D7).

### Acréscimos do Gustavo no mesmo dia (12/12)
| # | Pedido | Decisão |
| --- | --- | --- |
| D13 | Visualização do treino sem o "Resumo da semana" | `TreinoEmLeitura` mostra o mesmo `ResumoDaSemana` com o mesmo `resumoDoTreino(..., 'volume')` do editor, entre o cartão "Plano" e as abas das sessões; vale para o plano do aluno e o modelo de semana (o de dia não tem semana). A leitura não tem modo Simples: vai como o Avançado. Recolher só guarda a preferência do aparelho |
| D14 | Coluna "Refeições" do editor de dieta sem recolher | `ColunaDaLista` (no `EditorDeDieta`): `PainelRecolhivel` + `TrilhoDoPainel` + `NumerosDoTrilho`, as peças da lista de exercícios; chave `editor:lista-de-refeicoes` (lembrada no aparelho); cabeçalho "Refeições e complementos" com o «; recolhida, o trilho com os números das refeições (tocar abre a refeição) e a refeição fica com a largura. Sem o "+" no trilho (adicionar segue na coluna aberta) |
| D15 | "Resumo da semana" recolhe pela barra inteira | Na peça `ui/Cartao` (`recolhivel`): na web, clique em qualquer ponto da faixa alterna, menos em controle de dentro dela (botão, link, campo, switch, caixa, aba, item de menu, qualquer focável; o título, que é o alvo do teclado com `aria-expanded`; o ⓘ; as ações), sem segundo botão nem botão dentro de botão. `resumo` aceita peça (os selos) e `aoAlternar` deixa quem chama lembrar o estado (`usePainelRecolhivel`). O `ResumoDaSemana` troca o `PainelRecolhivel` (botão solto à direita) pelo `Cartao recolhivel` (chevron colado ao título). Vale para todo `Cartao recolhivel` (Configuração do plano do treino/dieta/mobilidade e os outros usos, lista no relatório) |
| D16 | "Resumo da sessão" (coluna) usar melhor o espaço | `LinhaDeContagens forma="colunas"`: colunas iguais na largura do painel, número em destaque e rótulo curto embaixo (`partesDaContagem` só reparte o texto da contagem), mesma cor/ícone/tokens do selo; com cardio (4), quebram 2 × 2. Aplicado só no Resumo da sessão da coluna (editor e leitura); o Resumo da mobilidade (2 selos) cabe numa linha e ficou como estava |
| D17 | Dieta sem total da semana | `ResumoDaSemanaDaDieta` entre a Configuração do plano e as variações/Refeições, no editor (aluno e modelo) e na leitura: `Cartao recolhivel` (chave `editor:resumo-da-semana-dieta`), selos "N refeições · N itens · N kcal/dia" e os cinco cartões do Total do dia (`Ladrilho`, exportado do `TotalDoDia`) com o total da semana e a média por dia na nota; água da semana com meta. Conta: `dominio/variacoesDaDieta.totalDaSemana` = `somar` (a regra do Total do dia, opção A, item sem valor = parcial) dos itens de cada dia da semana (`refeicoesDoDia`); dia sem dieta marcada não entra; média pelos dias com dieta. O ⓘ diz isso |

### Passos
- [x] 7. Refeição fechada em selos e regra única do "Refeições" — `CartaoRefeicao.tsx`, `CabecalhoDoItem.tsx`, `EditorDeDieta.tsx`, `DietaEmLeitura.tsx`; jest em `CartaoRefeicao.test.tsx`
- [x] 8. Cabeçalho da sessão da visualização em selos — `TreinoEmLeitura.tsx`; `linhaDaSessao` removida de `dominio/abasDasSessoes.ts` (+ teste)
- [x] 9. e2e — `e2e/selos-dieta-e-visualizacao.spec.ts` (390 e 1280)
- [x] 10. Teste-guarda sem-faixa-vazia nas rotas tocadas e nas pendentes do passo 6 — ver "Evidência 12/12"
- [x] 11. Acréscimos D13–D17 — `TreinoEmLeitura.tsx`, `EditorDeDieta.tsx` (`ColunaDaLista`), `ui/Cartao.tsx`, `ResumoDaSemana.tsx`, `SeloContagem.tsx` (`forma="colunas"`), `ResumoDaSessao.tsx`, `ResumoDaSemanaDaDieta.tsx` (novo), `TotalDoDia.tsx` (`Ladrilho` exportado), `DietaEmLeitura.tsx`, `dominio/variacoesDaDieta.ts` (`totalDaSemana`); guarda com 5 rotas novas em `e2e/sem-faixa-vazia/rotas-b.ts`

### Evidência 12/12
Estado local sem commit, base origin/main 1e09d4a0, 12/12/2026. Vale enquanto `SeloContagem`, `Cartao`, `ResumoDaSemana`,
`ResumoDaSemanaDaDieta`, `TreinoEmLeitura`, `EditorDeDieta`, `CartaoRefeicao` e `variacoesDaDieta` não mudarem.
- tsc limpo; eslint limpo nos arquivos tocados (src e e2e).
- jest: dieta, treino, plano, `ui/Cartao`, `variacoesDaDieta` (4 casos novos da semana), `abasDasSessoes`, `SeloContagem` (`partesDaContagem`) — verdes. `ResumoDaSessao.test` passou a ler o texto do nó com os aninhados (a faixa põe "7\nexercícios" num nó), com as mesmas asserções.
- e2e (porta 8871, `expo export --clear`, Chromium 1243): `selos-dieta-e-visualizacao` (novo) verde; primeira rodada larga
  (dieta-*, colar-dieta, editor-inspetor*, total-do-dia, editor-clareza/reorganizado/modo-simples/mobilidade, modo-somente-leitura*)
  = 368 ok, 10 pulados, 2 falhas em `colar-dieta-de-texto` "sem permissão de alterar" (esperam "Ver como o aluno vê" no
  editor; com só DIETA_LER a rota cai na visualização da F4, que tem "Ver como o aluno"; não é desta frente). Rodada final (638 testes: selos-*,
  resumo-da-semana, dieta-*, editor-*, total-do-dia, modo-somente-leitura*, aluno-dieta, ficha-*): 593 ok, 10 pulados, 35 falhas;
  27 eram desta frente e foram corrigidas na tela (o cabeçalho da coluna "Refeições e complementos" deixou de ser título,
  que duplicava "Refeições"/"Complementos"; o aviso parcial da semana virou "Semana parcial: …", sem repetir o do Total do
  dia) e uma em `modo-somente-leitura` passou a procurar "Séries por tipo" dentro da coluna do resumo da sessão (a
  visualização agora tem também o da semana, D13). Reexecução dessas specs: 73 ok, 2 pulados; sobram as 8 de
  `ficha-cabecalho` (procuram o botão "Trocar foto", que na base 1e09d4a0 já é item do ⋯ da ficha; tela não tocada aqui).
- Guarda sem-faixa-vazia (5 resoluções, menu aberto e recolhido): 21 rotas × 5 = 105 + os 3 testes de lista, todos verdes:
  as 6 pendentes do #251 (Plano · Treino, Plano · Treino · painéis recolhidos, Plano · Mobilidade, Modelo · Semana de
  treino, Modelo · Dia de treino, Modelo · Mobilidade), as tocadas (Plano · Dieta, Modelo · Dieta, Modelo · Refeição, as
  visualizações de treino, dieta e modelos de semana e de dia) e as novas (Plano/Modelo · Dieta · lista recolhida, Plano/
  Modelo · Dieta · resumo da semana recolhido, Plano · Treino · visualização · resumo da semana recolhido) e as duas do
  `resumo-da-semana-sem-faixa`; depois, Plano · Dieta · visualização · resumo da semana recolhido (+5, verde) e as rotas da
  dieta de novo após o cabeçalho da coluna deixar de ser título (40 ok). Nenhuma dessas rotas tem `faixaAceita`/`faixaAceitaEm`.
- Peça `ui/Cartao` (D15), telas que usam o recolhível: jest novo (com `aoAlternar` o toque só avisa e o estado é de quem
  chama) e e2e de quem a usa — ciclo-menstrual, cargas-por-divisao, editor-configuracao-do-plano, editor-treino-paineis,
  ficha-em-abas, filtros-laterais-cartoes, financeiro, financeiro-visao-geral-19-11, folha-da-pasta,
  importacao-planilha-completa, treinador-treino-concluido-notas, aluno-layout-treino, aluno-dieta-complementos,
  pasta-e-atualizacao, seletor-de-planos-da-pasta, ver-como-aluno, configuracoes, resumo-da-semana, selos-dieta: 492 ok,
  6 pulados, 3 falhas; `seletor-de-planos-da-pasta:250` (2560, tempo esgotado sob carga) passou sozinho; `financeiro:221`
  (ordem vertical das linhas da visão geral em 390) falhou de novo no escuro: o diff do `Cartao` não muda layout (só
  `cursor` e o clique na faixa do recolhível; o cartão recolhível da visão geral fica fechado), então fica registrado como
  não ligado a esta frente, sem ter rodado na base.
- Temas: nada visto renderizado (sem capturas por pedido); as cores vêm de `identificacao[cor]` (par cor/fundo do `Selo
  categoria`, contraste em `tokens.test.ts`) e do `Ladrilho` do Total do dia.
