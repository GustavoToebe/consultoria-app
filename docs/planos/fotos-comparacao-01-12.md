# Comparação de fotos: zoom, centro e giro (F6, R1130-C74)

Situação: Em andamento · Onde: branch fotos-comparacao (saída do main be46ab01) · Atualizado: 01/12/2026

## Objetivo
Na imagem de comparação para postar, o treinador escolhe as fotos (já existia), dá zoom, arrasta e gira cada uma. A
montagem continua no nosso servidor (`POST /alunos/{id}/fotos/comparacao`); nada vai a terceiros.

## Decisões
| # | Decisão | Valor | Quem decidiu |
| --- | --- | --- | --- |
| D1 | Entra no lote | zoom, arrastar e girar; sem brilho/contraste nem serviço externo | Gustavo, 01/12 |
| D2 | Contrato | `ajustes` opcional: `[{fotoId, zoom, centroX, centroY, rotacao}]`; ausente ou vazio = cobrir centralizado, sem giro | Gustavo, 01/12 |
| D3 | Regra | `EnquadramentoDaFoto` (API) = `dominio/enquadramento.ts` (app); casos em `api/src/test/resources/paridade-enquadramento/enquadramento-casos.json` | Gustavo, 01/12 |
| D4 | Recusa | 422 `AJUSTE_INVALIDO`, campo `ajustes[i].<campo>` em `fieldErrors`, mensagem fixa sem o valor | executor API, 01/12 |
| D5 | "Os dois" | o zoom mínimo é conferido em cada formato pedido; vale o maior dos mínimos (Feed na foto comum, Stories na foto muito alta), senão 422 em `ajustes[i].zoom` | executor API, 01/12 |
| D6 | EXIF | o upload já descarta o APP1 (`JpegSemMetadados`) e o app reexporta a foto já orientada: não há orientação EXIF na comparação | executor API, 01/12 |

## Passos
- [x] 1. API: `EnquadramentoDaFoto`, `ajustes` no pedido, giro e enquadramento no `ComparacaoDeFotosService`; foto sem ajuste segue o recorte de sempre — commit: —
- [ ] 2. App: quadro ajustável e envio de `ajustes` — commit: —

## Fora do escopo
- Brilho, contraste, filtros e qualquer serviço externo (D1).
- Trava por aluno de outro responsável (F2, outro branch).

## O que ficou para trás
- Memória com zoom 3 em foto grande: a subamostragem reduz menos (até a foto inteira de 4096 px, o maior lado aceito).

## App (executor-front, 01/12/2026, árvore local sem commit, base be46ab01)
- **Regra pura:** `app/src/dominio/enquadramento.ts` (+ `enquadramento.test.ts`: 14 casos próprios e os 20 de paridade lidos de
  `api/src/test/resources/paridade-enquadramento/enquadramento-casos.json`, tolerância do arquivo). Caso com `erro`: o
  teste confere que `limitarAjuste` muda o campo, isto é, o app nunca manda aquele valor.
- **Contrato usado (igual a D2 a D5):** `PedidoDeComparacao.ajustes?` em `dominio/comparacaoDeFotos.ts` (o `rotas.ts` passa o
  objeto inteiro). O app manda só fotos que estão no pedido e só ajustes diferentes do padrão, já presos a **todos** os
  quadros pedidos ("Os dois": zoom ≥ o maior dos mínimos e centro válido no Stories e no Feed, como D5); sem nenhum,
  o corpo sai sem `ajustes`. Centro sempre em [0, 1] e giro em {0, 90, 180, 270}. O mínimo do servidor usa as dimensões do
  arquivo (cabeçalho), as mesmas do `onLoad` do app: sem folga extra.
- **Tela:** `fotos/QuadroAjustavel.tsx` (peça nova, só da folha) entra no lugar do `Quadro` da `PreviaDaImagem` quando a
  folha passa `enquadrar`; a prévia da ficha e do Histórico não muda. Controles em `FolhaGerar` (`CartaoFotos.tsx`):
  "Ajustar a foto de" (no carrossel, "Foto N · data"), "Zoom N%", Afastar/Aproximar, Girar à esquerda/direita,
  Restaurar enquadramento, dica do gesto, aviso de saída. Rascunho (`ajustes` e tamanhos das fotos) no `Corpo`.
- **Decisão de tela:** tocar/clicar num quadro que não é o escolhido só o escolhe; no escolhido, centraliza no ponto
  (evita a foto pular quando a pessoa só queria escolher). Arrastar ou rodar a roda escolhe e já mexe.
- **Verificação (01/12):** tsc, lint e jest (39) verdes. E2e, rodada extra autorizada pelo coordenador
  (`comparacao-de-fotos.spec.ts` + capturas, chromium-1243): 43 de 45, com todos os fluxos novos passando (teclado, arrasto,
  Ctrl+roda, corpo com `ajustes`, reabrir com o rascunho, `0`, Restaurar) e 24 capturas em
  `C:\Users\gusta\Documents\capturas\fotos-comparacao-01-12\`. As 2 falhas (composição em 768, claro e escuro): o rodapé
  descia 29 px ao escolher "Os dois", porque a coluna das configurações ficou mais alta que a prévia. Corrigido depois
  (espaço da explicação reservado lado a lado) **sem nova rodada**. Pinça e Android/iOS de verdade não foram vistos.
