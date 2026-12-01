# Publicar o cartão do treino na comunidade (rodada 2 do APK, item 7)

Situação: Em andamento (entregue na branch, sem commit) · Onde: branch `rodada-apk-2-01-12` · Atualizado: 01/12/2026

## Objetivo
O "Publicar na comunidade" do "Mandou bem!" abria a "Nova publicação" só com o texto. Agora o cartão escolhido no
carrossel vai junto como a 1ª foto (com "Tirar o cartão"), e as fotos do treino podem ser escolhidas, desmarcadas por
padrão, com o aviso "Todos da comunidade vão ver". Sem rota nova na API.

## Decisões
| # | Decisão | Valor | Quem decidiu |
| --- | --- | --- | --- |
| D1 | Imagem do cartão | O mesmo PNG do "Baixar" (`pngDoCartao` em `exportarCartao(.web).ts`), reencodado em JPEG 1600 px / 300 KB pelo envio de foto do mural (a API só aceita JPEG) | Pedido do Gustavo; JPEG pela API |
| D2 | Quando o cartão sobe | No toque em "Publicar na comunidade", como foto pendente; a folha abre com ele em `fotoIds[0]`. A API ordena as fotos pelo envio, então só assim ele é sempre a 1ª | executor-front |
| D3 | Modelo "Com foto" | O cartão mostra a foto privada do treino: NÃO vai anexado por padrão; a folha oferece "Anexar o cartão" com "O cartão mostra a foto do treino. Todos da comunidade vão ver." | executor-front, a confirmar pelo Gustavo |
| D4 | Fotos do treino | As do aparelho (fila) e as do servidor, lidas pelas rotas do próprio aluno (`/aluno/sessoes-concluidas/{id}/midias` e `/arquivo`); marcar envia uma CÓPIA reduzida pelo envio normal do mural; a foto do treino não muda; vídeo nunca | Pedido; rotas já existentes |
| D5 | Sem permissão de foto (menor, sem data de nascimento ou `alunosAnexamFotos` desligado) | 403 no envio: a folha abre só com o texto e diz "Fotos na comunidade não estão liberadas para você" | Regra da API (V071) |
| D6 | Offline | Sem mudança: o botão continua desabilitado com "Sem conexão: a comunidade precisa de internet." e o Publicar da folha também | Comportamento existente |

## Passos
- [x] 1. Regra pura `dominio/fotosDaPublicacao.ts` + teste (contador, cartão conta 1, só marcadas, 4 no máximo, vídeo nunca) — commit: —
- [x] 2. Folha `comunidade/FolhaNovaPublicacao.tsx` + `FotosDoTreino.tsx` + `anexosDoTreino.ts` (passagem em memória) + teste de componente — commit: —
- [x] 3. `concluido.tsx` gera e envia o cartão; `aluno/comunidade.tsx` abre a folha com ele — commit: —
- [x] 3b. `e2e/bom-trabalho.spec.ts`: mock do 403 `FOTO_NAO_PERMITIDA` no envio de foto (o caminho real de quem não pode anexar); ajustado sem rodar — commit: —
- [x] 4. E2e `aluno-publicar-cartao-na-comunidade.spec.ts` e capturas `capturas-publicar-cartao-01-12.spec.ts` (`C:\Users\gusta\Documents\capturas\rodada-apk-2-01-12\depois\publicar-cartao-*.png`) — run: local

## Fora do escopo
- Rota nova na API: não foi preciso.
- Vídeo na comunidade: a comunidade não aceita vídeo e continua assim.

## O que ficou para trás
- Cada toque em "Publicar na comunidade" gasta 1 das 20 fotos do mural por 24 h (apagar não devolve); cópia de foto do treino marcada e depois abandonada fica pendente até a limpeza de 24 h (só o aluno a vê).
- D3 a confirmar com o Gustavo.
- Conferido só na web (e2e); celular nativo (toDataURL do SVG e leitura de `data:` pelo manipulador no Android/iOS) sem aparelho.
