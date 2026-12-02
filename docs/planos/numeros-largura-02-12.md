# Números do treinador: teto de 1440 px e mês nos cartões (02/12)

Situação: Pronto, commit local · Onde: branch `claude/numeros-largura-675dcc` (saída de a8f1ff7d) · Atualizado: 02/12/2026

## Objetivo
Pedido do Gustavo de 02/12, só app, sem API:
1. Em tela muito larga (2560 com a "Largura do conteúdo" Automática) os cartões e as tabelas ficavam espalhados, com
   números pequenos no meio de muito espaço vazio. A tela passa a parar em ~1440 px, centralizada, em qualquer largura.
2. O cartão "Atrasadas" do topo conta só o mês atual, e a "Equipe hoje" soma as atrasadas de hoje, também de meses
   anteriores: o cartão mostrava "—" e a tabela "1". Os títulos passam a dizer o mês.

## Decisões
| # | Decisão | Valor | Quem decidiu |
| --- | --- | --- | --- |
| D1 | Teto da tela | `Tela largura={LARGURA_DA_TELA}` (1440, constante local em `numeros.tsx`, sem token novo); abaixo de 1800 a `Tela` mantém o teto também na Automática (`larguraMaximaDoConteudo`). Substitui o D1 de `numeros-01-12.md` | Gustavo (02/12) |
| D2 | Títulos dos cartões | "No prazo em <mês>" e "Atrasadas em <mês>", com o mês por extenso do `mes` da API (`nomeDoMes` de `dominio/agendaCalendario`); sem mês válido, "no mês atual" | Gustavo (02/12) |
| D3 | Detalhe do cartão "Atrasadas" | "Só as com prazo em <mês>" no lugar do "No mês atual", que repetia o título | Agente (02/12), a confirmar |

## Passos
- [x] 1. Teto e títulos em `app/src/app/treinador/numeros.tsx` — commit: este lote
- [x] 2. e2e `numeros.spec.ts`: rótulos com "em novembro" (mês do fixture) e 2560 com o conteúdo ≤ 1440 e centralizado
- [x] 3. Capturas antes e depois (1366, 1920, 2560, claro e escuro) em `C:\Users\gusta\Documents\capturas\numeros-largura-02-12`

## Fora do escopo
- Regra da API (`NumerosService`): não muda.
