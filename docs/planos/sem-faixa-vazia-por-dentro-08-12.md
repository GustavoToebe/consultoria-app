# Sem faixa vazia POR DENTRO das telas (ultrawide 2560 e 3440)

Situação: Concluída, em revisão (PR) · Onde: branch `front/sem-faixa-por-dentro` (base `claude/wonderful-meitner-vc1vm6`) · Atualizado: 08/12/2026

Este arquivo é também o **roteiro de continuação**: outra sessão consegue seguir só com ele (seção "Como continuar").

## Objetivo
Quem usa monitor ultrawide (29" 2560×1080 e 34" 3440×1440) via telas com faixas vazias no meio ou embaixo de só algumas colunas, mesmo depois da frente de 07/12 ([sem-faixa-vazia.md](sem-faixa-vazia.md)). O espaço extra tem de virar algo útil (mais colunas, coisas lado a lado), e um teste tem de impedir que o problema volte.

## Por que o problema voltava (a causa)
O teste-guarda de 07/12 (`app/e2e/sem-faixa-vazia.spec.ts`, medida `medirSobra`) só media **a distância do conteúdo às duas bordas** da área. Um botão do cabeçalho na borda direita já "ocupava" a largura, e passavam:
- coluna larga com o conteúdo estreito no meio (a prévia do editor de questionário: coluna de ~1250 px, conteúdo de 720);
- feed ou formulário com largura travada e o resto da tela vazio (Mural: 720 + 340 e ~2000 px vazios em 3440);
- cartão curto numa coluna, com o vazio do tamanho da tela embaixo dele (Vitrine);
- estado que só aparece depois de um clique e não tinha rota no teste (Ficha › "Editar dados").

Com a medida nova (abaixo), **38 das 113 rotas** reprovaram em 1920, 2560 ou 3440 (levantamento de 08/12, menu aberto).

## A medida nova (o que o teste passou a exigir)
`app/e2e/sem-faixa-vazia/faixas.ts` (`medirFaixasInternas`), chamada pelo mesmo spec em toda rota, nas 5 resoluções, com o menu aberto e recolhido:
- a área visível vira uma grade de células de 8 px; cada texto, campo, imagem e caixa com borda ou fundo marca as células que cobre;
- caixa **alta** (metade da altura visível ou mais) não marca nada: é superfície (coluna, cartão comprido, tabela) e o que conta é o que há dentro;
- **faixa** = retângulo sem nada com **96 px ou mais de largura** e **60% ou mais da altura visível**;
- vazio que pega 80% da largura da área é "a página acabou" (lista curta) e não reprova;
- rota com faixa que é decisão de produto declara `faixaAceita: '<motivo>'` na entrada dela (`app/e2e/sem-faixa-vazia/rotas-*.ts`); sem isso, reprova.

Limite conhecido: o teste abre cada tela no estado inicial. Estado que só aparece depois de um clique precisa de **entrada própria** (ex.: `Ficha · Dados (editando)`, `?aba=ficha&editar=1`).

## Decisões
| # | Decisão | Valor | Quem decidiu |
| --- | --- | --- | --- |
| D1 | O guarda ganha a segunda medida (faixa interna de 96 px × 60% da altura visível) e ela vale para toda rota do painel | pedido de 08/12 ("corrigir permanentemente") | Gustavo (pedido) / Claude (medida) |
| D2 | Referência de organização: a Central (conteúdo fluido na largura toda, cartões em grade com colunas por faixa de largura, cartões da mesma linha com a mesma altura, teto só em texto e campo isolado) | "na central está tudo bem organizado" | Gustavo |
| D3 | Prévia do editor de questionário para em 720 px (a largura do conteúdo dela); o que passa vai para o formulário, que põe as perguntas da seção em 2 ou 3 colunas (mínimo de 560 cada) | sessão | Claude |
| D4 | Ficha › Editar dados com a aba em três colunas (2560 e 3440): os cinco cartões em linhas da mesma altura (3 + 2, ou os 5 numa linha a partir de 2496 px de aba); em 1280 e 1920 nada muda | print do Gustavo de 08/12 | Claude |
| D5 | Início: NÃO esticar os cartões para as colunas terminarem juntas (testado e desfeito: quebrava "Aniversários sem caixa vazia embaixo" e mudava os monitores comuns) | sessão | Claude |
| D7 | Início em tela alta e larga (3440×1440): os blocos passam a mostrar listas com nomes quando sobra altura (quem está para revisar, sem registro, a renovar, quem deve). Muda a regra "blocos só mostram contagens"; a implementar | "aceito a sua recomendação", 08/12 | Gustavo |
| D6 | Não mexer em 1280, 1366 e celular além do necessário: a maioria dos usuários está neles e "até ficam bons" | mensagem de 08/12 | Gustavo |

## Passos
- [x] 1. Segunda medida no guarda (`faixas.ts`, `faixaAceita`, capturas com `SEM_FAIXA_FOTOS`, tabela) — commit: afefcb4
- [x] 2. Editor de questionário (Atualização, Anamnese, Inscrição): prévia em até 720 e perguntas em colunas — commit: ver `git log`
- [x] 3. Ficha › Editar dados em linhas de cartões na tela larga; entrada `Ficha · Dados (editando)` no guarda — commit: ver `git log`
- [x] 4. Planejamento › Inscrição: campos fixos em colunas (`dominio/grade.colunasDe`) — commit: ver `git log`
- [x] 5. Demais telas reprovadas: grupos A a D aplicados, terminados e conferidos — commits: 26723ef8 (A), bdfc5b38 (B), 4aa1a2f6 (C), 31b9f8a8 (D), d9cb8376 (Ficha restrita e spec da edição)
- [x] 6. Início em tela alta e larga: listas dentro dos blocos (D7) — commit: e1644488
- [x] 7. Guarda completo verde nas 5 resoluções × 2 menus (ou exceção com motivo) e AGENTS.md / `docs/design-e-front.md` 4.19 com a regra da faixa interna — commits: c4324e88 (guarda), fe20cee1 (docs e últimas rotas). Evidência: guarda completo 570 de 582 na 1ª rodada; as 12 reprovadas corrigidas e 80 de 80 na rodada das rotas tocadas

## Como continuar (roteiro para outra sessão)
Tudo roda em `app/`. Node 24, `npm ci` feito. **Nunca** `playwright install`; use `PW_CHROMIUM=/opt/pw-browsers/chromium` na nuvem.

```bash
cd app
# 1) exportar a web (2 a 6 min) e servir; reexporte depois de cada rodada de edições (o servidor lê do disco)
npx expo export --platform web --output-dir dist-e2e-8100 > /dev/null 2>&1
node e2e/servidor.mjs dist-e2e-8100 8100 &
# 2) guarda só das rotas em que está mexendo, com captura das reprovadas (SEM_FAIXA_FOTOS_TODAS=1 captura todas)
E2E_PORTA=8100 PW_CHROMIUM=/opt/pw-browsers/chromium SEM_FAIXA_SAIDA=/tmp/g.jsonl SEM_FAIXA_FOTOS=/tmp/fotos \
  npx playwright test e2e/sem-faixa-vazia.spec.ts -g "(Vitrine|Contratos)" --workers=2
# 3) tabela das sobras e a lista das faixas internas
node e2e/sem-faixa-vazia/tabela.mjs /tmp/g.jsonl
```
A falha diz onde está a faixa: `faixa vazia de 448 × 1128 px a 0 px da esquerda da área`. Abra a captura (PNG) e confira com os olhos antes e depois: a medida passar não basta, a tela tem de ficar organizada.

Para cada tela, na ordem de preferência (o que funcionou nesta frente):
1. **Lista ou grade de itens parecidos ganha colunas** pela largura medida: `ui/Grade` (com `colunas={colunasDe(minimo, vao, maximo)}` de `dominio/grade.ts`), `ui/Alvenaria`, `treinador/ListaEmColunas`. Linha "nome à esquerda, controle longe à direita" vira item compacto em colunas.
2. **O que está em abas ou uma coisa embaixo da outra passa a ficar lado a lado** quando cabe (duas listas, lista + detalhe, formulário + prévia).
3. **Coluna nunca mais larga que o conteúdo dela consegue ocupar**: se o conteúdo tem largura natural máxima (prévia de celular 720, texto de leitura 760), a coluna para nela e o resto vai para a vizinha (`dominio/colunasDoQuestionario.ts` é o exemplo).
4. **Cartão curto ao lado de conteúdo alto**: vira faixa no topo ou entra na grade, em vez de deixar o vazio embaixo.
5. **Formulário em cartão largo**: cartões lado a lado com a mesma altura por linha e campos ocupando o cartão (`treinador/FormAluno.tsx`, prop `arranjo`, é o exemplo; a árvore é a mesma em todo arranjo, só o estilo muda, para não remontar campo com foco).

Proibido: `maxWidth` que deixe sobra, bloco centralizado com faixa dos lados, esticar caixa vazia só para a medida passar, mudar regra, API, texto ou permissão. Regra que decide colunas mora em `app/src/dominio/` com teste jest. Medir pela área (`ui/useFaixaDeLargura`, `useFaixaDaTela()`), nunca pela janela.

Antes de entregar cada tela: guarda da rota nas 5 resoluções, `npm run typecheck`, `npm run lint`, `npx jest <arquivos tocados>` e as specs e2e antigas da tela (`grep -l` em `app/e2e/` pelo nome da tela). Spec antiga que mede o desenho velho é atualizada junto.

Cuidados aprendidos nesta frente:
- A máquina da sessão tem 4 núcleos: com vários agentes exportando e testando ao mesmo tempo a carga passou de 40 e tudo ficou lento e com falha falsa de tempo. No máximo 2 frentes pesadas juntas.
- `ui/Grade` usa a chave do filho na célula (08/12): item que muda de lugar não remonta.
- No Início, bloco que troca de coluna é remontado; mexer em como a altura é medida faz os blocos embaralharem por segundos. Não mexer sem necessidade.

## Telas e situação (fim de 08/12, sessão de integração)
Seis frentes em paralelo, cada uma num worktree, juntas em `front/sem-faixa-por-dentro` com a `main` de 08/12 (ed79270c).

| Frente | O que mudou | Guarda |
| --- | --- | --- |
| A: Mural, Vitrine, Agenda | Mural: Avisos e Alunos lado a lado a partir de 1284 px de área (o seletor "Publicações" some ali; dois GET do mural), feed até 800 e destaques em coluna; Vitrine: "Página pública" vira faixa no topo a partir de 1920 (1280 e 1366 como antes); Agenda: meses do Ano dividem a linha, 1 a 3 mini meses na lateral pela altura | 7 rotas, 70/70 |
| B: Tags e Configurações | Tags em itens compactos em colunas; Aviso (`dominio/arranjoDoAviso`), Marca e Contato (`dominio/arranjoDaMarca`), Padrões e Regras de atenção sem coluna fixa; `colunasComPrevia` saiu | 9 rotas, 90/90 |
| C: Financeiro, Contratos, WhatsApp | Recebimento abre colunas só nas três colunas (D6); Visão geral 3:1; Contratos em até 3 colunas; WhatsApp e Contratos com cartões da mesma linha na mesma altura (D2) | 10 rotas; Lembretes aceita só 1366 recolhido |
| D: Documentos, Importação, Mobilidade, Termos | Galeria sem teto; Personalizar com o painel em duas colunas; Planilha completa lado a lado; Mobilidade em três colunas a partir de 2300; Termos lado a lado a partir de 1668. Auditoria mantém o painel de detalhe de 420 (pedido de 27/11) | Personalizar e Auditoria com `faixaAceita` |
| Início (D7) | quatro blocos com os primeiros nomes em tela alta e larga (6 colunas e janela ≥ 1150 px), teto e "Ver todos (N)"; `dominio/listasDoInicio` | 10/10 |
| Conferências | Inscrição conferida; Ficha do perfil restrito em três colunas (`TRES_COLUNAS_SEM_O_MEIO`); `tela-larga-ficha.spec.ts` na regra nova; specs do Início com asserção que espera | 2 entradas novas no guarda |

Guarda (`faixas.ts`): o que um ancestral com `overflow` escondido recorta não conta mais (miniatura A4 recortada em 4:3); `faixaAceitaEm` aceita a faixa só numa resolução e num menu. Campos fixos da inscrição em colunas de 300 (no cartão de Configurações em 1280 e 1366 o interruptor ficava a ~400 px do nome).

## Início em 3440×1440: decidido pelo Gustavo em 08/12 (opção A, feita em e1644488)
O Início tem 11 blocos pequenos. Em 3440×1440 eles ocupam a largura toda (6 colunas) mas só a metade de cima da tela. Só layout não resolve. **O Gustavo aceitou a opção A em 08/12**; falta implementar (passo 6). As opções que foram postas:
- **A. Listas dentro dos blocos quando sobra altura** (ESCOLHIDA): "Para revisar" mostra os nomes, "Sem registro há 7 dias" e "A renovar" mostram os alunos, "Vencidas" mostra quem deve. Os dados de três desses já vêm no `GET /painel` e nos inadimplentes. É o que dá "mais facilidade no dia a dia", mas muda a regra atual do AGENTS.md ("os blocos mostram só contagens, sem nome de aluno; só as Folhas listam alunos").
- **B. Menos colunas, cartões mais largos** que enchem a altura (como a Central, que usa 2 colunas até em 3440): preenche a tela, mas só aumenta o que já existe.
- **C. Colunas terminando juntas** (cartões esticados): testado e desfeito nesta sessão; deixa caixa vazia dentro dos cartões.
- **D. Deixar como está** e aceitar a faixa (`faixaAceita` no guarda).

Como fazer a opção A (anotado para quem implementar):
- Só quando sobra altura na tela (ultrawide alto, 3440×1440); em 1280, 1366 e 1920 o Início fica como está (D6).
- Sem API nova onde der: `GET /painel` já traz `alunosSemRegistro` e `pastasParaRenovar` (até 20, com nome); `GET /financeiro/inadimplentes/por-aluno` traz quem deve; `GET /recordes/semana` e `GET /inscricoes` já são pedidos pelo Início. "Para revisar" precisa da lista de `GET /atualizacoes/pagina` (pedido novo do bloco).
- Cada lista respeita a permissão que a Folha do mesmo cartão já exige e o Todos/Meus do bloco; linha abre a ficha (ou a revisão); teto de linhas com "Ver todos (N)" que abre a Folha que já existe.
- Muda a regra do AGENTS.md ("os blocos mostram só contagens, sem nome de aluno; só as Folhas listam alunos", item "Início do treinador"): atualizar o AGENTS.md no mesmo commit da implementação.
- Não esticar cartão nem mexer em como a altura dos blocos é medida (ver "Cuidados aprendidos"); conferir com `e2e/sem-faixa-vazia-inicio.spec.ts`, `painel.spec.ts`, `aniversarios.spec.ts` e as `inicio-*.spec.ts`.

## Fora do escopo
- App do aluno e telas públicas sem menu.
- Vazios dentro de cartão pequeno (a medida trata cartão baixo como preenchido).

## O que ficou para trás
- `e2e/editor-mobilidade.spec.ts:864` ("modelo em 1920: Ver como o aluno vê") já falhava antes desta frente: modo estrito com as cópias de medida `orientacoes-medida-*` de `aluno/PecasDaMobilidade.tsx` (commit 326713ce, 04/12).
- Mudou de propósito em 1280/1366/390 (D6, avisar o Gustavo): contorno nos itens das Tags, "Como funciona" das Regras como seção, Planilha completa com os dois cartões de cima na mesma altura, galeria de Documentos sem teto, meses do Ano ~40 px mais largos, Mural com coluna de destaques no notebook.
- Sem captura conferida: tema escuro e 390 px na maioria das telas; Planilha completa com o diagnóstico aberto; filtro de tipo do Mural em 1920+.
- Edição da Ficha no perfil restrito: o cartão "Acesso ao app" ocupa a largura toda embaixo do formulário (sem faixa, mas as ações vão longe do rótulo em 3440).
- Texto do Overtraining Pay diz "ao lado" nas três colunas (veio do layout novo).
