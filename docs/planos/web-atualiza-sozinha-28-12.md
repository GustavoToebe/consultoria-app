# Web atualiza sozinha (PR 1 de "todo mundo na versão atual")

Situação: Em andamento · Onde: branch `web-atualiza-sozinha` · Atualizado: 28/12/2026

## Objetivo
No navegador e no PWA, a versão nova entra sem a pessoa tocar em "Atualizar", num momento em que nada se perde. App de
computador, Android e iOS não mudam. Sobe depois do hotfix "digitou, salvou" (`digitou-salvou.md`).

## Decisões
| # | Decisão | Valor | Quem decidiu |
| --- | --- | --- | --- |
| 1 | Momentos de trocar | Abertura sem toque, volta de 2 min ou mais em segundo plano, próxima tela; quem estava ocupado, assim que termina. Só em `/aluno` e `/treinador` (link público guarda o código em memória); a troca automática não apaga Service Worker nem caches | Pedido de 28/12; 2 min e só área logada a confirmar |
| 2 | Barra "Nova versão" | Só depois de 30 min sem conseguir trocar, ou depois de duas trocas que não pegaram | Pedido; 30 min a confirmar |
| 3 | Treino esquecido (90 min sem série, a regra do "Ainda treinando?") | Não segura a troca: está gravado no aparelho | Claude, a confirmar |
| 4 | Sinal de ocupado | `plataforma/ocupado` (marcas) mais o que a página mostra (`pwa/sinaisDeUso`) | Claude |
| 5 | Chamadas em curso | `fetch` contado em `pwa/sinaisDeUso`, sem mexer no `api/cliente` (frente da versão) | Claude |

## Passos
- [x] 1. Troca automática, sinal de ocupado e jest relacionado — commit/run: — (sem commit)
- [ ] 2. Juntar com o hotfix na `main` e rodar `e2e/troca-automatica-28-12.spec.ts` e `e2e/versao-do-app-14-12.spec.ts` (escritos, ainda não rodados) — commit/run: —
- [ ] 3. Conferir em aparelho real (Android Chrome e iPhone, PWA instalado) — commit/run: —

## Fora do escopo
- Número de versão crescente, bloqueio de APK e "Procurar atualização" nos Ajustes: PRs 2 e 3.
- OTA no app nativo no mesmo momento seguro: PR 4.

## O que ficou para trás
- Digitado em campo de busca numa tela que continua montada segura a troca até a próxima abertura.
- Mídia só em memória (sem IndexedDB) e rascunho do "Salvar treino" seguram a troca enquanto a aba viver.
- A troca que não pegou fica registrada só no aparelho (`overtraining:trocaDeVersao` e console): não vai ao servidor.
