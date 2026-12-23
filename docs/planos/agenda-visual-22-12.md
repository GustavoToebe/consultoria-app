# Agenda: etapa visual

Situação: Em andamento · Onde: branch `agenda-etapa2-22-12` · Atualizado: 22/12/2026

## Objetivo
Ler o dia, a semana, o mês e o ano de relance: cada item com hora, tipo e estado, sem área vazia e sem esconder quantos há. Etapa 2 do pedido da Agenda (a 1, sem piscar, já está na `main`; a 3 e a 4 têm frente própria).

## Decisões
| # | Decisão | Valor | Quem decidiu |
| --- | --- | --- | --- |
| V1 | Horário da grade | Preferência do aparelho, 6h às 22h por padrão; fora dele recolhido, aberto quando há item | Gustavo (pedido) |
| V2 | Agrupar atualizações | Ligada por padrão, a partir de 3 no mesmo dia, só no Mês (a Semana tem o "+N") | Pedido; o "a partir de 3" é da execução |
| V3 | Onde ficam V1 e V2 | Grupo "Exibição" do painel "Filtros da agenda", só no PC; não contam como filtro nem vão ao endereço | Execução |
| V4 | Degraus do Ano | 1, 2 a 3, 4 a 6, 7 ou mais, com legenda | Execução |
| V5 | Dia sem item de dia inteiro | A área da direita some e a grade usa a largura toda (regra "sem faixa vazia", 08/12) | Execução |
| V6 | Semanas do Mês no PC | Só as que têm dia do mês (4 a 6): a altura da semana que sai vira mais um item por célula | Execução |
| V7 | Lateral em 3440×1440 | Com um mini calendário só (pedido), sobra espaço embaixo de "atrasadas"; aceito com motivo em `e2e/sem-faixa-vazia/rotas-a.ts` | Execução, pelo pedido |

## Passos
- [x] 1. Itens, Dia, Semana, Mês, Ano, hoje, horário de trabalho, lateral e números — commit/run: —
- [x] 2. Canto "Dia todo" da Semana, seta no lugar de "Expandir", faixa com rolagem até 40% da janela e faixas das horas recolhidas (pedido `agenda-dia-todo`; branch `agenda-dia-todo-22-12`; `e2e/agenda-dia-todo.spec.ts`) — commit/run: —. Conferido em capturas: recolhida e aberta com 30 (1280 a 3440), madrugada, foco na seta, lista do dia, 390 e tema escuro (1366); claro areia e contraste alto não foram conferidos

## Fora do escopo
- Consulta, retorno e avaliação como tipo: o compromisso não tem tipo na API (etapa 3). Hoje os ícones são os dos tipos que existem.
- Atualização concluída na Agenda: a API só manda as abertas (`PROXIMAS`); o ✓ aparece nos compromissos realizados.

## O que ficou para trás
- Em 1280 px a célula do Mês corta "11 atualizações" em "11 atualiza…"; o nome inteiro está no nome acessível e na lista que abre.
- `ui/Calendario` (campos de data) ainda marca hoje com o traço; a Agenda usa o círculo.
