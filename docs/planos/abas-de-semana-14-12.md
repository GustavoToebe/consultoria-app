# Abas de semana no padrão das opções da dieta

Situação: Em andamento · Onde: branch `front/abas-de-semana` · Atualizado: 14/12/2026

## Objetivo
As semanas do treino (2 a 8, `treino-semanas-14-12.md`) usam a mesma faixa das opções da refeição: círculo com o número,
"Semana 1", a métrica "19 séries" e o "+ Nova semana" tracejado logo depois, sempre visível (também com uma semana). Some o
"Adicionar semana" solto e o "Remover semana N" vermelho em linha própria. Nenhuma regra de semana muda.

## Decisões
| # | Decisão | Valor | Quem decidiu |
| --- | --- | --- | --- |
| 1 | Peça | `ui/AbasDasOpcoes` (já compartilhada com a dieta do aluno) + o chip tracejado extraído da dieta para `ui/MarcadorDeOpcao` como `NovaAba`; a dieta fica idêntica | Gustavo (pedido) |
| 2 | Métrica | total de séries da semana pela mesma conta do Resumo da semana (`resumoDoTreino(...).series`); vale também no modo Simples | sessão |
| 3 | Dica do "+ Nova semana" | "Começa como cópia da Semana N" (N = a semana aberta, a regra do `adicionarSemana`); no limite, desabilitado com "Máximo de 8 semanas" | Gustavo (pedido) |
| 4 | "…" | só na aba aberta e só com 2 semanas ou mais (como a dieta); uma ação: "Remover semana N", com a confirmação de hoje. O pedido falava também em "…" no hover das outras abas: a peça da dieta não tem, e pelo teclado a aba em foco já é a aberta | sessão (desvio anotado) |
| 5 | Leitura | prop `leitura`: sem o "+ Nova semana" e sem o "…" | Gustavo (pedido) |
| 6 | "Ver como o aluno" | não muda aqui: a folha é do Plano-mestre. Hoje a prévia mostra só a semana sugerida, sem trocar; avisado à Coordenação, que passa ao Plano-mestre | Coordenação 14/12 |

## Passos
- [ ] 1. `NovaAba` em `ui/`, dieta usando ela sem mudar nada — commit: —
- [ ] 2. `AbasDeSemanaDoTreino` sobre `AbasDasOpcoes`, sempre visível, métrica, "…" e leitura — commit: —
- [ ] 3. Leitura: a visualização vira o `EditorDeTreino` com `leitura` (Frente 1, outra sessão); aqui só `leitura={!!leitura}` depois do merge dela — commit: —
- [ ] 4. e2e `abas-de-semana.spec.ts` + specs da dieta e da faixa vazia do editor — commit: —

## Fora do escopo
- Duplicar/renomear semana (não existem hoje).
- "…" no hover das abas não abertas (decisão 4).

## O que ficou para trás
- —
