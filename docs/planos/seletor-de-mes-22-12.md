# Seletor de mês: grade, atalhos e período

Situação: Em andamento · Onde: branch `seletor-de-mes-22-12` · Atualizado: 22/12/2026

## Objetivo
Em Financeiro, trocar de mês sem rolar uma lista, vendo quantas cobranças cada mês tem, com o seletor sempre no mesmo lugar e a
borda sempre inteira.

## Decisões
| # | Decisão | Valor | Quem decidiu |
| --- | --- | --- | --- |
| 1 | Partes numa borda só | realce 4 px para dentro (1 da borda + 3 de folga), igual nas três partes; largura do texto mais longo | Gustavo |
| 2 | Popover | atalhos e grade 3 × 4; "Escolher período" troca o conteúdo no mesmo lugar; folha de baixo no celular | Gustavo |
| 3 | Contagem | `GET /financeiro/cobrancas/meses`: os filtros da lista menos o vencimento, uma chamada; se falhar, a grade fica sem números, sem apagar mês e sem limite de ano | Gustavo; contrato do coordenador |
| 4 | Anos | do primeiro ao último mês da resposta, sempre com o ano atual e o do mês em vigor; as setas ‹ › param no mesmo limite, com o motivo | Gustavo; o ano em vigor é do Claude |
| 5 | "Voltar para este mês" | saiu: o atalho "Este mês" faz o mesmo, e o botão empurrava os vizinhos | Claude; a confirmar |
| 6 | Lançamentos | o período saiu do painel e virou o seletor do topo, sem "Próximos 7 dias", sem contagem e sem chip; intervalo aberto numa ponta só pelo endereço | Claude; a confirmar |
| 7 | Onde não entra | Visão geral e Exportar CSV (janela de 3, 6 ou 12 meses, não um mês), Números (seis meses fixos), Início, ciclo e aluno (andam num calendário de dias), Agenda (outras frentes abertas nos arquivos) | Claude |
| 8 | Barra de rolagem | o estilo fino vale para tudo o que rola na web, respeitando "Barras de rolagem escuras" | Gustavo |

## Passos
- [ ] 1. API: contagem por mês, com teste entre duas consultorias — commit/run: —
- [ ] 2. App: `dominio/seletorDeMes`, `ui/SeletorDeMes`, Cobranças e Lançamentos — commit/run: —
- [ ] 3. Mesmo defeito em outros controles: botão dentro do `Campo` e anel do `BotaoDividido` — commit/run: —
- [ ] 4. Testes de tela (`seletor-de-mes.spec.ts`, 390 a 3440 px), regras e Ajuda — commit/run: —

## Fora do escopo
- Agenda: abrir a mesma grade no título da visão Mês, quando as frentes de lá fecharem.
- Os guias em PDF da Ajuda: saem do gerador na próxima subida.

## O que ficou para trás
- Nada até aqui.
