# Cobrir rosto e partes íntimas no "Ajustar foto"

Situação: Em andamento · Onde: branch `lote/cobrir-foto` (de `integra/fase3`) · Atualizado: 14/12/2026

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

## Passos
- [x] 1. Regra pura `app/src/dominio/tarjasDaFoto.ts` + jest (`tarjasDaFoto.test.ts`) — sem commit (14/12, árvore local)
- [x] 2. Pintura nos pixels (`PintorDeTarjas.tsx`/`.web.tsx`, `paginaDoPintor.ts`) e `aplicarAjuste` com as tarjas (jest `aplicarAjuste.test.ts`) — sem commit
- [x] 3. Folha "Ajustar foto": botões, tarjas arrastáveis (`TarjasNaPrevia.tsx`), alça, botões de um toque (mover, tamanho, remover, desfazer), teclado e Ctrl+Z — sem commit
- [x] 4. e2e `app/e2e/cobrir-foto-14-12.spec.ts` (pixels cobertos no JPEG enviado, sem EXIF, um único pedido com imagem) — 3 casos verdes; `ajustar-foto` e `fotos-guiadas` verdes (14/12, porta 8896)

## Evidência visual (14/12, sem commit)
Capturas locais (fora do git, `app/e2e-capturas/cobrir-foto/`): claro, escuro e areia em 390 e 1280, sem tarja, com as duas
tarjas e com o foco do teclado na tarja. No PC tudo cabe sem rolar e o rodapé fica visível; no celular (390×844) o corpo
da folha rola: os botões de cobrir ficam abaixo da prévia (que ocupa metade da altura, decisão anterior do "Ajustar foto").
Contraste alto não conferido.

## Fora do escopo
- Detecção automática de rosto (etapa 2, sempre no aparelho, nunca em serviço externo); detecção de partes íntimas não entra.
- Anamnese pelo link público (`useFotosDaAnamnesePublica`): não tem "Ajustar foto" hoje.

## O que ficou para trás
- Conferir no aparelho (Android e iPhone) a pintura pelo WebView: o e2e só cobre a web. Também o arrasto e a alça no
  toque nativo e as ações do leitor de tela (TalkBack/VoiceOver).
