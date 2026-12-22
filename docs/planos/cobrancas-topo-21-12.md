# Cobranças: o topo de filtros numa linha

Situação: Em andamento · Onde: branch `cobrancas-topo-21-12` · Atualizado: 21/12/2026

## Objetivo
Em Financeiro › Cobranças, ver e trocar o mês e a situação sem abrir o painel, com o número de cobranças de cada situação à
vista. "Filtrando" e o contador do "Filtros" passam a falar só do que veio do painel.

## Decisões
| # | Decisão | Valor | Quem decidiu |
| --- | --- | --- | --- |
| 1 | Topo | busca, mês, segmentado com contagem, Filtros, Exportar CSV e Nova cobrança avulsa numa linha; duas linhas em telas médias; no celular, uma parte por linha e o segmentado rola na faixa | Gustavo |
| 2 | Situação e mês | o segmentado é o filtro de situação; nem ele nem o mês viram chip, contam no "Filtros" ou saem com "Limpar filtros" | Gustavo |
| 3 | Painel | Situação só com Canceladas, Estornadas, Renegociadas e Contestadas; o vencimento saiu do painel | Gustavo |
| 4 | A receber × Inadimplentes | A receber = em aberto (a vencer + vencidas); Inadimplentes = em aberto com vencimento antes de hoje, em Brasília (a de hoje não entra) | regra que já valia no código |
| 5 | Inadimplentes respeita o mês | antes o atalho tirava o mês (C5 de 30/11); agora o número do segmento é o da lista. A lista por aluno aparece em "Todos os meses" sem outro filtro | decorre da decisão 2; a confirmar |
| 6 | Próximos 7 dias | ficou na lista do mês, porque o "Vencendo" do Início abre a aba com ele | Claude; a confirmar |
| 7 | Contagens | vêm em `GET /financeiro/cobrancas` (`contagens`): cobranças, com os mesmos filtros menos a situação | Claude |
| 8 | Exportar CSV | `GET /financeiro/exportacao/cobrancas`, com os parâmetros da lista; acima de 5.000 linhas a API recusa e pede um filtro menor | Claude |

## Passos
- [ ] 1. API: contagens e exportação do filtrado, com teste entre duas consultorias — commit/run: —
- [ ] 2. App: topo, painel, "Filtrando", ⓘ com as regras e cache só em memória — commit/run: —
- [ ] 3. Testes de tela (`financeiro-cobrancas-topo.spec.ts`, 390 a 3440 px), regras e Ajuda — commit/run: —

## Fora do escopo
- Lançamentos, Visão geral e Recebimento online (outras frentes).
- Os guias em PDF da Ajuda: saem do gerador na próxima subida.

## O que ficou para trás
- Nada até aqui.
