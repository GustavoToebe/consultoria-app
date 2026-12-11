# Biblioteca: bloco "Vídeo e imagem" do Editar exercício com duas colunas iguais

Situação: Em andamento · Onde: branch front/biblioteca-video-e-imagem (base origin/main c638f59e, árvore local sem commit) · Atualizado: 11/12/2026

## Objetivo
No modal "Editar exercício" (Biblioteca), a coluna do Vídeo terminava bem antes da coluna da Imagem ou GIF e sobrava um
vazio embaixo do vídeo. As duas colunas passam a ter a mesma estrutura, com as linhas alinhadas. É só visual: nenhuma
regra de link, upload, tamanho ou formato muda.

## Pedido (Gustavo, 11/12/2026, fim da tarde, literal)
> Modal "Editar exercício" (Biblioteca) › bloco "Vídeo e imagem": a coluna do Vídeo termina bem antes da coluna da Imagem ou
> GIF, e sobra um vazio embaixo do vídeo. Só visual: nenhuma regra de link, de upload, de tamanho ou de formato muda.
>
> As duas colunas passam a ter a MESMA estrutura, com as linhas alinhadas entre si:
> 1. Área de mídia com a mesma proporção (16:9) e a mesma altura nas duas colunas, alinhadas pelo topo:
>    - Vídeo: sem link, o placeholder com o ícone de play; com link válido, a miniatura do vídeo do YouTube (clicável para
>      abrir em outra aba). Link inválido mostra a mensagem de erro de hoje embaixo do campo, e a área volta ao placeholder.
>    - Imagem ou GIF: como hoje (a imagem própria ou a foto do catálogo).
> 2. Linha de ação, com a mesma altura nas duas colunas:
>    - Vídeo: o campo "Link do YouTube" (sai de dentro da área tracejada e vem para esta linha);
>    - Imagem: o botão "Escolher imagem ou GIF".
> 3. Linha de dicas embaixo, em tom suave:
>    - Vídeo: "Cole o link do vídeo (youtube.com ou youtu.be)";
>    - Imagem: "Fotos do catálogo: …" e "JPEG, PNG ou GIF animado, até 1 MB e 800 px. Ou arraste o arquivo para cá."
>    As duas colunas terminam na mesma linha; a de dica mais curta não deixa buraco (o cartão termina na mais longa, sem
>    área vazia interna).
> 4. Arrastar arquivo continua valendo para a área da imagem (com o destaque de "solte aqui" de hoje).
> 5. Em largura estreita, as colunas empilham (vídeo em cima, imagem embaixo), cada uma com a mesma estrutura.
> 6. Se o mesmo bloco "Vídeo e imagem" aparecer em outros editores da Biblioteca (alimento, mobilidade), aplique o mesmo
>    componente e liste no relatório.
> 7. Temas claro, escuro e areia; tokens do tema.
>
> Testes: e2e do modal:
> - áreas de mídia com a mesma altura e topo (tolerância de 2px);
> - campo de link e botão de imagem na mesma linha;
> - link válido mostra a miniatura e link inválido mostra o erro;
> - escolher imagem e arrastar arquivo funcionando como hoje;
> - empilhado no estreito.
> E o teste-guarda "sem-faixa-vazia" verde em 1280, 1366, 1920, 2560 e 3440 com o modal aberto (inclua o modal no guarda,
> se não estiver). Nunca mude asserção só para passar. Não precisa de capturas.

## Decisões
| # | Decisão | Valor | Quem decidiu |
| --- | --- | --- | --- |
| D1 | Montagem do bloco | Lado a lado, linha a linha (`treinador/biblioteca/ColunasDeMidia.tsx`): rótulos · mídias 16:9 · ações (pela base) · dicas (poço `superficie2` esticado). Cada linha tem a mesma altura nas duas colunas por construção. Empilhado abaixo de 600 px de corpo: vídeo inteiro, depois imagem inteira | executor-front (itens 1 a 3 e 5 do pedido) |
| D2 | Editores viram peças | `usePecasDoVideo` e `usePecasDaImagem` devolvem rótulo, mídia, ação e dicas (a imagem também a confirmação de remover); o envio, a remoção e o soltar arquivo são os mesmos de antes | executor-front |
| D3 | Campo do link | Rótulo "Link do YouTube" visível em cima (regra do projeto: rótulo sempre visível); a linha de ação alinha pela base, então a caixa do link e o botão da imagem (os dois com 44) ficam na mesma linha. O erro vai ao poço de dicas, no lugar da dica, logo abaixo do campo (`erroSemTexto` + `ajudaForaDoCampo`): a caixa não sai da linha com o erro | executor-front (item 2 e "erro embaixo do campo" do item 1) |
| D4 | Miniatura do YouTube | Peça nova `ui/MiniaturaDoYoutube.tsx` (papel de botão, como os outros "Abrir no YouTube" do app: com papel `link` o Enter não abria no react-native-web, achado pelo e2e; nome "Abrir no YouTube: {nome}", abre em outra aba por `abrirLinkExterno`; sem a miniatura, cartão neutro com o play, ainda abrindo). `miniaturaDoYoutube(id)` mudou para lá e segue reexportada por `VideoDoExercicioEditor.tsx` (o editor de mobilidade importa de lá) | executor-front (item 1) |
| D5 | Saem do vídeo | "Assistir aqui" (player dentro do app), "Abrir no YouTube" e "Remover vídeo" (botões) e a troca do campo pela prévia ao sair dele: o pedido manda a miniatura abrir em outra aba e o campo ficar sempre na linha de ação; apagar o link remove o vídeo ao salvar (como já era) | pedido (itens 1 e 2) |
| D6 | Imagem vazia | A área tracejada (16:9, ícone de imagem) continua tocável e recebe o arquivo solto com o destaque de hoje; o botão "Escolher imagem ou GIF" foi para a linha de ação. Exercício novo / sem permissão: a área vazia, sem ação, e o porquê ("Depois de salvar…" / "Sem imagem.") nas dicas | executor-front (itens 2 e 4) |
| D7 | Guarda com o modal | `sem-faixa-vazia`: entrada "Biblioteca · Editar exercício" (exercício com fotos do catálogo e sem vídeo, o pior caso) com o campo novo `modal` (`abrir` + `seletor`); a faixa interna e as colunas que acabam cedo passam a ser medidas dentro do diálogo (`raiz` opcional em `faixas.ts` e `colunas.ts`) | executor-front (pedido: "inclua o modal no guarda") |
| D8 | Item 6 | Só a folha do exercício tem o bloco na Biblioteca (grep de "Vídeo e imagem", "Link do YouTube" e "Escolher imagem" em `src/treinador/biblioteca/`: só `FolhaExercicio`, `VideoDoExercicioEditor` e `ImagemDoExercicioEditor`). Alimento não tem vídeo nem imagem; a mobilidade é editor de plano (outra sessão, fora desta lista) | executor-front |

## Passos
- [x] 1. Guarda com o modal, vermelho no código antigo — evidência: abaixo
- [x] 2. Bloco novo (`ColunasDeMidia`, peças do vídeo e da imagem, `ui/MiniaturaDoYoutube`) — commit: — (árvore local, sem commit)
- [x] 3. e2e do pedido e specs da Biblioteca, guarda nas 5 resoluções — evidência: abaixo

## Testes que mudaram porque o comportamento mudou (não para passar)
`app/e2e/biblioteca-exercicios-midia.spec.ts`:
- "vídeo: vazio (área tracejada com o campo e a dica)…" → o campo saiu da área (D3) e a prévia não substitui mais o campo nem traz "Assistir aqui"/"Remover vídeo" (D5). Virou "vídeo e imagem vazios…" (390 e 1280: áreas 16:9 com a mesma altura e topo ±2, link e botão na mesma linha, dicas terminando juntas; empilhado em 390) e "vídeo: link inválido… válido mostra a miniatura, que abre o YouTube em outra aba".
- "vídeo e imagem preenchidos…" → "Assistir aqui" e "Remover vídeo" saíram (D5); a mesma altura/topo das mídias e o perigo tonal de "Remover imagem" e "Tirar da biblioteca" continuam; o alinhamento dos botões virou "caixa do link na linha de Trocar e Remover imagem".
- "novo exercício…" → a área do vídeo não tem mais o campo dentro; as duas áreas tracejadas são medidas direto.
- "miniatura bloqueada…" → o cartão neutro é o botão "Abrir no YouTube: …" (antes, "Assistir aqui").
- "imagem vazia…" → o botão saiu da área: o arquivo é solto na área tracejada, com a conferência do destaque. A prévia da imagem passa a ser medida pela caixa com o contorno (a mesma medida da área do vídeo), não pela imagem de dentro, que é 2 px menor por causa do contorno.
- Capturas (só com `E2E_CAPTURAS`): agora 1280 e 390 em claro, escuro e areia, mais o caso "catalogo".
- Novo: "Escolher imagem ou GIF" abre o seletor de arquivos e envia pela mesma rota (com as fotos do catálogo).
`app/src/treinador/biblioteca/FolhaExercicio.test.tsx`: os mocks dos editores passaram a ser os das peças (`usePecasDoVideo`, `usePecasDaImagem`, `ColunasDeMidia`); as asserções da Identificação não mudaram.

## Evidência
Web exportada (`expo export --clear`, `EXPO_PUBLIC_NOVIDADES_FICTICIAS=1`) servida na 8711, Playwright com 2 workers, TEMP próprio; 11/12/2026, árvore local sobre c638f59e.
- Guarda no código ANTIGO (antes da mudança, entrada nova): vermelho em 1280×720, 1920×1080, 2560×1080 e 3440×1440 ("coluna de 354 px … acaba 144 px antes da base", menu aberto e recolhido); 1366×768 estourou o tempo por carga da máquina antes de medir (a tela não abriu em 60 s com tsc e jest rodando junto).
- Guarda no código NOVO, `-g "Biblioteca|toda rota|toda exceção"`: 32 passaram, inclusive "Biblioteca · Editar exercício" em 1280, 1366, 1920, 2560 e 3440 (menu aberto e recolhido) e as duas conferências da lista de rotas.
- `biblioteca-exercicios-midia.spec.ts`: 27 passaram (com `E2E_CAPTURAS`: 6 casos de captura em 1280/390 × claro/escuro/areia).
- `exercicio-imagem.spec.ts`, `editor-mobilidade.spec.ts`, `comunidade.spec.ts` e `composicao-rodape.spec.ts` (filtro por título): 266 passaram, 8 fora do filtro; 1 falhou com a máquina carregada ("coleções em erro…", comunidade) e passou sozinho em seguida.
- Capturas conferidas (fora do git, no scratchpad da sessão): vazio, link inválido, preenchido e catálogo em 1280 e 390, claro, escuro e areia.
- tsc sem erro; eslint dos 12 arquivos tocados sem aviso; jest de `treinador/biblioteca`, `treinador/mobilidade` e `ui`: 72 de 74 suítes na rodada com a máquina carregada, as 2 que falharam (`ui/Folha.foco` e `ui/Folha.rodapeNativo`, que não usam nada desta frente) passaram rodando sozinhas.

## Fora do escopo
- Editores de plano (mobilidade), Folha da Pasta, ficha do aluno e prescrição: outra sessão mostra a miniatura do YouTube no item da mobilidade; a peça `ui/MiniaturaDoYoutube.tsx` fica para unificar no merge.

## O que ficou para trás
- (nada até aqui)
