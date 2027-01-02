# Instalador do Windows numa janela só

Situação: Em andamento · Onde: branch instalador-uma-janela · Atualizado: 02/01/2027

## Objetivo
Instalar e atualizar o app de computador sem cliques: uma janela escura que diz o que está acontecendo e abre o app no fim.

## Decisões
| # | Decisão | Valor | Quem decidiu |
| --- | --- | --- | --- |
| 1 | Telas do instalador | Duas situações numa janela só: "Instalando o Overtraining…" e "Tudo certo. Abrindo…" | Gustavo (prévia aprovada) |
| 2 | App aberto | Fechado sem perguntar | Sessão (consequência do "sem cliques") |
| 3 | Por cima de versão anterior | Nunca desinstala antes; versão instalada mais nova só é aberta | Sessão |
| 4 | WebView2 | Embutido (cerca de 1,8 MB), sem janela de download | Sessão |

## Passos
- [ ] 1. Modelo próprio do NSIS, janela e cenários na CI (`.github/workflows/instalador.yml`) — commit/run: —
- [ ] 2. Revisão independente do que mexe na atualização — —
- [ ] 3. Versão no piloto — —

## Fora do escopo
- Instalador do Mac.

## O que ficou para trás
- Ao trocar a versão do CLI do Tauri, comparar `desktop/src-tauri/instalador/modelo.nsi` com o modelo novo (ver `desktop/README.md`).
- Só o piloto prova: computador sem WebView2, escalas acima de 100%, Windows 10 e a atualização real a partir da versão publicada.
