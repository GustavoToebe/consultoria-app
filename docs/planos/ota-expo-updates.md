# Atualização OTA com expo-updates

Situação: Em andamento · Onde: branch `expo-updates` · Atualizado: 30/11/2026

## Objetivo
Os alunos instalam um APK só, que recebe sozinho as próximas correções de JavaScript (como a dos comentários no Android, PR #118) sem precisar de APK novo.

## Decisões
| # | Decisão | Valor | Quem decidiu |
| --- | --- | --- | --- |
| 1 | `runtimeVersion` | política `fingerprint` (muda sozinha quando algo nativo muda) | Gustavo, 30/11 |
| 2 | Canais | `preview` (APK de teste) e `production` (lojas e APK dos alunos); cada perfil de build aponta para o seu; `development` sem canal. O `production` gera AAB para a loja, então o APK dos alunos sai do perfil `apk-alunos` (`extends` `production`, `distribution: internal`, `buildType: apk`, canal `production`) | Gustavo, 30/11; perfil por revisão da O9 |
| 3 | Quando confere | ao abrir (`ON_LOAD`), sem esperar (`fallbackToCacheTimeout: 0`): baixa em segundo plano e aplica na abertura seguinte; sem internet segue normal | Gustavo, 30/11 |
| 4 | Ordem de entrega | PR do `expo-updates` antes do APK que vai para os alunos; o APK com o hotfix sai só depois dele (se o PR travar, sai só com a correção e o OTA vai depois) | Gustavo, O6 de 30/11 |

## Passos
- [x] 1. Configuração: `runtimeVersion`, `updates` e canais — branch `expo-updates`
- [x] 2. `expo-updates ~57.0.29` instalado (pela `eas update:configure`) e a configuração conferida — commit: `19d0618e`
- [x] 3. tsc, lint e PR com CI verde — PR: #119 (o jest roda na CI do PR)
- [ ] 4. APK de preview (canal `preview`) instalado e teste real: publicar uma mudança pequena no `preview`, reabrir o APK e confirmar o recebimento; reverter a mudança de teste — build/update: —
- [x] 5. AGENTS.md (quando dá OTA, comando e como reverter) — commit `19d0618e`
- [ ] 6. APK dos alunos (perfil `apk-alunos`, canal `production`) — build: —

## Fora do escopo
Rollout por porcentagem (o `update:republish` tem `--rollout-percentage`, a conferir quando for preciso), publicação automática pela CI e OTA na web (a web sai pelo deploy).

## O que ficou para trás
- Publicar no canal `production` só depois do teste no `preview`; nenhuma publicação de produção neste lote.
