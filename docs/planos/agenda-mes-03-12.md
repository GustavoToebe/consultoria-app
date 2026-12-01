# Agenda do Início mostra o mês (lote-03-12)

Situação: Em andamento · Onde: branch `agenda-mes-03-12` (worktree `consultoria-app-agenda-mes`, saída da `origin/main` 20fc691b, já com o lote-01-12) · Atualizado: 01/12/2026

Fonte: pedido do Gustavo em 01/12/2026 (conversa, "LOTE-03-12"). Validade: vale enquanto `dominio/agendaDoInicio.ts`, `treinador/painel/CartaoAgendaDoInicio.tsx` e `useAgendaDoInicio.ts` não mudarem; confira o commit da base. **Nada sobe sem o ok do Gustavo.**

## Objetivo
O cartão "Agenda" da página inicial do treinador deixa de mostrar "Próximos 14 dias" e passa a mostrar o MÊS, no estilo do widget de agenda do celular.

## Decisões (pedido do Gustavo, 01/12)
| # | Decisão | Valor |
| --- | --- | --- |
| D1 | Janela | cabeçalho com o nome do mês ("Dezembro") e todos os dias com compromisso de hoje até o fim do mês |
| D2 | Hoje | o dia de hoje sempre aparece; vazio mostra "Nada agendado" |
| D3 | Virada do mês | nos últimos 7 dias do mês, continua no mês seguinte com o cabeçalho dele ("Janeiro"), como o widget |
| D4 | Tela | rolagem dentro do cartão (altura máxima); mesma estética de hoje (coluna do dia à esquerda, barra colorida do tipo, horário com o formato do lote-01-12); "Ver agenda completa" continua |
| D5 | Aparelhos | celular e PC, claro e escuro, com e2e e capturas |
| D6 | Fuso | conferir se a hora mostrada é a de Brasília (America/Sao_Paulo) no cartão do Início, na Agenda completa e no app do aluno: no print do Gustavo os compromissos apareciam às 02:00–03:00 e 04:30–05:30. Se estiver 3 h adiantada, é defeito de fuso (corrigir com teste), não de formato |

## Passos
- [ ] 1. Plano e README (coordenador) — commit: —
- [ ] 2. T-001 fuso: auditoria da hora mostrada (API e app, treinador e aluno) e correção com teste, se houver defeito — commit: —
- [ ] 3. T-002 cartão do mês: regra pura em `dominio/agendaDoInicio.ts` com teste, janela em `useAgendaDoInicio.ts`, cartão em `CartaoAgendaDoInicio.tsx`, e2e e capturas (claro/escuro, celular e PC) — commit: —
- [ ] 4. Verificação (tsc, lint, jest, e2e das telas tocadas; `mvn` só se a API mudar) e relatório — commit: —

## Fora do escopo
Agenda completa e editor (só o cartão do Início); paginação (lote-03-12 à parte).

## O que ficou para trás
(a preencher na entrega)
