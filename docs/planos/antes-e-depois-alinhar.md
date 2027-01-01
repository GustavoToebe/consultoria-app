# Antes e depois: alinhar os corpos (Frente A)

Situação: Em andamento (AD-1 a AD-4 na `main`; AD-5 feito, falta o PR e a CI) · Onde: branch comparacao-de-fotos · Atualizado: 01/01/2027

Fonte: pedido do Gustavo de 27/12 (Frente A, "Criar imagem") e código em `13e0a7778`. Os números de linha valem nessa base;
reconferir depois do merge dos PRs em publicação.

## Objetivo
A imagem de antes e depois sai sem faixa preta, com os corpos na mesma escala e altura, etiquetas dentro da foto e a logo
fora do corpo. O ajuste passa a ser feito na própria foto, sem aba escondida.

## Causa de cada problema no código atual
| Problema | Causa | Onde |
| --- | --- | --- |
| Faixa preta | o zoom mínimo é "foto inteira" (menor que 1) e o que sobra é pintado de preto | `app/src/dominio/enquadramento.ts:79-82,110`; `api/.../arte/EnquadramentoDaFoto.java:44-47`; `FotoDaArte.enquadrar` (`FotoDaArte.java:216-232`) |
| Um corpo maior que o outro | cada foto só cobre o seu lugar pelo meio; nada no código conhece o corpo | `FotoDaArte.recorte`; `dominio/enquadramento.ts:60-62` |
| Stories sem moldura vira tira | as fotos dividem o quadro inteiro: 536×1920 (2 fotos), 264×1920 (4) | `LayoutDaComparacao.java:173-185`; `dominio/comparacaoDeFotos.ts:317-319` |
| Etiqueta metade fora | é posta no canto do lugar, não da foto visível; com zoom < 1 cai na faixa | `LayoutDaComparacao.java:151-166`; `comparacaoDeFotos.ts:300-310` |
| Logo em cima da perna | sem moldura, a logo vai por cima das fotos (30% da largura, altura livre) | `LayoutDaComparacao.java:186-191`; `comparacaoDeFotos.ts:323-329` |
| Ajuste não vale igual nos formatos | com moldura, o lugar tem proporção diferente em cada formato | `LayoutDaComparacao.java:81-82`; `comparacaoDeFotos.ts:335-337` |
| Ajuste escondido | terceira aba "Enquadrar" | `fotos/criar/FolhaCriarImagem.tsx:350-379` |

## Onde o pedido não bate com o código
- **Vídeo de evolução não existe** (A5): não há geração de vídeo a partir de fotos no app nem na API. "Vídeo" no código é o
  do treino concluído e o corte de envio; o "plano dos vídeos" são vídeos comerciais de referência. Nada a fazer agora; a
  regra de alinhamento é pura e pode ser reaproveitada se um dia houver. Conferido em 27/12: a base, `videos-retidos`,
  `videos-e2b-relatorio`, `videos-e7-posts`, `videos-e4b-antes-depois` e `evolucao-22-12` sem código de geração de vídeo
  (`ffmpeg`, `MediaRecorder`, `captureStream`, `muxer`, `VideoEncoder`), e nenhuma das três primeiras muda
  `LayoutDaComparacao`, `ComparacaoDeFotosService` ou a folha "Criar imagem".
- **A pose nem sempre é conhecida:** o rótulo do grupo é o texto livre da pergunta ("Fotos em jejum"). Só a foto antiga
  tem posição fixa. Ver D7.
- "A prévia e o arquivo com a mesma conta" vale para layout e enquadramento (espelhados). O alinhamento vive **só no app** e
  vira `ajustes`; o servidor não recebe os pontos.
- Com formatos diferentes (9:16 e 3:4) nenhum quadro mostra as duas inteiras sem faixa: "Ver a foto inteira" vale para a
  foto escolhida e as outras são cortadas.

## Decisões
| # | Decisão | Valor | Quem decidiu |
| --- | --- | --- | --- |
| D1 | Zoom na comparação | de 1 (cobre o quadro) a 3. O "Ajustar foto" do aluno e a foto de perfil seguem como estão | pedido (A2) |
| D2 | Proporção do quadro (largura ÷ altura) | média aritmética das proporções das fotos da imagem, já giradas, presa em [2/3, 4/5] com 2 fotos e [1/2, 3/4] com 3 ou 4. A mesma nos três formatos, com e sem moldura | proposta deste plano |
| D3 | Quem calcula a proporção | os dois lados, pela mesma regra e casos de paridade (o servidor lê as dimensões do arquivo). Assim as imagens do carrossel que não foram abertas saem iguais à prévia | proposta deste plano |
| D4 | "Ver a foto inteira" | `fotoInteira` por imagem: o quadro toma a proporção daquela foto, presa em [0,45, 1,8] | proposta deste plano |
| D5 | Sem moldura | fundo `#111111`, sem título, fotos de ponta a ponta na largura, logo em faixa própria embaixo | **recusada em 28/12:** o Gustavo pediu de volta as fotos coladas enchendo o quadro, com a logo sobre a emenda; no Stories, o que sobra em cima e embaixo leva a primeira foto desfocada. **Refeita em 31/12 (plano único, item 17):** as fotos seguem coladas, e a logo volta para uma faixa própria embaixo, fora da emenda, com o fundo desfocado em vez do `#111111` (regra em `docs/regras/api-aluno-ficha-e-dados.md`, "Comparação de fotos") |
| D6 | Fotos numa fileira só | como hoje; sem grade 2×2 | **Gustavo confirma** |
| D7 | Texto do 2º ponto | rótulo com "costas", "lado", "lateral" ou "perfil": "Toque no cós do short"; com "frente": "Toque no umbigo"; sem nenhum: "Toque no umbigo (de costas ou de lado, no cós do short)" | proposta deste plano |
| D8 | Toque na foto | na comparação, só escolhe e mostra os controles; não centraliza mais no ponto | proposta deste plano |
| D9 | Pontos | só no rascunho da folha, em fração da foto **sem giro**; nunca vão ao servidor nem a log | pedido (A1) |

## Contratos que mudam
`POST /alunos/{id}/fotos/comparacao`:
- `imagens[i]` ganha `fotoInteira?` (uuid). Precisa ser uma foto daquele grupo, senão 422 `AJUSTE_INVALIDO` em
  `imagens[i].fotoInteira`.
- `ajustes[].zoom` menor que 1 (folga 1e-6) passa a ser 422 `AJUSTE_INVALIDO`. Some a conferência por lugar
  (`ComparacaoDeFotosService.java:270-274`) e `FotoDaArte.zoomValeEm` (conferir antes que os PRs não usem).
- O serviço lê os bytes e as dimensões das fotos da imagem **antes** de montar a arte (hoje monta antes, linha 262).
- Sem migration, sem rota nova, sem biblioteca, sem mudança em `Arte`, `RenderizadorDeArte`, `dominio/arte.ts` ou
  `PreviaDaArte` (estão nos PRs abertos).

Layout (`LayoutDaComparacao.arte` = `arteDaComparacao`):
- `Opcoes` ganha `proporcao`. `montar` some (os testes passam a usar `arte(...)`).
- As fotos são encaixadas numa área, centradas, por uma função só:
  `largura = min(⌊(areaL − (n−1)·vão) / n⌋, ⌊areaA · proporcao⌋)`, `altura = min(areaA, ⌊largura / proporcao⌋)`.

| | área x, largura | área y | fim da área | vão, raio |
| --- | --- | --- | --- | --- |
| Com moldura | 40, 1000 | `topo` de hoje | altura − `base` de hoje | 12, 20 |
| Sem moldura | 0, 1080 | 250 no Stories, senão 0 | com logo: altura − `base` com marca; sem: altura − (250 no Stories, senão 0) | 8, 0 |

- Logo sem moldura usa o mesmo retângulo `lugarDaMarca` de hoje (cabe inteira dentro). Título e logo com moldura não mudam.
- Etiquetas: `y` da foto + 20, sem a reserva do Stories (a área já começa nos 250 px).
- Exemplo (2 fotos 3:4): com moldura 494×658 nos três formatos; sem moldura 536×714. Stories sem moldura deixa de ser
  536×1920.
- Stories com moldura: título e logo ficam onde estão hoje (zona segura) e as fotos centradas entre eles, com cerca de
  230 px de moldura de cada lado. **Gustavo confirma** (alternativa: título e logo encostarem no bloco das fotos).
- **Antes de as fotos carregarem**, a prévia usa 3:4 até todas as fotos da imagem terem tamanho. "Alinhar corpos", "Ver a
  foto inteira" e os ajustes ficam desabilitados, com o motivo ("A foto ainda está carregando." ou "A foto não carregou.").
  Com foto em erro a prévia segue em 3:4; baixar continua possível e o servidor calcula pela mesma regra com o arquivo.

## Conta do alinhamento (`app/src/dominio/alinhamento.ts`, regra pura)
Entrada: quadro `W×H` (qualquer formato: a proporção é a mesma) e, por foto **já girada**, tamanho `w×h`, pescoço `(px, py)`
e referência `(qx, qy)`.
- `s0 = max(W/w, H/h)`; `d = qy − py` (distância **vertical**, para os dois pontos caírem na mesma altura). `d` menor que 5%
  de `h` ou referência acima do pescoço: recusa e pede para marcar de novo.
- `a = py/d`, `b = (h − py)/d`; `A = min a`, `B = min b` entre as fotos.
- `Dmin = max( max(s0·d), H/(A+B) )`; `Dmax = 3 · min(s0·d)`; `D = min(Dmin, Dmax)` (tamanho comum pescoço → referência).
  `H/(A+B)` é o caso da cabeça cortada: aproxima todas e corta na mesma linha.
- Por foto: `zoom = D/(s0·d)` preso em [1, 3]; `s = s0·zoom`.
- Altura comum do pescoço `t`: a média de `H/2 + (py − h/2)·s` (onde o pescoço cairia com a foto centrada), presa em
  `[H − D·B, D·A]`.
- `centroY = (py + (H/2 − t)/s)/h`; `centroX = (px + qx)/2/w`; os dois passam por `limitarAjuste`.
- `Dmin > Dmax`: devolve `aproximado = true`; a tela diz "Não deu para igualar tudo: chegamos o mais perto possível."
  Se aí `H − D·B > D·A` (faixa de `t` invertida), usa o meio da faixa e `limitarAjuste` prende cada foto.
- Caso de teste: A 1080×1920 (pescoço y 400, umbigo y 900) e B 900×1200 (300, 540), com moldura: proporção 2/3, quadro
  494×741. Esperado: zoom A = 1, B ≈ 1,54, pescoço a ≈ 99 px do topo nas duas, `centroY` ≈ 0,517 e 0,487.

**Mexer juntas** (no mesmo arquivo): o grupo é tratado como uma foto só, a **interseção** dos retângulos das fotos no quadro.
O mesmo fator `f` (sobre o centro do quadro) e o mesmo deslocamento vão para todas; `f` fica entre
`max(1/zoom_i, W/interseção.L, H/interseção.A)` e `min(3/zoom_i)`, e o deslocamento só até a interseção ainda cobrir o
quadro. Assim a escala e a altura continuam iguais.

**Quando recalcular:** ao marcar ou mover um ponto; e, se todas as fotos da imagem têm pontos, ao girar ou trocar foto.
Recalcular substitui o ajuste manual daquela imagem.

**"Ver a foto inteira" não realinha:** ao ligar, a foto escolhida volta ao ajuste padrão (mantém o giro) e "juntas" desliga;
as outras ficam como estão, presas ao novo quadro. Enquanto ligada, girar não recalcula. Só tocar em "Alinhar corpos" de novo
desliga a opção e realinha.

**"Restaurar"** volta ao ajuste padrão e **apaga os pontos** das fotos restauradas, para um giro depois não realinhar sozinho.

Girar usa a mesma troca de coordenadas de
`enquadramento.ts` (horário: `(u, v) → (1 − v, u)`).

## Tela (para o `executor-front`)
- "Alinhar corpos" em destaque junto da prévia. Passo a passo na prévia, uma foto por vez e **inteira** (o recorte pode
  esconder o pescoço). Pontos arrastáveis, lupa no toque (a própria imagem ampliada), "Refazer". Teclado: o ponto nasce no
  meio, setas 1% (Shift 10%), Enter confirma, Esc sai.
- Tocar na foto mostra ali mesmo −, +, girar e restaurar (`ControlesDoEnquadramento`), em altura reservada (nada pula).
  "Mexer nas duas juntas" (todas, com 3 ou 4) liga sozinho depois de alinhar. Girar vale só para a foto tocada; restaurar,
  com juntas, vale para todas. "Ver a foto inteira" junto desses controles.
- **Juntas ao vivo:** hoje cada quadro guarda o gesto em shared values e se prende sozinho (`QuadroAjustavel.tsx:95-132,170,185`).
  Com juntas, arrasto, pinça, roda, teclado, botões e deslizante passam pela conta do grupo e **todos os quadros mudam a
  cada movimento**, não só ao soltar.
- Sai a aba "Enquadrar" e `MiniaturasDaFoto` (só ela usa). Ficam "Fotos" e "Título e marca".
- Dica da primeira vez com ícones (arraste, aproxime, alinhe): preferência do aparelho `dicaDoEnquadramentoVista`.
- Props novas do `QuadroAjustavel` são opcionais: o "Ajustar foto" do aluno e a foto de perfil não mudam.

## Passos
`AD-1` e `AD-2` correm em paralelo (arquivos disjuntos, contrato fixado acima). `AD-3` depende dos dois; `AD-4`, do `AD-3` e
do merge dos PRs. **Um PR só:** nada entra na fila antes do `AD-3` (só o `AD-1` quebra o app: `proporcao` obrigatória e zoom
menor que 1 recusado). Antes do `AD-1`, o coordenador põe a entrada deste plano em `docs/planos/README.md` [PR]. **[PR]** =
também alterado por PR aberto.

- [x] **AD-1. Layout e contrato, API e espelho** (`executor`) — commit: `3c3ac323f` (junto com o AD-2); run: —
  - Escrita: `api/src/main/java/br/com/treinos/api/fotos/{LayoutDaComparacao,ComparacaoDeFotosService,FotoTreinadorController}.java`;
    `api/src/main/java/br/com/treinos/api/arte/FotoDaArte.java`; `api/src/test/java/br/com/treinos/api/fotos/{LayoutDaComparacaoTest,ArteDaComparacaoTest,ComparacaoDeFotosIntegrationTest [PR]}.java`;
    `api/src/test/resources/paridade-arte/arte-casos.json`; `app/src/dominio/{comparacaoDeFotos,comparacaoDeFotos.test,arte.test}.ts`.
  - `comparacaoDeFotos.ts` exporta a regra da proporção e ganha `proporcao` em `OpcoesDaArte` e `fotoInteira` no pedido.
  - Testes: as três classes Java (integração por `pesado.sh`), `jest comparacaoDeFotos arte`. Casos: 9:16 + 3:4, foto
    deitada, foto pequena, 2/3/4 fotos, três formatos, com e sem moldura, com e sem logo, etiqueta dentro da foto, logo sem
    tocar em foto.
  - Mudam **porque a regra mudou**: medidas de `montar`, os 9 casos `artes` da paridade, e na integração o zoom 0,5 com preto
    (vira 422) e os pixels amostrados no topo e na logo.
- [x] **AD-2. Alinhar, mexer juntas e rascunho** (`executor`) — commit: `3c3ac323f`; run: —
  - Escrita: `app/src/dominio/{alinhamento,alinhamento.test}.ts` (novos); `dominio/{enquadramento,enquadramento.test,criarImagem,criarImagem.test,preferencias}.ts`;
    `dominio/preferencias.test.ts` [PR].
  - Modo "cobrir" (zoom mínimo 1), opcional e desligado por padrão: campo `cobrir` em `Geometria`, e o mesmo parâmetro em
    `zoomMinimo` (deslizante, `FolhaCriarImagem.tsx:183`), `limitarEmTodos` e `ajustesDoPedido`, que não recebem `Geometria`.
    Sem ele nada muda. Rascunho ganha `marcas` por foto, `fotoInteira` por
    imagem (chave da imagem) e `juntas`.
  - Testes: `jest alinhamento enquadramento criarImagem preferencias`. Casos: o exemplo acima, cabeça cortada, sem área nem a
    zoom 3 (aproximado), foto deitada e girada, foto pequena, 3 e 4 fotos, pontos invertidos, juntas no limite.
- [x] **AD-3. Folha "Criar imagem"** (`executor-front`, depende de AD-1 e AD-2) — commit: `a6be9d8bd`; run: —
  - Escrita: `app/src/fotos/criar/{FolhaCriarImagem,AbaDoTitulo}.tsx`, `criar/AlinharCorpos.tsx` (novo), apagar
    `criar/MiniaturasDaFoto.tsx`; `fotos/{QuadroAjustavel,ControlesDoEnquadramento}.tsx`; `app/e2e/comparacao-de-fotos.spec.ts`;
    se precisar de ícone novo, `app/src/ui/lucideUsados.ts` [PR].
  - `CartaoFotos.tsx` [PR] não precisa mudar (o rascunho nasce de `RASCUNHO_NOVO`).
  - Motivo do mínimo do "Afastar" deixa de ser "Já mostra a foto inteira." (`ControlesDoEnquadramento`, só quando `cobrir`).
  - Testes: `e2e comparacao-de-fotos` (alinhar por teclado e por clique, corpo com `ajustes` e `fotoInteira`, prévia nas
    medidas de `arteDaComparacao` nos três formatos, sem aba "Enquadrar", 390 e 1280, claro e escuro). Mudam: os testes que
    abrem a aba "Enquadrar" e os nomes de foto com zoom abaixo de 100%. Só fotos fictícias (`pngDeTeste`).
  - Mais um e2e: arrastar com juntas ligado e comparar as duas fotos **antes** de soltar.
- [x] **AD-4. Ajuda, regras e índice** (`executor-rapido` ou coordenador, depois do merge dos PRs; mesmo PR) — feito em 28/12, ainda sem commit; run: —
  - Feito antes do merge da `main`: depois dele, rodar de novo os dois geradores de `scripts/guias/`.
  - Também: `docs/fotos.md` (regra antiga da comparação) e remoção de `app/e2e/capturas-fotos-comparacao-01-12.spec.ts` (capturas
    opcionais do lote de 01/12, com a aba "Enquadrar" e a faixa preta, que não existem mais) e da linha dele em `e2e-tempos.json`.
  - Escrita: `app/src/ajuda/conteudo.ts` [PR]; `api/src/main/resources/ajuda/ajuda-do-assistente.json` [PR] (só por
    `node scripts/guias/gerar-ajuda-do-assistente.mjs`); `docs/regras/api-aluno-ficha-e-dados.md` [PR], item "Comparação de
    fotos"; `docs/design-e-front.md` (trecho da folha, ~linhas 755-780); `docs/planos/README.md` [PR] (situação e commits).
  - Testes: `jest paraOAssistente`.
- [x] **AD-5. Voltar ao combinado (plano único de 31/12, item 17)** (`executor-front`) — feito em 01/01/2027, ainda sem commit; run: —
  - "Alinhar corpos", o resultado e o motivo junto da prévia, fora da aba Ajustar; dica da primeira vez de volta
    (`criar/AlinharJuntoDaPrevia.tsx`, `dicaDoEnquadramentoVista`).
  - Logo em faixa própria sem moldura, e a primeira foto desfocada onde sobrava faixa lisa (`LayoutDaComparacao`,
    `dominio/comparacaoDeFotos.ts`, `arte-casos.json`).
  - Imagem baixada igual à prévia: `api/src/test/resources/paridade-comparacao/` (fotos desenhadas), conferida na API real
    (`oArquivoEODaPrevia`) e na tela (e2e, em 390 e 1366). O teste achou e levou a corrigir, na
    prévia, o fundo desfocado ampliado e o espaço entre as letras do título.

Depois: suítes completas no lote de integração. Um revisor confere a mudança de contrato (sem migration, auth ou tenant
novos, não pede trio).

## Riscos
- Começar antes dos PRs abertos entrarem gera conflito em `ComparacaoDeFotosIntegrationTest`, Ajuda, regras e
  `preferencias.test.ts`. O PR dos posts mexe em `dominio/arte.ts` e `PreviaDaArte.tsx`, que este plano só consome.
- Logo para fundo escuro: resolvido depois do merge da `main`. Sobre fundo escuro (sem moldura, Escura ou Marca com texto branco) a
  comparação usa `lerEscura`/`logoEscuraUrl` quando existe, senão a principal (`LayoutDaComparacao.fundoEscuro`,
  `logoDaComparacao`); a mesma regra dos posts.
- O alinhamento é tão bom quanto os dois toques; pose inclinada ou câmera em outra altura não se corrige sem deformar, e isso
  fica de fora de propósito.
- 4 fotos no Stories ficam pequenas (264×528).

## Fora do escopo
- Vídeo de evolução (não existe), IA ou detecção automática dos pontos, deformar o corpo, grade 2×2, guardar os pontos,
  alinhar no "Comparar" do visualizador e nas fotos do relatório em PDF.

## O que ficou para trás
- Não verificado: nativo (Android e iOS: toques, arrasto, pinça e lupa no aparelho); 3 ou 4 fotos no "Alinhar corpos" na tela
  (a conta tem teste em `dominio/alinhamento.test.ts`).
- Logo para fundo escuro na comparação (ver Riscos).
- `main` adiantada em relação à branch: conflito em `app/src/dominio/preferencias.test.ts` e, com o AD-4, na linha "Comparação de
  fotos" de `docs/regras/api-aluno-ficha-e-dados.md` (a `main` acrescentou a frase de 24/12 sobre a autorização: manter as duas).
- D6 e a posição de título e logo no Stories com moldura seguem sem a confirmação do Gustavo.
