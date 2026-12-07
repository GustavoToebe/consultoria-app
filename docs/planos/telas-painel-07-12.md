# Telas do painel do treinador, rodada de 07/12

Situação: Em andamento · Onde: branch `front/telas-painel-07-12` (worktree `consultoria-app-telas-painel`, saída da `origin/main` 97c49850; sem push nem PR até o Gustavo mandar) · Atualizado: 07/12/2026

## Objetivo
Cinco telas do painel do treinador (web) no padrão das telas largas já ajustadas (sem faixa vazia, alinhado ao menu, prévia fixa), com os componentes e tokens do tema. Só visual e organização: nenhuma regra, API ou dado muda.

## Decisões
| # | Decisão | Valor | Quem decidiu |
| --- | --- | --- | --- |
| D1 | Regras de atenção em grupos com título; cartão ligado com realce; resumo "N de 7 ligadas"; "Como funciona" sticky à direita | pedido de 07/12 | Gustavo |
| D2 | Aviso para quem sumiu: duas colunas pela largura da ÁREA do item (≥ ~1000 px), formulário até ~760 px, prévia 360–420 px sticky; vale pelo layout comum das Configurações | pedido de 07/12 | Gustavo |
| D3 | Editores de questionário: índice ~240 · formulário flexível · prévia 520–600, sem teto, sticky; barra de status fixa; índice vira lista suspensa < ~1280, prévia vira "Ver prévia" < ~1024 | pedido de 07/12 | Gustavo |
| D4 | Modal "Configurar o link de inscrição" em seções; "Gerar novo link" como perigo com confirmação | pedido de 07/12 | Gustavo |
| D5 | Execução: 4 frentes com arquivos disjuntos em paralelo (A regras, B aviso e layout das Configurações, C editor de questionário, D modal); e2e rodados em sequência pela sessão principal, 1280, 1920 e 2560 | sessão | Claude |

## Passos
- [ ] 1. Regras de atenção (A) — commit/run: —
- [ ] 2. Aviso para quem sumiu e layout comum das Configurações (B) — commit/run: —
- [ ] 3. Editores de questionário (C) — commit/run: —
- [ ] 4. Modal do link de inscrição (D) — commit/run: —
- [ ] 5. typecheck, lint, jest dos tocados e e2e das telas em 1280, 1920 e 2560 — commit/run: —

## Fora do escopo
- Capturas de tela (não pedidas). Push e PR (só quando o Gustavo mandar).

## O que ficou para trás
- (preencher na entrega)
