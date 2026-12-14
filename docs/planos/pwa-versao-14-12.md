# PWA: "Instalar o app" e aviso de versão nova (14/12)

Situação: Em andamento · Onde: branch `lote/pwa-versao` · Atualizado: 14/12/2026

## Objetivo
Na web, oferecer "Instalar o app" no lugar certo (cartão, menu lateral do treinador) e avisar quando sai uma versão nova
do app, sem recarregar por cima de alteração não salva nem no meio do treino do aluno. No app instalado do aluno, o aviso
da atualização pelo ar (OTA) aparece no Início, fora do treino.

## Decisões
| # | Decisão | Valor | Quem decidiu |
| --- | --- | --- | --- |
| 1 | "Depois" na barra de versão nova | Esconde até a próxima tela ou por 30 minutos (D20/D21) | A confirmar pelo Gustavo |
| 2 | Barra de versão nova no aluno web | Oculta (barra e janela obrigatória) em `/aluno/treino` e `/aluno/sessao/*` | A confirmar pelo Gustavo |
| 3 | Versão obrigatória (`versaoMinima`) | Desligada: o `version.json` sai com `versaoMinima: null`; a janela existe mas é inerte | Revisão do lote 1B |

## Passos
- [ ] A. "Instalar o app": regra pura `dominio/instalacaoDoApp.ts`, `pwa/CartaoInstalarPwa` (Aparência e preferências; no Início e no convite com "Agora não", 30 dias neste aparelho) e `ItemInstalarNoMenu` (rodapé do menu lateral do treinador). O redirecionamento do aluno no Android para o APK está pronto e inerte: `GET /publico/configuracao` não envia `androidApkUrl` (pendência de API) — commit: —
- [ ] B. `/version.json`: `scripts/pos-export-pwa.mjs` grava `dist/version.json` (`{versao, versaoMinima}`) e a meta `overtraining-version` no `index.html`; `pwa/useVersaoNova` compara as duas (ao montar, a cada tela, ao voltar o foco e a cada 5 min). Cabeçalho `no-store` do Caddy fica no lote zero-downtime — commit: —
- [ ] B. Barra de atualização (`pwa/BarraAtualizacaoPwa`, montada no `app/_layout.tsx`): "Atualizar" passa por `GuardaDeSaida.guardaAtiva()` ("Sair sem salvar?") antes de tirar o Service Worker e os caches do app e recarregar; oculta nas rotas de treino do aluno — commit: —
- [ ] B. Aviso OTA do aluno (`aluno/useAtualizacaoOtaDoAluno`, `aluno/inicio/AvisoDeAtualizacaoDoAluno` montado em `app/aluno/index.tsx`): só no app instalado, fora de treino e descanso; fecha o repositório (espera a fila) antes de reiniciar — commit: —

## Fora do escopo
- `androidApkUrl` no `GET /publico/configuracao` (API): sem ele o aluno no Android vê o PWA.
- Cabeçalhos de cache do `index.html` e do `version.json` no proxy: lote zero-downtime.

## O que ficou para trás
- Folhas com rascunho que não registram a guarda de saída: o "Atualizar" recarrega sem perguntar nelas.
- Na web a barra só sabe a rota: descanso ou treino em andamento vistos de outra aba ainda mostram a barra, e o `repositorio.fechar()` do chave-valor não espera a fila (a barra fica fora do `AlunoProvider`; `shortcut:` em `BarraAtualizacaoPwa.tsx`).
- Na web, a mídia do treino concluído que ainda não subiu vive só em memória (`offline/arquivoDeMidia.web.ts`): um "Atualizar" fora das rotas de treino a perde (sai como "não está mais neste aparelho").
- Janela de versão obrigatória sem foco preso (`shortcut:`); prender antes de ligar `versaoMinima`.
- Antes de ligar `versaoMinima`, conferir no proxy de produção os cabeçalhos de cache do `index.html` e do `version.json`.
- E2e `instalar-o-app-14-12` e `versao-do-app-14-12` ainda não rodaram.
