# Ajuda sem faixa vazia e sem repetição (11/12)

Situação: Em andamento · Onde: branch front/ajuda-sem-faixa (worktree `ajuda-tela`, base origin/main c638f59e, sem commit) · Atualizado: 11/12/2026

## Objetivo
Na tela Ajuda, acabar com a faixa vazia embaixo das colunas laterais e com a lista "Assuntos" da esquerda que repetia a
grade do meio na página inicial. Nenhum texto, tópico, pergunta ou link muda.

Pedido do Gustavo (11/12, fim da tarde), resumido:
1. Página inicial sem a lista da esquerda: centro largo (busca + PDF, "Começar a usar", grade "Assuntos" na largura
   liberada) e, à direita, "Perguntas frequentes" na altura da área, terminando junto com o centro.
2. Com um assunto aberto: índice à esquerda com o atual marcado, o artigo e as perguntas à direita (como antes).
3. Colunas laterais na altura disponível (do cabeçalho à base da janela), rolando por dentro só se passar disso; sem faixa
   vazia; com conteúdo menor, terminam junto com o centro.
4. Barras de rolagem internas finas, nas cores do tema, respeitando "Barras de rolagem escuras".
5. Perguntas frequentes com a seta alinhada à direita na mesma coluna; título longo quebra linha com a seta fixa.
6. Claro, escuro e areia; tokens; teste-guarda "sem faixa vazia" verde em 1280, 1366, 1920, 2560 e 3440 na página
   inicial e com um assunto aberto.

## Decisões
| # | Decisão | Valor | Quem decidiu |
| --- | --- | --- | --- |
| 1 | Índice da esquerda | Só com um assunto aberto (`comIndice = lateral && !!artigo`); "Começar a usar" fica no índice como caminho de volta. No celular, o seletor "Assunto" continua igual. | Gustavo (pedido); executor-front (detalhe) |
| 2 | "Linha sem buraco" na grade | Lida como: cada linha da grade encosta nas duas bordas da coluna, células de largura igual (auto-fill de 240 px já existente). A última linha incompleta fica como está: completar sempre exigiria esticar células (fere "mesma largura"). | executor-front |
| 3 | Altura das laterais | Cartão (`ui/Cartao`, a mesma superfície do "Nesta página") com altura = da posição dele até 16 px acima da base da janela (`useTetoNaJanela`, agora exportado de `ui/IndiceDeSecoes`, relido ao rolar), limitada à altura da coluna principal (piso de 400 para a busca sem resultado). Gruda ao rolar; título fixo, só a lista rola. Sem superfície, uma coluna curta (14 perguntas fechadas em 3440×1440) continuava mostrando a faixa vazia embaixo. | executor-front |
| 4 | Barras internas | Regra em `app/global.css` restrita a `[data-rolagem-fina]` (a lista de cada coluna lateral): `::-webkit-scrollbar` de 8 px, sem botões de seta, polegar `var(--color-input)` (= `bordaCampo`, 3:1, a variável que o tema atualiza em tempo de execução) e trilho transparente; `data-rolagem-fina="clara"` (tema escuro com "Barras de rolagem escuras" desligada, a mesma condição do `color-scheme` do `_layout`): polegar `textoSuave` sobre trilho `texto`. Firefox: `scrollbar-width: thin` + `scrollbar-color` dentro de `@supports not selector(::-webkit-scrollbar)`. A primeira tentativa (`scrollbar-width/color` no estilo) deixava as setinhas do Windows no Chromium (captura), por isso a troca. | executor-front |
| 5 | Seta das perguntas | Variante nomeada `seta="na-borda"` em `ui/SecaoRecolhivel` (padrão `junto`, sem mudança nas outras 14 telas que usam a peça). | executor-front |
| 6 | Teste-guarda | Entrada nova "Ajuda · Assunto aberto" (`?secao=financeiro`, 41 tópicos) em `e2e/sem-faixa-vazia/rotas-a.ts`. | Gustavo (pedido) |
| 7 | Guarda com assunto aberto | Exceção "texto corrido de leitura (teto de ~760 px do docs/design-e-front.md)" na entrada, no formato dos Termos (`excecao` + `soASobra`: nada vaza para o lado continua medido). | Gustavo, 11/12 ("s") |
| 8 | Célula da grade | `colunasDosAssuntos` conta com `largura - 1` (o 1 px que a `ui/Grade` desconta); teste unitário 493 → 2 e 492 → 1; o e2e conta com o mesmo `- 1`. | Gustavo, 11/12 ("s") |

## Passos
- [x] 1. Tela: `TelaAjuda`, `NavegacaoDaAjuda` (`useColunaLateral`), `ColunaDasPerguntas`, `ui/SecaoRecolhivel` (variante), `ui/IndiceDeSecoes` (export), `app/global.css` (barra fina em `[data-rolagem-fina]`) — commit: —
- [x] 2. e2e: specs da Ajuda adaptados (cliques no índice da página inicial passam à grade, mesmo destino) e casos novos do pedido; guarda com o assunto aberto — commit: —
- [x] 3. Guarda com o assunto aberto (exceção) e o e2e "3440 preenchem" (correção de 1 px) — decisões 7 e 8 — commit: —

## Evidência
Rodada local de 11/12 (estado sem commit sobre c638f59e), `expo export --clear` na porta 8781, Chromium 1243 do Playwright
(o 1248 indicado não existe na máquina), TEMP próprio no scratch, workers=2.
- `tsc --noEmit` limpo; `eslint` dos tocados limpo; jest relacionado (ui/IndiceDeSecoes, ui/SecaoRecolhivel, src/ajuda, dominio/colunasDaAjuda): 8 suítes, 62 testes verdes.
- e2e (`ajuda.spec`, `ajuda-do-cabecalho`, `tela-larga-equipe-ajuda-ajustes`, `sem-faixa-vazia` filtrado): 182 passaram, 7 falharam, 15 pulados.
  - Verdes do pedido: "pedido 11/12" em 1280 e 1920 (página inicial sem índice e grade na largura; assunto aberto com índice marcado; laterais até a base da janela no topo e depois de rolar), 1920 recolhido (perguntas na altura da área, abre/fecha, setas na mesma posição ±2 px, título longo em duas linhas), tema escuro (barra `tema`/`clara` pela preferência), 390; busca (o teste de 1280 de sempre); guarda "Ajuda" (página inicial) nas 5 resoluções, menu aberto e recolhido; "Novidades · Janela de entrada" nas 5; os dois testes de meta do guarda.
  - Vermelhos: "Ajuda · Assunto aberto" em 1280, 1920, 2560 e 3440 (1366 verde); "treinador em 3440: assuntos preenchem" (célula de 239,9 px); "Alunos · Por atraso" 2560 e 3440 (fora do escopo: tela não tocada).
- Capturas (fora do git, scratch da sessão): `olhar-antes/` (antes), `olhar-final/` (depois: 1280, 1366, 1920, 2560, 3440, 390; claro, escuro, areia; barra em claro, areia, escuro e escuro com a preferência desligada, sem `--hide-scrollbars`).

## Fora do escopo
- Tutorial passo a passo e o cartão/botão "Começar o tutorial" (outra sessão, em paralelo).
- Conteúdo (`app/src/ajuda/conteudo.ts`, guias): intocado.

## O que ficou para trás
- Guarda com assunto aberto e célula de 239,9 px: resolvidos pelas decisões 7 e 8 (11/12).
- 6.4: contraste alto não conferido (claro, escuro e areia sim).
