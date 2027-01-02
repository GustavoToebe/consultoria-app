# Instalador do Windows numa janela só

Situação: Em andamento · Onde: branch instalador-uma-janela · Atualizado: 02/01/2027

## Objetivo
Instalar e atualizar o app de computador sem cliques: uma janela escura que diz o que está acontecendo e abre o app no fim.

## Decisões
| # | Decisão | Valor | Quem decidiu |
| --- | --- | --- | --- |
| 1 | Telas do instalador | Duas situações numa janela só: "Instalando o Overtraining…" e "Tudo certo. Abrindo…" | Gustavo (prévia aprovada) |
| 2 | App aberto (instalador aberto à mão) | Nunca fechado calado: há texto em folha e renovação de sessão só na memória. Mesma versão (ou mais nova instalada): só abre. Versão nova: uma pergunta OK/Cancelar. Fechado: sem clique. Atualizador (`/P /R /UPDATE`, `/S /UPDATE`) não muda | Revisão independente do PR 710 |
| 3 | Por cima de versão anterior | Nunca desinstala antes; versão instalada mais nova só é aberta | Sessão |
| 4 | WebView2 | Embutido (cerca de 1,8 MB), sem janela de download | Sessão |
| 5 | Executável preso | O instalador falha (`AllowSkipFiles off`) em vez de deixar pular o arquivo | Revisão independente do PR 710 |

## Passos
- [x] 1. Modelo próprio do NSIS, janela e cenários na CI (`.github/workflows/instalador.yml`) — commit 7c8e99f1f, run 53343794017 verde
- [ ] 2. Revisão independente do que mexe na atualização — PR 710 reprovado na primeira revisão; correções (decisões 2 e 5) feitas, aguardando commit, CI e nova revisão
- [ ] 3. Versão no piloto — —

## Fora do escopo
- Instalador do Mac.

## O que ficou para trás
- Ao trocar a versão do CLI do Tauri, comparar `desktop/src-tauri/instalador/modelo.nsi` com o modelo novo (ver `desktop/README.md`).
- Só o piloto prova: computador sem WebView2, escalas acima de 100%, Windows 10 e a atualização real a partir da versão publicada.
