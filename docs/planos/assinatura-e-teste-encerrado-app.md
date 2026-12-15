# Assinatura pelo app e teste encerrado

Situação: Em andamento · Onde: branch `feat/assinatura-teste-app` (PR #285) · Atualizado: 14/12/2026

## Objetivo
O administrador assina um plano pelo app quando o teste de 7 dias acaba (ou está acabando) e o app bloqueia sozinho o teste vencido, sem esperar a Central. Contrato 6.7 e 6.7.1 da Central; detalhes técnicos em `docs/integracao-central.md` (4.1 e 4.2).

## Decisões
| # | Decisão | Valor | Quem decidiu |
| --- | --- | --- | --- |
| D1 | Linha local de teste sem contratação | `direitos_locais.contratacao_id` anulável (V156, número provisório: renumerar no merge com a `main`); a primeira contratação da Central (provisionamento, PUT ou sincronização) adota a linha de forma atômica, e depois de vinculada só a mesma contratação grava | revisão independente de 14/12 |
| D2 | Corte local do teste | Só `TRIAL` do plano `TESTE` vencido expira sozinho no app; `TRIAL` de outro plano (criado pelo operador) segue liberado (contrato 6.7.1); `BLOQUEADA` com `TESTE_ENCERRADO` bloqueia sempre | revisão independente de 14/12 |
| D3 | Quem assina | Só o administrador (acesso total): `POST /minha-conta/assinatura` dá 403 `PERMISSAO_NEGADA` a quem tem só `CONTA_LER`; ver planos e pagar seguem por `CONTA_LER` | revisão independente de 14/12 |
| D4 | Termos no teste encerrado | `GET /termos` e `POST /termos/aceite` entram na lista do administrador (`AcessoSoAssinaturaInterceptor`) | revisão independente de 14/12 |
| D5 | CORS | `Idempotency-Key` em `allowedHeaders` | revisão independente de 14/12 |
| D6 | Repetição da assinatura no app | A chave de idempotência da tentativa é mantida em status 0 e em qualquer 5xx (502 e 503 incluídos) e trocada nas respostas 4xx | revisão independente de 14/12 |

## Passos
- [x] 1. Assinatura pelo app e bloqueio por teste encerrado (API, app, docs) — commit: eb945435
- [x] 2. Correções da revisão independente (D1 a D6) — commit: — (alterações locais, sem commit)
- [ ] 3. CI do PR verde, renumerar a V156 no merge com a `main` e acertar as contagens de migration nos testes — commit/run: —

## Fora do escopo
- Exceção de rotas para `ATRASO_PAGAMENTO` (pendência abaixo).
- Assinatura anual (a Central responde 422 `ANUAL_INDISPONIVEL`).

## O que ficou para trás
- Todas as sobras estão em "Pendências soltas" do README, com origem neste arquivo.
