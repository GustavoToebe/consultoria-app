# Novidades do painel

Cada arquivo `AAAA-MM-DD-slug.md` desta pasta é uma novidade do painel do treinador (página `/treinador/novidades`, selo no
menu e janela ao entrar). Comece copiando o `modelo.md`, que explica cada campo.

## Como funciona

- **Rascunho e publicado:** `status: rascunho` só aparece em desenvolvimento (`npm start`) e em build de prévia com
  `EXPO_PUBLIC_NOVIDADES_RASCUNHOS=1`. O build de produção nunca mostra rascunho. Para publicar, troque para
  `status: publicado` no PR que vai para a `main`.
- **Destaque:** `destaque: true` põe a novidade na janela ao entrar no painel (uma por vez). As demais aparecem só na
  página e no número do menu.
- **Para quem:** `para: [FINANCEIRO_LER]` mostra só a quem tem a permissão (qualquer uma da lista); vazio = todos.
- **Visto:** fica no servidor por usuário (`GET /novidades/estado`, `POST /novidades/vistas`, `POST /novidades/adiar`). O
  `id` é a chave do "já vi": não mude o `id` de novidade publicada.
- **Vídeo:** link https. O YouTube toca dentro do app (sem cookie) e os capítulos pulam para o tempo; outro link abre fora.

## Comandos (em `app/`)

- `node scripts/novidades/gerar.mjs` lê esta pasta e grava `src/novidades/gerado/novidades.ts` (vai no commit). Rode depois de criar
  ou editar um arquivo daqui. O jest (`src/novidades/conteudo.test.ts`) falha se esquecer, se um arquivo tiver problema
  (campo desconhecido, data diferente da do nome, `id` repetido, permissão que não existe, link para rota que não existe)
  ou se houver `.md` com nome fora do formato.
- `node scripts/novidades/pendentes.mjs [ramo]` lista os PRs mesclados (merges do `git log`, sem rede) desde a novidade
  publicada mais recente (sem nenhuma publicada, a mais recente de todas) que ainda não aparecem em nenhum `prs:` desta pasta. Sem
  argumento usa a `origin/main` (ou a `main`).

## Regra do fluxo

Todo PR com mudança visível ao cliente inclui um arquivo aqui, com `status: rascunho` e o número do PR em `prs`.
