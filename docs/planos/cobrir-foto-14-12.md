# Cobrir rosto e partes íntimas no "Ajustar foto"

Situação: Em andamento · Onde: branch `front/ajustar-foto` (15/12) · Atualizado: 15/12/2026

## Objetivo
No "Ajustar foto" do envio da atualização (e da anamnese do aluno, que usa a mesma folha), o aluno cobre o rosto e as
partes íntimas com tarjas que ele arrasta e redimensiona. A tarja é pintada nos pixels, no aparelho, antes de qualquer
envio: a foto original nunca sai do aparelho.

## Decisões
| # | Decisão | Valor | Quem decidiu |
| --- | --- | --- | --- |
| 1 | Botões "Cobrir rosto" e "Cobrir partes íntimas"; várias tarjas, remover e desfazer | Aprovado | Gustavo |
| 2 | Tarja aplicada nos pixels, no aparelho, antes do upload; nunca desfoque leve | Tarja sólida opaca (sem pixelado) | Gustavo (sólida ou pixelado) / executor-front (sólida: menos código, nada a reverter) |
| 3 | Sem detecção automática na primeira versão | Rosto nasce em cima ao centro; partes íntimas no meio | Gustavo |
| 4 | Sai por OTA: sem módulo nativo novo, sem mudar `package.json`/`app.json` | Web: `canvas`; celular: `canvas` dentro do `react-native-webview` já instalado (o `expo-image-manipulator` 57 não desenha) | Gustavo (restrição) / executor-front (meio) |
| 5 | Coordenadas da tarja | Frações (0..1) do quadro de saída: o que fica sob a tarja na prévia é o que sai coberto (mover ou girar a foto depois não move a tarja) | executor-front |
| 6 | Sem a prévia carregada não há tarja; com tarja, nunca sobe a foto sem cobrir (falha = erro e a folha fica aberta) | — | executor-front |
| 7 | (15/12, pedido 18, substitui a 1 e a 3) Um botão só, "Cobrir área": a pessoa desenha a tarja com o dedo (várias), move, redimensiona pelos cantos e tira pelo "×"; saem "Cobrir rosto", "Cobrir partes íntimas" e o lugar sugerido | Não havia biblioteca nem modelo de detecção: o pacote não muda | Gustavo |
| 8 | (15/12) Tela: foto em cima ocupando o que sobra (tela cheia no celular, nada rola em 320 a 412 × 740), zoom na linha 1, girar · Restaurar · Cobrir área · Desfazer na linha 2, "Trocar foto" e "Usar foto" lado a lado no rodapé; sem borda em volta da foto, contorno tracejado só na tarja selecionada; "Restaurar" desabilitado sem frase; dica do gesto só até o primeiro gesto (por abertura do app) | No modo "Cobrir área" a linha 1 vira "Adicionar tarja" (sem gesto) ou, com uma selecionada, ← ↑ ↓ → − + | Gustavo / executor-front |
| 9 | (15/12) Recusa da foto (formato, tamanho, leitura, cobrir, subir) perto da foto: na folha, embaixo da foto; antes dela, junto das fotos da pergunta | Antes ia num aviso solto | Coordenação |
| 10 | (15/12) Cantos arredondados só na tela; nos pixels o retângulo é inteiro (cobre um pouco mais, nunca menos) | — | executor-front |

## Passos
- [x] 1. Regra pura `app/src/dominio/tarjasDaFoto.ts` + jest (`tarjasDaFoto.test.ts`) — sem commit (14/12, árvore local)
- [x] 2. Pintura nos pixels (`PintorDeTarjas.tsx`/`.web.tsx`, `paginaDoPintor.ts`) e `aplicarAjuste` com as tarjas (jest `aplicarAjuste.test.ts`) — sem commit
- [x] 3. Folha "Ajustar foto": botões, tarjas arrastáveis (`TarjasNaPrevia.tsx`), alça, botões de um toque (mover, tamanho, remover, desfazer), teclado e Ctrl+Z — sem commit
- [x] 4. e2e `app/e2e/cobrir-foto-14-12.spec.ts` (pixels cobertos no JPEG enviado, sem EXIF, um único pedido com imagem) — 3 casos verdes; `ajustar-foto` e `fotos-guiadas` verdes (14/12, porta 8896)
- [x] 5. Ajustes da revisão (14/12, sobre 461fd80f, sem commit): remoção da foto antiga que falha volta a ser tentada antes do
  envio e ao fechar (aviso neutro se continuar falhando); com tarja a folha sempre manda a cobertura e o hook recusa subir sem
  pintar; pintura tudo ou nada (tarja que não vira retângulo = erro); folga da folha de volta a 330 (o corpo rola; prévia de
  238×318 em 1280×720 e 270×361 em 1366×768, tema claro); foco depois de remover vai à próxima tarja ou a "Cobrir rosto" e os
  botões de um toque e as setas anunciam "movida/maior/menor"; WebView morto recarrega e recusa os pedidos; arquivo parcial
  apagado se a escrita falhar. e2e: +2 casos (reabrir a enviada, cobrir e reenviar com a remoção tentada de novo no envio;
  zoom de 150% com a tarja medida na prévia e conferida no JPEG). 12 verdes com `ajustar-foto` e `fotos-guiadas` (porta 8896).

- [ ] 6. "Cobrir área" e a tela reorganizada (decisões 7 a 10; 15/12, `front/ajustar-foto`, sem commit): jest `FolhaAjustarFoto.test.tsx` e `tarjasDaFoto.test.ts`; e2e `cobrir-foto-14-12.spec.ts` reescrito (desenhar, mover, cantos, "×", desfazer, pixels sem contorno, sem EXIF, 320/360/412 × 740 sem rolar e sem borda) — resultado no relatório da unidade

## Evidência visual (14/12, sem commit)
Capturas locais (fora do git, `app/e2e-capturas/cobrir-foto/`): claro, escuro e areia em 390 e 1280, sem tarja, com as duas
tarjas e com o foco do teclado na tarja. No PC o rodapé fica visível e, em telas baixas (1280×720, 1366×768), o corpo rola até os botões de cobrir (folga 330, revisão de 14/12); no celular (390×844) o corpo
da folha rola: os botões de cobrir ficam abaixo da prévia (que ocupa metade da altura, decisão anterior do "Ajustar foto").
Contraste alto não conferido.

## Riscos aceitos (14/12, revisão)
- Se o app morrer no meio, o JPEG sem tarja pode ficar no cache por até 20 s (o prazo do pintor) até a próxima limpeza:
  mesma exposição da foto original reduzida, que já fica no cache do aparelho durante o ajuste. Sem varredura de cache.
- A foto vai e volta do WebView em base64 (2 a 4 MB em cada sentido); não medido num Android fraco.
- No celular a tarja mínima tem cerca de 18 px na prévia (6% do quadro); a alça tem alvo de 44 px.
- Mexer nas tarjas enquanto a foto sobe não muda o que já foi pintado e enviado.
- JPEG intermediário em qualidade 1 (sem o 0,95 sugerido): o tamanho final sai do `prepararFoto`, como sempre.

## Fora do escopo
- Detecção automática de rosto (etapa 2, sempre no aparelho, nunca em serviço externo); detecção de partes íntimas não entra.
- Anamnese pelo link público (`useFotosDaAnamnesePublica`): não tem "Ajustar foto" hoje.

## O que ficou para trás
- Conferir no aparelho (Android e iPhone) a pintura pelo WebView: o e2e só cobre a web. Também o arrasto e a alça no
  toque nativo e as ações do leitor de tela (TalkBack/VoiceOver).
