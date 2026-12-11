# Lembretes de cobrança: reorganizar a tela (11/12)

Situação: Em andamento · Onde: branch front/lembretes-de-cobranca (base origin/main 66e047e3) · Atualizado: 11/12/2026

## Objetivo
Configurações › Financeiro › "Lembretes de cobrança" (e a aba Lembretes da tela Financeiro, a mesma peça) sem estados
contraditórios e com cada ajuste num lugar só. Só visual e organização: regras de envio, atraso e pausa, texto dos e-mails
e valores gravados não mudam.

## Decisões
| # | Decisão | Valor | Quem decidiu |
| --- | --- | --- | --- |
| D1 | Linha 1, largura toda: cartão "Lembretes por e-mail" com selo ("Ligados" verde / "Desligados" neutro) e interruptor geral no cabeçalho; corpo em 3 colunas, uma por momento (interruptor, dias, prévia) | pedido literal | Gustavo |
| D2 | Geral desligado: colunas apagadas e desabilitadas; o momento ligado diz "Ligado quando ativar", nunca "Ligado" (`estadoDoMomento`, `dominio/telaDosLembretes`) | pedido literal | Gustavo |
| D3 | O 0 ("não manda") sai da lista de dias: o seletor vai de 1 ao máximo e o interruptor do momento grava o 0 de sempre | um lugar por ajuste | executor-front |
| D4 | Linha 2: aviso e pausa em dois cartões lado a lado, com a mesma altura; "Como funciona" (`ui/SecaoRecolhivel`) guarda o texto completo da pausa | pedido literal | Gustavo |
| D5 | Linha 3: "Quem recebe e por onde" na largura toda, itens em 4, 2 ou 1 coluna (`dominio/colunasDosLembretes`) | pedido literal | Gustavo |
| D6 | O resumo "Lembretes 3 dias antes…" fica só com os lembretes ligados (é o `pronta` do teste-guarda); desligado, a mesma linha diz o porquê | pedido | Gustavo / executor-front |
| D7 | O motivo sem permissão aparece uma vez, no topo do cartão de lembretes (antes, também no cartão Atraso); os interruptores do atraso levam o motivo no `accessibilityHint` | — | executor-front |
| D8 | Desabilitado no cinza único (`ui/desabilitado`), sem opacity: o `Switch` compartilhado ganhou o visual de desabilitado (trilho `superficie3`, borda `borda`, botão `textoSuave`; vale para todo interruptor desabilitado do app) e a prévia que não sai fica em `superficie3`/`textoSuave` com `aria-disabled`; o estado vai em texto no selo. O seletor mostra "3 dias antes" / "1 dia depois" (rótulo "Quando mandar") | coordenador | executor-front |
| D9 | As colunas saem da largura da área da `Tela` (já medida quando os dados chegam; aba invisível até a medida), por `lembretes/ColunasIguais`, e não pela `ui/Grade`, que mede depois da 1ª pintura e fazia a aba nascer empilhada e saltar; mínimo de 196 px por momento, para os três ficarem lado a lado em Configurações a 1280 (corpo do cartão ~650) | — | executor-front |

## Passos
- [x] 1. Regras puras (`estadoDoMomento`, `quandoSai`, dias de 1 ao máximo, colunas) com jest — commit/run: —
- [x] 2. Tela: `AbaLembretes`, `lembretes/MomentosDosLembretes` (novo), `CartaoDoAtraso` (dois cartões), `QuemRecebe`, `PreviaDoEmail` (só o e-mail); sai `LinhaDoTempoClicavel` — commit/run: —
- [x] 3. Specs adaptadas (colunas no lugar dos pontos e do "No dia do vencimento") e teste-guarda sem faixa vazia nas 5 resoluções, sem a exceção de 1366 da linha do tempo — e2e local na porta 8481, sem commit

## Ajuste de 11/12 (fim da tarde): colunas alinhadas
Pedido literal do Gustavo (só visual): as três colunas do mesmo tamanho, com as mesmas 4 linhas na mesma altura. Branch
front/lembretes-colunas-alinhadas, base origin/main c638f59e, sem commit.
- Linhas compartilhadas (título + interruptor; "Quando mandar"; "Prévia do e-mail · …" + selo; o e-mail): `useLinhasIguais`
  em `lembretes/MomentosDosLembretes` mede o conteúdo de cada linha em cada coluna (`onLayout`) e todas reservam a altura da
  maior, conteúdo no topo (o StyleSheet do RN web não tem `subgrid`). Mede por dentro da reserva, para a linha voltar a
  encolher quando a coluna alarga; em uma coluna (celular) não reserva nada. Os e-mails já esticavam até a base: agora
  começam e terminam juntos, com a mesma altura.
- "No dia" ganhou o campo de leitura "Quando mandar: No dia do vencimento" (`ui/EscolhaSuspensa` desabilitada, mesmo
  tamanho e estilo, valor em até 2 linhas). Na coluna estreita de Configurações (1280; 1366 só com texto Extra) o valor quebra em 2 linhas e as
  caixas de "Antes" e "Depois" pegam a altura dela (`CampoDeDias.alturaMinima`).
- Corte do valor do "Quando mandar": não reproduzido no Chromium (1280/1366/2560, Financeiro e Configurações, escala 1;
  1,25; 1,5; texto Padrão e Extra): valor 21 px dentro da caixa de 52 sem estouro. A `ui/EscolhaSuspensa` (≈50 usos) não
  foi mexida sem causa reproduzida; o e2e novo guarda o valor dentro da caixa (altura e largura).
- Cartão "Avisar-me quando um aluno atrasar": conteúdo no topo; a altura é a da pausa (que tem "Como funciona"), sobra
  ~60 px embaixo, dentro do teste-guarda sem faixa vazia.
- e2e: `financeiro-lembretes-layout.spec.ts` ("as três colunas com as mesmas linhas alinhadas…", Financeiro 1366 e 2560 e
  Configurações 1280).
- Evidência (local, porta 8731, sem commit): tsc e eslint dos tocados ok; jest relacionado 16/16; layout dos lembretes 15/15
  (390 a 3440 e o teste novo); specs com "Lembretes|Quando mandar" 279/282 (3 do `financeiro.spec` de pagamento caíram
  por tempo com a máquina carregada e passaram sozinhas); teste-guarda sem faixa vazia nas 5 resoluções, Financeiro e
  Configurações, 10/10.

## Fora do escopo
- (Ajuda, PDFs dos guias e `docs/design-e-front.md` atualizados na revisão do coordenador, 11/12.)

## O que ficou para trás
- Tema areia e nativo não conferidos; scripts de marketing editados, não executados.
