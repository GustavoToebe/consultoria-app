# Novidades do painel

Cada arquivo `AAAA-MM-DD-slug.md` desta pasta é uma novidade do painel do treinador (página `/treinador/novidades`, selo no
menu e janela ao entrar). Comece copiando o `modelo.md`, que explica cada campo.

## Como funciona

- **Rascunho e publicado:** `status: rascunho` só aparece em desenvolvimento (`npm start`) e em build de prévia com
  `EXPO_PUBLIC_NOVIDADES_RASCUNHOS=1`. O build de produção nunca mostra rascunho. Novidade que vai para a `main` já sai
  com `status: publicado` (a `main` é a produção); rascunho fica só para o que ainda não vai subir.
- **Destaque:** `destaque: true` põe a novidade na janela ao entrar no painel (uma por vez). No sino ela tem
  linha própria; as demais entram na linha "Novidades da semana", que abre a página naquele período.
- **Público:** `publico: treinador`, `aluno` ou `interno`, obrigatório nas datadas de 02/01/2027 em diante (as anteriores sem o
  campo seguem como `treinador`). O painel mostra só as de `treinador`; `interno` fica só neste
  arquivo (não entra no módulo gerado) e `aluno` espera a tela de novidades do aluno.
- **Para quem:** `para: [FINANCEIRO_LER]` mostra só a quem tem a permissão (qualquer uma da lista); vazio = todos.
- **Visto:** fica no servidor por usuário (`GET /novidades/estado`, `POST /novidades/vistas`, `POST /novidades/nao-vistas`,
  `POST /novidades/adiar`). O
  `id` é a chave do "já vi": não mude o `id` de novidade publicada.
- **Vídeo:** link https. O YouTube toca dentro do app (sem cookie) e os capítulos pulam para o tempo; outro link abre fora.

## Comandos (em `app/`)

- `node scripts/novidades/gerar.mjs` lê esta pasta e grava `src/novidades/gerado/novidades.ts` (vai no commit). Rode depois de criar
  ou editar um arquivo daqui. O jest (`src/novidades/conteudo.test.ts`) falha se esquecer, se um arquivo tiver problema
  (campo desconhecido, data diferente da do nome, `id` repetido, permissão que não existe, link para rota que não existe)
  ou se houver `.md` com nome fora do formato.
- `node scripts/novidades/pendentes.mjs [ramo]` lista os PRs mesclados (merges do `git log`, sem rede) desde a novidade
  publicada mais recente (sem nenhuma publicada, a mais recente de todas) que ainda não aparecem em nenhum `prs:` desta pasta,
  com a pontuação de cada um e "ENTRA" ou "fora". Sem argumento usa a `origin/main` (ou a `main`).

## Regra do fluxo (pontuação automática, Gustavo, 14/12/2026)

Cada PR ganha pontos pelo ramo e pelos arquivos que muda (`pontuar` em `scripts/novidades/pendentes.mjs`):

| O quê | Pontos |
| --- | --- |
| Ramo `feat/` ou `front/` | 2 |
| Ramo `fix/` | 1 |
| Mexe em `app/src/` (tela ou regra do app) | 2 |
| Mexe em `api/src/main/` | 1 |
| Só documentação, testes, e2e ou CI | 0 (sempre) |

**Com 3 pontos ou mais, entra:** o PR inclui um arquivo aqui com `status: publicado` e o número dele em `prs`. Vários PRs do
mesmo assunto podem dividir uma novidade (uma por assunto, não uma por PR). Destaque (`destaque: true`) só na mais importante
do lote. Quem mescla confere com o `pendentes.mjs`: nenhum PR com "ENTRA" pode ficar sem novidade. Um PR que escapou ou entrou
sem querer se resolve à mão, citando-o no `prs:` de uma novidade do assunto.
