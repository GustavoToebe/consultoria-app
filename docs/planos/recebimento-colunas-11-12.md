# Recebimento: colunas até a base (InfinitePay e Formas de recebimento)

Situação: Em andamento (código e verificações locais prontos; sem commit) · Onde: branch `front/recebimento-colunas` (base `origin/main` c638f59e) · Atualizado: 11/12/2026

## Objetivo
Na aba Financeiro › Recebimento, nas três colunas (formas | integrações | "O que o aluno vê"), nenhuma coluna deixa faixa vazia
embaixo: o cartão da InfinitePay vai até a base com conteúdo útil (selo de estado, passos numerados, "Como funciona") e as
formas de recebimento dividem a sobra entre as linhas, com o resumo "Ligadas agora" no rodapé. Nenhuma regra, campo ou valor
salvo muda.

## Pedido (Gustavo, 11/12, fim da tarde; literal no scratchpad da sessão, resumido aqui)
- **Parte A:** o cartão da InfinitePay ocupa a altura toda da coluna e termina com as laterais; o estado vira selo à direita
  ("Ainda não configurado" âmbar / "Configurado" verde); configuração em passos numerados (1 · InfiniteTag com o destaque,
  2 · API Key (opcional) com a frase da chave embaixo do campo, 3 · Parcelamento no cartão com "Precisa da chave de API para
  valer"); "Como funciona" no fim, no mesmo componente de lista com ícones do "Quem recebe e por onde" dos Lembretes (extraído
  para `ui/` se ainda não for reutilizável), em 2 ou 4 colunas, só com textos que já existiam; conferir a API Key sem
  `type=password`; claro, escuro e areia; teste-guarda "sem faixa vazia" verde nas 5 resoluções.
- **Parte B:** o cartão das formas estica até a base; rodapé "Ligadas agora: [..] [Manual]" com selos clicáveis que rolam até
  a linha; a sobra dividida igualmente entre as formas, conteúdo centralizado, interruptores e "Sempre ligado" na mesma coluna;
  as três colunas terminam juntas e "O que o aluno vê" também estica, com o texto do rodapé encostado na base.

## Decisões
| # | Decisão | Valor | Quem decidiu |
| --- | --- | --- | --- |
| D1 | Peça extraída | `ui/ListaComIcones` (`itens: readonly { icone: LucideIcon; texto: ReactNode }[]`, `colunas?: 1 \| 2 \| 4`, padrão 1); o vão é `espaco(3)`, o mesmo `VAO_DAS_COLUNAS` dos Lembretes. `texto` é `ReactNode` (aceita string) por causa do link "Cobranças" do "Quem recebe" | nome e API: coordenador; tipo do texto: executor-front |
| D2 | Colunas do "Como funciona" | a régua do "Quem recebe" (`colunasDeQuemRecebe`) sobre a largura medida do corpo do cartão: 4 em 2560/1366 (coluna única), 2 em 1920, 1 no celular | executor-front |
| D3 | Textos do "Como funciona" | a descrição de baixo do título (`TEXTO_RECEBIMENTO_ONLINE`) e o "Enquanto isso…" do não configurado, reorganizados nas 4 frases do pedido; a descrição saiu do título e o "Informe a sua InfiniteTag…" ficou sem a segunda frase. As 4 frases aparecem sempre (configurado ou não), como o pedido lista | Gustavo (frases); executor-front (sempre) |
| D4 | Passos | título do passo = nome do campo (o rótulo do campo fica só para o leitor de tela, `rotuloOculto` + `accessibilityLabel` igual: os e2e por rótulo continuam valendo); número num círculo neutro (desenho do `PassosDaInscricao`, sem a cor da marca); título em h4 | executor-front |
| D5 | Arranjo dos passos | a mesma árvore nos três arranjos da InfinitePay: 1 coluna = empilhados; 2 = passos 1+2 numa raia e 3 na outra (a estrutura de hoje); 3 = uma raia por passo | executor-front |
| D6 | "Você" sem a chave | já ficava desabilitado com o motivo à vista (`Escolha`): mantido, sem regra nova | Gustavo |
| D7 | API Key | já não era `type=password` (`ui/CampoDeChave`: texto com `-webkit-text-security` na web e `secureTextEntry` só fora dela): nada mudou | conferido |
| D8 | "Como funciona" e notas da prévia | encostados na base (`marginTop: 'auto'`); com uma coluna lateral mais alta (formas com o Pix aberto) a sobra fica entre os passos e o "Como funciona", fora de campo e moldura | executor-front |
| D9 | Sobra das formas | `GrupoDeOpcoes preencher`: cada linha ganha a mesma parte da sobra (`flexGrow: 1` sobre a altura do conteúdo) e o conteúdo fica no meio; sem sobra (coluna única), nada muda | Gustavo (regra); executor-front (como) |
| D10 | "Ligadas agora" | o que está ligado NA TELA (salvo ou não), com o mesmo "Falta a ..." das linhas em âmbar e o resto em selo neutro em pílula; o Manual sempre. Clicar rola pela `useRolagem` da `Tela` (web e celular; a linha se registra por `LinhaDeOpcao alvo`, como o `AlvoDeRolagem`) e, na web, leva o foco à linha (`id` + `tabIndex=-1`). Os selos quebram linha no celular (`flexShrink` na fila). Só no formulário: na leitura (sem `FINANCEIRO_ALTERAR`) cada linha já diz "Ligado"/"Desligado" | executor-front |
| D11 | 1366 px | a aba é coluna única abaixo da faixa larga (régua `arranjoDoRecebimento`, sem mudança): o e2e de B confere ali o empilhamento na mesma largura; as três colunas lado a lado são conferidas em 1920 e 2560 | executor-front |
| D12 | Notas da prévia (revisão de 30/11) | a asserção "notas a menos de 150 px da moldura" virou "notas encostadas na base do cartão", por B.4 (pedido novo do Gustavo), não para passar | Gustavo |

## Passos
- [x] A1. `ui/ListaComIcones` + jest; "Quem recebe e por onde" passa a usá-la (troca mínima, sem tocar `MomentosDosLembretes`/`ColunasIguais`) — commit: —
- [x] A2. Cartão da InfinitePay: selo, passos, "Como funciona", base — commit: —
- [x] A3. e2e `financeiro-recebimento-infinitepay.spec.ts` (1366, 2560, 390; 1920 e 2560 em claro, escuro e areia) — commit: —
- [x] B1. Formas: `GrupoDeOpcoes preencher`, "Ligadas agora", linhas com `alvo` de rolagem; prévia com as notas na base — commit: —
- [x] B2. e2e `financeiro-recebimento-formas-colunas.spec.ts` (1366, 2560, 390) — commit: —
- [ ] Commit e push: sessão principal.

## Evidência (11/12/2026, árvore local sem commit sobre c638f59e; export `--clear` na porta 8741, `workers=2`)
- `npx tsc --noEmit -p .` limpo; `eslint` dos 11 arquivos tocados limpo.
- jest `src/treinador` + `src/ui`: 162 de 166 suítes, 5157 de 5164 testes; as 4 que falharam (`InadimplentesPorAluno`, `TelaLayouts`,
  `CartaoPlanos.guarda`, `CartaoPlanos.modo`) não importam nada daqui e passaram sozinhas (30 de 30): tempo sob carga.
- e2e novos: `financeiro-recebimento-infinitepay.spec.ts` e `financeiro-recebimento-formas-colunas.spec.ts` (inclui o caso de 390 px
  dos selos quebrando linha, que falhou antes da correção: 412 > 374): 23 de 23 (um timeout de carga em 1920 AREIA passou sozinho).
- e2e existentes (`financeiro-lembretes-e-recebimento`, `financeiro-lembretes-layout`, `larguras-ajustes-cadastro-lembretes`,
  `financeiro-kiwify`, `overtraining-pay-treinador`, `financeiro.spec -g recebimento`): verdes no build anterior ao `flexShrink` da
  fila de selos (mudança só de estilo nessa fila); dois casos falharam na bateria por tempo/área de transferência (jornada Overtraining
  Pay em 390, "Pagar" do aluno) e passaram sozinhos. `financeiro-formas-de-recebimento` e `telas-painel-configuracoes-previa-07-12`
  rodaram de novo no build final: 40 de 40.
- Teste-guarda `sem-faixa-vazia` (Financeiro · Recebimento e Lembretes, Config · Recebimento online, Lembretes de cobrança e
  Homologação) em 1280, 1366, 1920, 2560 e 3440: verde (os de Recebimento de novo no build final: 10 de 10).
- Capturas fora do repositório (scratchpad da sessão): 1366, 1920 (claro, escuro, areia), 2560 e 390.
- Vale enquanto `InfinitePayConfiguracao`, `CartaoFormasDeRecebimento`, `PreviaDoRecebimento`, `AjustesDaAba`, `ColunasDoRecebimento`
  e `dominio/recebimento.ts` não mudarem; mudou, rode de novo os dois specs novos e o guarda.

## Fora do escopo
- `TEXTO_RECEBIMENTO_ONLINE` (`dominio/financeiro.ts`) ficou sem uso em tela (só no teste "nenhum texto fala em boleto"); não
  foi apagado para não tocar `dominio/financeiro.ts` nesta onda.
- A régua de colunas da aba (1366 continua coluna única).

## O que ficou para trás
- Contraste alto não foi capturado (só claro, escuro e areia); as peças usadas (`Selo`, `Cartao`, `Escolha`) já estão nos testes de contraste.
