# Deploy sem queda (Fase 0 do Plano-Mestre de 14/12)

Situação: App ✅ pronto para subir · Central: PR #64 aberto (aguarda merge do Gustavo e primeira troca na VPS) · Onde: `lote/zero-downtime` (app) e `lote/zero-downtime` (central, PR #64) · Atualizado: 14/12/2026

## Objetivo
Deploy da API sem 502: dois slots, desligamento gracioso e Caddy com health check; PWA sem cache longo em `/sw.js` e `/version.json`.

## Decisões
| # | Decisão | Valor | Quem decidiu |
| --- | --- | --- | --- |
| 1 | Blue-green | `consultoria-api-a`/`b`, alias `consultoria-api`; troca sobreposta só sem migration nova (com migration: para e sobe, com aviso) | Plano-Mestre; guarda de migration por achado do `revisor` |
| 2 | Graceful | `server.shutdown: graceful`, 30 s de fase, `stop_grace_period: 35s` | Plano-Mestre |
| 3 | Caddy | `/_expo/static/*` imutável sem fallback do app; `/sw.js` e `/version.json` no-store; resto no-cache | Plano-Mestre |
| 4 | `-XX:AOTCache` | **Não adotado**: treinar o cache exige banco (Flyway sobe no start) | Claude, a confirmar pelo Gustavo |

## Passos
- [x] 1. App: `application.yml`, `docker-compose.yml`, `deploy-local/Caddyfile`, AGENTS.md
- [x] 2. Central (PR #64): scripts, compose, `.modelo`, `web.Caddyfile`, testes (release, compose, proxy) e docs; revisão do `revisor` com B1/I1/I2/I3 corrigidos
- [ ] 3. VPS (só com o OK do Gustavo, comando a comando): mergear o PR #64, atualizar o checkout, primeira troca à mão (`atualizar.sh consultoria api <sha>`, em `tmux`) e só depois trocar o `consultoria.caddy`

## O que ficou para trás
- Migrations precisam ser compatíveis com a versão anterior só no caminho sobreposto; com migration há queda curta e conhecida.
- Dois agendadores rodam juntos por ~1 min na troca (filas com `skip locked`; `PausaAutomaticaDeAcesso` e a fase de preparo de `LembretesDeCobranca` não foram lidas).
- Cache de autenticação (lote 1C) dá até 10 s de defasagem entre as duas instâncias.
- A primeira troca usa imagem sem desligamento gracioso; fontes em `/assets/` perderam `immutable`; Prometheus raspa instâncias alternadas durante a sobreposição.
- Testes de proxy dependem de tempo e podem oscilar na CI.
