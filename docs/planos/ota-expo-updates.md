# Atualização OTA com expo-updates

Situação: Em andamento · Onde: branch `expo-updates` · Atualizado: 30/11/2026

## Objetivo
Os alunos instalam um APK só, que recebe sozinho as próximas correções de JavaScript (como a dos comentários no Android, PR #118) sem precisar de APK novo.

## Decisões
| # | Decisão | Valor | Quem decidiu |
| --- | --- | --- | --- |
| 1 | `runtimeVersion` | política `fingerprint` (muda sozinha quando algo nativo muda) | Gustavo, 30/11 |
| 2 | Canais | `preview` (APK de teste) e `production` (lojas e APK dos alunos); cada perfil de build aponta para o seu; `development` sem canal | Gustavo, 30/11 |
| 3 | Quando confere | ao abrir (`ON_LOAD`), sem esperar (`fallbackToCacheTimeout: 0`): baixa em segundo plano e aplica na abertura seguinte; sem internet segue normal | Gustavo, 30/11 |
| 4 | Ordem de entrega | PR do `expo-updates` antes do APK que vai para os alunos; o APK com o hotfix sai só depois dele (se o PR travar, sai só com a correção e o OTA vai depois) | Gustavo, O6 de 30/11 |

## Passos
- [x] 1. Configuração: `runtimeVersion`, `updates` e canais — branch `expo-updates`
- [ ] 2. `npx expo install expo-updates` (lockfile) e `eas update:configure` conferido — commit: —
- [ ] 3. tsc, lint, jest e PR com CI verde — PR: —
- [ ] 4. APK de preview (canal `preview`) instalado e teste real: publicar uma mudança pequena no `preview`, reabrir o APK e confirmar o recebimento; reverter a mudança de teste — build/update: —
- [ ] 5. AGENTS.md (quando dá OTA, comando e como reverter) — feito junto do passo 1

## Fora do escopo
Rollout por porcentagem (o `update:republish` tem `--rollout-percentage`, a conferir quando for preciso), publicação automática pela CI e OTA na web (a web sai pelo deploy).

## O que ficou para trás
- Publicar no canal `production` só depois do teste no `preview`; nenhuma publicação de produção neste lote.
