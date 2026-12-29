# Prescrição no envio: painel organizado (10/12)

Situação: Pronto no branch (sem commit) · Onde: branch `front/prescricao-no-envio` (base `origin/main` 410d63e9) · Atualizado: 11/12/2026

> **Substituído em 29/12** por [prescricao-no-envio-22-12.md](prescricao-no-envio-22-12.md) (P11 a P19): os selos das séries, os dias recolhíveis e os atalhos saíram do painel; valem D1, D2 e o resto do que a decisão nova não troca. `selosDasSeries` segue no "Ver treino" dos concluídos.

## Objetivo
O painel "Prescrição no envio" da revisão da atualização (treinador) deixa de ser uma parede de texto: abas com contagem,
treino por dia com séries em selos na cor do tipo, dieta e suplementos com a quantidade alinhada. Só visual e organização:
os dados, a versão do plano e o "Abrir no editor" não mudam; a regra "sem faixa vazia" continua valendo.

## Decisões
| # | Decisão | Valor | Quem decidiu |
| --- | --- | --- | --- |
| D1 | Nome da aba "Outros" | "Medicação e ergogênicos": é o que a aba mostra (lista `ergogenicos` da dieta) e o nome do recurso nas Permissões | Gustavo (pedido) + conferido no código |
| D2 | Cor da aba ativa | a cor de ação do `ui/Abas` (índigo por padrão, troca em Ajustes), o padrão das abas do app; o vermelho é a marca e não pinta aba | conferido em `ui/Abas` e na skill do front |
| D3 | Totais da dieta | a kcal da opção A já é calculada no app (`somar`/`kcalComParcial`, "(parcial)" quando falta valor): vai no cabeçalho da refeição; o "Total do dia (opção A)" continua | executor-front |
| D4 | Rolagem | empilhado (celular e área estreita): nenhuma rolagem própria. Lado a lado: o apoio tem a altura da janela, então o painel precisa rolar por dentro; as abas e os atalhos dos dias grudam no topo da rolagem (`position: sticky`) | executor-front |
| D5 | Dias recolhíveis | nascem todos abertos (pedido do Gustavo), exceção à 4.8 do documento de design ("nasce fechada"); o estado não se guarda e volta a abrir tudo ao trocar de versão | Gustavo (pedido) |
| D6 | Dia de folga numa linha | `DESCANSO`, ou `DESCANSO_ATIVO` sem exercício ou só com cardio; descanso ativo com musculação continua bloco | executor-front |
| D7 | Contagem das abas | Treino: "N dias" (todas as sessões com dia fixo) ou "N treinos"; Dieta: "N refeições" (com variações por dia, "N variações"); Suplementos e Medicação: itens | executor-front |
| D8 | Texto do selo | o mesmo conteúdo do `descreverGrupo` (técnica, cardio, AMRAP, carga, esforço, observação), com o tipo da série por extenso no PC (lado a lado: o nome configurado, "Feeder set", "Working set", "Aquecimento") e abreviado no celular (empilhado: "FS"/"WS" pela sigla da metodologia padrão, o resto como no editor, `nomesDosTiposNoSelo`) e as faixas com travessão ("10–15", "85–90%"); o texto inteiro vai na dica e no nome acessível | executor-front; tipo por extenso/abreviado: Gustavo, 11/12 |
| D9 | Busca das duas prescrições | treino e dieta buscados ao abrir (antes, só o da aba aberta) para as abas mostrarem a contagem; erro fica por tipo | executor-front |
| D10 | Apoio não estica a página | lado a lado, o prescrito rola por dentro até a base da principal (mínimo 240): com a principal curta (3440×1440, poucas respostas) o apoio mais alto deixava 127 px de faixa vazia embaixo dela (guarda, terceira medida) | executor-front |
| D11 | "Abrir no editor" | `Botao` secundário pequeno com `router.push` (o `Botao` não tem `href`: perde o Ctrl+clique do link de antes) | Gustavo (pedido) |

## Passos
- [x] 1. Plano e linha no índice — commit/run: —
- [x] 2. Regra pura em `dominio/prescritoDaAtualizacao.ts` com teste (18 casos; 11/12 com o tipo por extenso/abreviado) — commit/run: —
- [x] 3. `ui/Abas`: aba `apagada` (opcional; nenhuma outra tela usa) — commit/run: —
- [x] 4. Painel (`treinador/revisao/PrescritoDaAtualizacao`, `TreinoDoPrescrito`) e rolagem em `app/treinador/atualizacoes/[id].tsx` — commit/run: —
- [x] 5. e2e `revisao-da-atualizacao.spec.ts` (38 casos; 11/12: +2 do FS/WS em 390 e 1280) e teste-guarda das duas rotas da Revisão nas 5 resoluções, menu aberto e recolhido — commit/run: — (local, 11/12)

## Fora do escopo
- Capturas de tela (dispensadas pelo Gustavo neste pedido).

## O que ficou para trás
- Só uma captura foi vista (a da falha do guarda em 3440×1440, antes do D10); o vão entre os atalhos e o primeiro dia foi reduzido depois e não foi revisto. Sem conferência a olho: quebra dos selos no apoio de 360 px, abas longas rolando, tema areia e contraste alto.
- Decidido pelo Gustavo em 11/12 (FS/WS): por extenso no PC, abreviado no celular ("FS", "WS"), nome inteiro na dica e no nome acessível; ver D8. Teste em `prescritoDaAtualizacao.test.ts` e no e2e `revisao-da-atualizacao.spec.ts` (390 e 1280). Branch `front/selo-fs-ws-e-decisoes`, sem commit.
- Sugestão para o design system: o "Total do dia" (`ui/ValoresDaDieta`) ainda escreve os números em mono (`numerico`); trocar é mudança da peça compartilhada.
- Atalho de dia só rola na web (a revisão do treinador é web); no app nativo o atalho não aparece.

## Ajustes de 11/12
Pedido do Gustavo de 11/12 ("a nova versão ficou boa; faltam estes pontos"). Branch `front/prescricao-faixas-e-blocos`
(base `origin/main` 66e047e3), sem commit. Capturas dispensadas no pedido.

| # | Pedido | Feito | Onde |
| --- | --- | --- | --- |
| A1 | Faixa horizontal rolável compartilhada nas abas e nos atalhos: arrastar (mouse e dedo) sem clicar ao soltar, roda vertical ou horizontal, setas ‹ › só do lado escondido com esmaecido, ←/→ e item ativo/focado sempre inteiro à vista, sem barra | Feito. Peça nova `ui/FaixaRolavel` (regra pura em `dominio/rolagemHorizontal`: `ladosEscondidos`, `passouDoLimiar` com limiar de 6 px, `destinoDaRoda`, `destinoDaSeta`). Na web a faixa barra o mousedown (o Radix selecionava a aba no apertar): quem age é o clique, engolido depois de um arrasto. A roda devolve a rolagem à página na ponta. No nativo, o `ScrollView` arrasta e há só o esmaecido | `ui/FaixaRolavel.tsx`, `dominio/rolagemHorizontal.ts` |
| A2 | Abas com a contagem em selo ("Treino 7") | Feito com a contagem que o `ui/Abas` já tinha (o nome acessível vira "Treino (7)"). O nome "Medicação e ergogênicos" fica (D1); o "Medicação 0" do pedido foi lido como abreviação. **Substitui o D7** ("N dias", "N refeições"): fica só o número | `dominio/prescritoDaAtualizacao.ts` (`ContagemDaAba.numero`) |
| A3 | `ui/Abas` passa a rolar na `FaixaRolavel` | Feito para todas as telas com abas (não há prop: setas, arrasto e roda só aparecem quando as abas não cabem). Na web a aba seleciona no clique, não mais no mousedown | `ui/Abas.tsx` |
| A4 | Atalhos de dia curtos ("Seg"), nome na dica, folga apagada, faixa parada se couber; "Recolher todos" na mesma linha, à direita | Feito. Sessão sem dia fixo com o dia no nome ("Quinta - Inferiores") vira "Qui" (`diaNoComecoDoNome`); sem dia no nome, fica o nome | `treinador/revisao/BlocosDoPrescrito.tsx`, `TreinoDoPrescrito.tsx` |
| A5 | Selo "Plano · versão" e "Abrir no editor" na mesma linha, centrados, mesma altura; selo à esquerda, botão à direita | Feito: linha própria no topo do conteúdo (fora das `acoes` do `Cartao`, que quebravam abaixo do título com alturas diferentes); `Selo naAlturaDoBotao` (32 px, a do desenho do `Botao pequeno`) | `PrescritoDaAtualizacao.tsx`, `ui/Selo.tsx` |
| A6 | Refeição em bloco (poço, contorno, raio, vão), cabeçalho em faixa com nome, horário e kcal à direita; macros pequenos embaixo se já calculados | Feito: poço `superficie2`, contorno `divisor` (`bordas.bloco`), `RAIO_CONTROLE`, faixa `superficie3`, 12 px entre blocos. Os macros vêm da soma que já existia (`somar`); refeição sem nenhum macro não mostra a linha | `treinador/revisao/DietaDoPrescrito.tsx` |
| A7 | Refeições recolhíveis, "Recolher todas / Expandir todas" e atalhos R1…Rn na mesma faixa | Feito. Com variações por dia, o atalho é "V2 R1" (o mesmo "R1" em duas variações seria ambíguo); nome inteiro na dica | `DietaDoPrescrito.tsx`, `dominio/prescritoDaAtualizacao.ts` (`atalho`, `tituloDoAtalho`) |
| A8 | Dias do treino também em blocos | Feito; o dia de folga é um bloco de uma linha (D6 continua) | `TreinoDoPrescrito.tsx` |
| A9 | Momentos de Suplementos e Medicação em blocos | Feito (bloco fixo, sem recolher nem atalhos: o pedido não os pede) | `DietaDoPrescrito.tsx` |

Resultado (local, 11/12, sem capturas): typecheck e lint limpos; jest inteiro 18 289 de 18 290 (o `VisualizadorPdf.test`,
fora do diff, é instável no limite de 5 s: falhou na bateria e na 1ª rodada isolada, passou na 2ª), `FaixaRolavel.test` 5/5;
e2e `revisao-da-atualizacao.spec.ts` 45/46 na rodada completa e, depois de trocar no `inteiroNaFaixa` o `ratio: 1` (a aba
de 46 px tinha 45 à vista, 0,978 = 45/46: 1 px VERTICAL do sublinhado sobre a borda; a contenção horizontal continua
medida) por "à vista", o caso das abas 2/2 (8 novos: abas por arrastar/seta/roda/teclado, cabeçalho alinhado, atalhos de
dia, refeições; 390 e 1280); teste-guarda das duas rotas
da Revisão nas 5 resoluções 10/10; regressão das abas em outras telas (`abas-alcance`, `abas-foco`, `abas-painel`,
`aluno-layout-historico`, `contratos`, `dieta-opcoes-em-abas`) 101/101, com o `abas-alcance` (spec existente, fora do
painel) ajustado à pista nova: a seta, não mais a faixa de 28 px com `pointer-events: none`; a intenção ("há pista só do lado
escondido") é a mesma; `financeiro.spec.ts` (abas em ativação manual) 90/90.

### Passos dos ajustes
- [x] A. Regra pura e jest (`rolagemHorizontal.test.ts`, `prescritoDaAtualizacao.test.ts`) — commit/run: —
- [x] B. `ui/FaixaRolavel` com jest (setas só do lado escondido, web e nativo; arrastar vs clicar) e `ui/Abas` sobre ela — commit/run: —
- [x] C. Painel: cabeçalho, blocos, atalhos de refeição — commit/run: —
- [x] D. e2e `revisao-da-atualizacao.spec.ts` (+8 casos em 390 e 1280) e teste-guarda nas 5 resoluções — commit/run: — (local, 11/12)

### O que ficou para trás (ajustes)
- Nada foi visto renderizado a olho (capturas dispensadas): o esmaecido da seta nos temas escuro, areia e contraste alto, a quebra do cabeçalho da refeição com nome longo e macros em 320 px e o selo da versão com título longo (quebra em duas linhas e fica mais alto que o botão) só foram medidos pelo e2e onde há caso.
- Teste-guarda completo (642 casos) não rodou: só as rotas da Revisão. A `FaixaRolavel` não muda o layout das abas (as setas são sobrepostas), mas as outras ~35 telas com `ui/Abas` só foram conferidas pelos 7 specs acima.
- Na web de toque (PWA do aluno com abas que transbordam) as setas também aparecem e recebem o toque na ponta; não foi testado em toque.
- No nativo, a faixa é o `ScrollView` com o esmaecido (sem setas nem roda); os atalhos de dia e de refeição seguem só na web.

## Ajuste de 11/12 (fim da tarde): expandir/recolher como ícone
Pedido do Gustavo (só visual, comportamento igual): o botão de texto "Expandir todos / Recolher todos" roubava a linha dos
atalhos (no apoio de 400 o "Sáb" cortava e o "Dom" sumia). Base `origin/main` adc7277a, worktree `prescricao-botao-icone`.

- `AtalhosDosBlocos` (`treinador/revisao/BlocosDoPrescrito.tsx`, o mesmo para dias e refeições): o botão vira `IconeBotao`
  (alvo de 44, a altura dos atalhos, cor `textoSuave`), `ChevronsUpDown` com algum bloco fechado ("Expandir todos/todas") e
  `ChevronsDownUp` com todos abertos ("Recolher todos/todas"), o par que os editores de dieta e de questionário já usam. O
  texto vai para a dica (`title`) e o nome acessível segue o de antes ("Recolher todos os dias", "Expandir todas as refeições").
- Fio vertical (`Divisor`, 1 × 24, `divisor`) entre a faixa e o ícone, encostado no alvo dele; os dois ficam fora da
  `FaixaRolavel`, sempre à vista. Vão de 4 entre faixa e fio (a rolagem passa 4 px da faixa pelo anel de foco).
- Larguras: sete atalhos de 44 + fio + ícone pedem 357 px. Cabem sem rolar no apoio de 400 (1920 e 2560, conteúdo de 358) e no
  de 440 (3440). No apoio de 360 (1280 e 1366, conteúdo de 318) e no celular não cabem sem baixar o alvo de 44: a faixa segue
  rolando, com o ícone fora dela. `ui/FaixaRolavel` e a regra `dominio/rolagemHorizontal` não mudaram.
- Testes: jest `BlocosDoPrescrito.test.tsx` (estado misto → "Expandir todos"); e2e `revisao-da-atualizacao.spec.ts`: o caso dos
  atalhos (390 e 1280) confere a altura, a dica, o ícone fora da faixa e à vista depois de rolar; caso novo em 1920, 2560 e
  3440 confere os sete dias e as seis refeições sem rolar e o ícone alternando o nome.
- Evidência (local, 11/12, sem commit): tsc e eslint dos tocados limpos; jest `BlocosDoPrescrito.test.tsx` 3/3; e2e
  `revisao-da-atualizacao.spec.ts` 47/51 na bateria (falharam os 3 casos novos, com a faixa abaixo da dobra em 900 px de
  altura, corrigido com `scrollIntoViewIfNeeded`, e uma vez o teclado das abas em 1280); depois da correção, os 11 casos de
  atalhos, abas, selos, refeições e ícone juntos 11/11; teste-guarda das rotas da Revisão nas 5 resoluções 10/10.
- O teclado das abas ("as abas não cabem…") falhava às vezes com a máquina carregada, na base (adc7277a) também: 4/12 na base
  e 8/12 com a mudança, lado a lado. Causa: o Radix move o foco num `setTimeout` e a tecla seguinte chegava antes. O spec
  agora aperta uma tecla por vez e confere o foco em cada aba (mesmo percurso, mais estrito): 12/12 repetido.
  Capturas conferidas a olho (claro, escuro e areia em 1920; 390 e 1280), fora do repositório.
