# Rodada 2 do APK (01/12)

Situação: Em andamento · Onde: branch `rodada-apk-2-01-12` (worktree própria, base `be46ab01`, sem commit) · Atualizado: 01/12/2026

## Objetivo
Itens da rodada 2 de testes do APK pedidos pelo Gustavo em 01/12. Cada item tem a sua seção abaixo; outras frentes da rodada podem acrescentar a delas.

## Item 5-decisão: botão principal da divisão com o treino já concluído

### Decisões
| # | Decisão | Valor | Quem decidiu |
| --- | --- | --- | --- |
| 1 | Divisão com o treino de HOJE concluído (qualquer resultado) | Principal "Ver resumo" (mesma rota do "Ver resumo" do selo, `caminhoDaConclusao`); "Começar treino" desce a secundário com o texto "Treinar de novo"; "Reabrir" fica onde estava | Gustavo |
| 2 | Em andamento / sem começar | "Continuar: <exercício>" / "Começar treino", como antes | Gustavo |
| 3 | Conclusão de outro dia; treino reaberto | Não muda o principal; reaberto volta a "Continuar" | Gustavo |
| 4 | "Treinar de novo" com tudo marcado | Não aparece (antes também não havia "Começar"); fica só "Ver resumo" (e "Abrir o treino" na web larga) | Executor (sem regra nova de dados) |
| 5 | Efeito do "Treinar de novo" | O mesmo do botão de antes: com série marcada abre o 1º exercício por fazer; sem série, passa pelo `comecar` (painel se outro treino está em andamento, grava o início se ainda não houver) e abre o 1º exercício. Não cria execução nova, não apaga nem reabre a conclusão | Executor (mantido) |

### Passos
- [x] 1. Regra pura `app/src/dominio/acaoDaDivisao.ts` (`acaoPrincipalDaDivisao`) com jest — commit: —
- [x] 2. Tela do dia (`sessao/[uid]/index.tsx`): principal "Ver resumo" + "Treinar de novo"; o cartão do resumo deixa de repetir o "Ver resumo" (`ConcluirTreino semVerResumo`) — commit: —
- [x] 3. Web larga (`treino.tsx`, `TreinoDaDivisao`): selo "Treino concluído", "Ver resumo" principal e "Treinar de novo" — commit: —
- [x] 4. E2e `aluno-voltar-e-feito.spec.ts` (390, 1280 e a web larga) e capturas `capturas-divisao-concluida-01-12.spec.ts` (360, 390 e 1366; claro e escuro; os três estados) em `Documents/capturas/rodada-apk-2-01-12/depois/divisao-*.png` — commit: —

### O que ficou para trás
- Depois de "Treinar de novo" a barra do treino em andamento não aparece (o treino concluído não conta como em andamento, `treinoIniciado`): risco aceito, só rótulo e hierarquia mudaram.
