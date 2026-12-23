# Miúdos da auditoria de 22/12

Situação: Em andamento (implementado, sem commit) · Onde: branch miudos-22-12 · Atualizado: 22/12/2026

## Objetivo
Fechar quatro sobras da auditoria dos planos: o "Ajustar regra" abrir a regra do ponto, a Ajuda atrasada, código sem uso e o
repasse das variáveis da Kiwify no compose local.

## Decisões
| # | Decisão | Valor | Quem decidiu |
| --- | --- | --- | --- |
| D1 | Granularidade do "Ajustar regra" | `?regra=<tipo>`: rola até o cartão do modelo, com anel e foco (web). Modelo com várias perguntas mostra todas no mesmo cartão | executor |
| D2 | Kiwify no compose local | Variável sem valor (`NOME:`): só passa o que estiver no `.env`; ausente, vale o padrão do `application.yml`. `.env.example` já tinha as três (sem segredo) e não mudou | executor |

## Passos
- [x] 1. "Ajustar regra" abre a tela no cartão da regra do ponto (item 12) — commit/run: —
- [x] 2. Ajuda: visualização somente leitura, "Mover para outra sessão…", cardio no editor (item 13) — commit/run: —
- [ ] 3. PDFs dos guias (`node scripts/guias/gerar.mjs`), uma vez, na integração — commit/run: —
- [x] 4. Código sem uso: `FaixaDoModelo`, `AVISO_DO_MODELO`, `maisUsadas`, `MINIMO_DE_MAIS_USADAS`, `resumoDasOrientacoes`, `graficoDaAgua` antigo de `dominio/aguaDoDia` e `textoDaAguaDoDia`, que só ele usava (item 15) — commit/run: —
- [x] 5. `docker-compose.yml` repassa `TREINOS_PAGAMENTOS_KIWIFY_*` (item 16) — commit/run: —

## Evidências (22/12, sem commit, base cba44c28a)
- `tsc --noEmit`, `eslint` dos tocados e `docker compose config -q`: sem erro.
- jest relacionado: 3977 de 3978; a falha foi tempo esgotado em `TrocarSoHoje` com a máquina carregada, e o arquivo sozinho passa (12/12).
- e2e (porta 8957): pontos de atenção, regras de atenção (e ficha), telas-painel-regras, Ajuda (2) e treino concluído/notas: 243/243.
- Invalida: mudança em `ModeloDaRegra`, `TelaRegrasDeAtencao`, `PontosDeAtencao` ou `ajuda/conteudo.ts`.

## Fora do escopo
- `docs/planos/README.md` (a sessão principal tira as pendências resolvidas).

## O que ficou para trás
- O foco no cartão da regra é só na web.
