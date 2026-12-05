# Manutenção coletiva na lista de Alunos e "Liberar acesso pelo e-mail" em lote

Situação: Em andamento · Onde: branch `manutencao-coletiva` (base `origin/main` 106d3354, sem push) · Atualizado: 05/12/2026

## Objetivo
O treinador libera o acesso ao app dos alunos antigos e dos importados em lote, e faz as manutenções comuns (acesso, tags, responsável, questionário, situação) numa única folha "Manutenção coletiva", em vez de quatro botões soltos. O botão solto "Sem acesso ao app" sai da lista.

## Decisões
| # | Decisão | Valor | Quem decidiu |
| --- | --- | --- | --- |
| M1 | Sem migration de backfill e sem liberar acesso automático na importação | O acesso de antigos e importados é liberado pelo treinador, em lote, com auditoria e resumo (uma migration criaria conta em todas as instâncias sem decisão de ninguém; e-mail digitado errado daria acesso a outra pessoa; desfazer a planilha com conta criada é arriscado) | Gustavo, 05/12 |
| M2 | O plano e o consumo contam alunos ativos, não acesso | A cobrança não muda | Gustavo, 05/12 |
| M3 | E-mail repetido na consultoria (aluno ativo ou não, sem conta, não anonimizado; revisão de 05/12): nenhum dos dois ganha conta; e-mail já em `usuario`: pula | Resposta com contagens, sem nome nem e-mail em log | Gustavo, 05/12 |
| M4 | Sem migration nova: a "nunca pausar" já existe (V124, `aluno.pausa_automatica_nunca`) | Reaproveitada | Claude, 05/12 |
| M5 | Mais de 100 alunos: o cliente fatia em chamadas de até 100 e soma os resumos | A API continua com `LIMITE = 100` | Gustavo, 05/12 |

## Contrato (back ↔ app)
Todas em `/alunos/lote/*`, ids de outra consultoria ou fora de "só os próprios alunos" = 404 para o lote inteiro (como hoje); anonimizado nunca é reativado nem ganha acesso; auditoria por alteração, sem dado sensível.
- `POST /acesso/liberar {alunoIds}` (`ALUNO_CONVITE`) → `{selecionados, liberados, jaTinhamAcesso, semEmail, emailEmUso, emailRepetidoNaSelecao, inativosOuDesativados, anonimizados}` (reaproveita `AcessoAutomaticoDoAluno.liberarPeloEmail`; levam o telefone guardado; auditoria `ALUNO_ACESSO_LIBERADO` por aluno).
- `POST /acesso/desativar {alunoIds}` (`ALUNO_CONVITE`): motivo MANUAL, encerra sessões; pula quem não tem conta ou já está desativado.
- `POST /acesso/reativar {alunoIds}` (`ALUNO_CONVITE`; aluno em `ATRASO` exige também `FINANCEIRO_ALTERAR`, senão 403 antes de qualquer efeito).
- `POST /pausa-automatica {alunoIds, nunca}` (`FINANCEIRO_ALTERAR`, financeiro ligado).
- `POST /tags {alunoIds, modo: ADICIONAR|REMOVER|SUBSTITUIR, tagIds}` (`ALUNO_ALTERAR`; `SUBSTITUIR` com lista vazia limpa).
- `POST /reativar {alunoIds}` (`ALUNO_ALTERAR`; respeita `LimiteDoTreinador` e o limite de alunos ativos do plano, recusa anonimizado, conta quantos ficaram de fora por limite). `POST /desativar` (inativar) continua como está.
- Já existem e não mudam: `/convites`, `/responsavel`, `/questionario`.

## Passos
- [x] 1. Plano (este arquivo) e linha no README — commit: pendente (sem commit em 05/12)
- [x] 2. Parte 0: tirar o botão "Sem acesso ao app" e ajustar a Ajuda (guia gerado, se houver) — commit: —
- [x] 3. API: `acesso/liberar` com testes de integração — evidência: `ManutencaoColetivaIntegrationTest` e `ArquiteturaTest` verdes por `mvn -o test -Dtest=...` (sem `verify` completo)
- [x] 4. API: demais rotas do lote (acesso desativar/reativar, pausa, tags, reativar) com testes — commit: —
- [x] 5. App: regra pura `dominio/manutencaoColetiva.ts` com teste (fatiar em 100, somar resumos, opções por permissão) — commit: —
- [x] 6. App: folha "Manutenção coletiva" (substitui `AcoesEmLote`), botão "Liberar acesso dos N importados" no resultado da importação, e2e — commit: —
- [ ] 7. (aberto: `mvn verify` completo e e2e completa por rodar; typecheck, lint, jest 17.612 e e2e das 4 specs 74/74 verdes) `mvn verify`, typecheck, lint, jest, e2e (`convites-em-lote`, `tags-de-aluno`, `acesso-aluno`, o fluxo novo), capturas 390 e 1280 claro e escuro, AGENTS.md e Ajuda — evidência: —

## Fora do escopo
- Migration de backfill e liberação automática na importação (M1).
- Mexer em `CartaoAcesso.tsx`, `dominio/acessoAoApp.ts` ou `AcessoAutomaticoDoAluno` (frente "entrada do aluno + cartão Acesso", `entrada-e-acesso-ajustes`): se for preciso, fica para depois dela.

## Merge e deploy (atenção)
- Pode conflitar com a frente de entrada e acesso em `AGENTS.md` e `docs/planos/README.md`; as demais frentes do dia mexem em `docker-compose.yml`, `.env.example` e `application.yml`, que esta não toca.

## O que ficou para trás
- Importação simples e completa não devolvem os ids dos alunos criados: o botão "Liberar acesso dos N importados" só existe na assistida (que já libera ao criar). Falta isso no contrato da API.
- Erro que trava a fatia: ATRASO sem `FINANCEIRO_ALTERAR` em desativar/reativar acesso dá 403 para as 100 da fatia (regra do individual); o app só explica o motivo.
- Desativar/reativar acesso em lote fazem várias consultas por aluno (reaproveitam `AcessoDoAlunoService`): lento perto de 100, não errado.
- Sem teste: o 503 da pausa com o financeiro desligado e o caminho de corrida do `emailEmUso`.
- `e2e/marketing/videos/gestao-b.marketing.ts` (roteiro de vídeo) ainda usa o botão "Sem acesso ao app" e "Ações em lote".
- Contraste alto e tema areia não conferidos; nativo não visto.
