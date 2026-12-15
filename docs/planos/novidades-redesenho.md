# Novidades: página e janela de entrada redesenhadas

Situação: Concluída em 15/12/2026 · Onde: main (PRs 282, 283 e 317) · Atualizado: 14/12/2026

## Objetivo
A página "Novidades" vira uma tela de leitura (filtros na lateral, linha do tempo por mês e dia, cartões com "Ler mais") e a janela de entrada mostra uma novidade por vez. Nenhuma regra muda: o que conta como vista, "Lembrar amanhã" (antigo "Ver amanhã"), "Entendi" (antigo "Já vi") e os filtros seguem como eram. Inclui a correção das aspas com barra (`\"`) no leitor das novidades (PR 282, já em produção).

## Decisões
| # | Decisão | Valor | Quem decidiu |
| --- | --- | --- | --- |
| 1 | Largura total da página | até 1300 px, centrada; filtros 240, feed 760, "Neste mês" 240 (só de ~1304 px de área útil) | pedido do Gustavo |
| 2 | "Neste mês" | mês do calendário de Brasília; tocar num número aplica só o filtro de tipo (o feed segue com todos os meses) | leitura literal do pedido |
| 3 | "Só não vistas" | usa uma foto dos ids não vistos ao ligar, para a lista não encolher ao rolar | Claude |
| 4 | Cor dos tipos | Novidade azul, Melhoria violeta (identificação), Correção verde (`sucesso`) | pedido do Gustavo |
| 6 | Colunas da grade | cartão de no mínimo 500 px, até 4 colunas (3440 dá 4); sem teto de 720, o texto do corpo segue em 72ch | Claude (o pedido dizia 520 a 720 e 3 colunas) |
| 7 | Áreas | lista fixa `AREAS_DAS_NOVIDADES`; forma única, ex.: "Treino", nunca "Treinos" | pedido do Gustavo |
| 5 | Selo "N destaques" da janela | em `acaoNoTopo` da Folha, para o nome do diálogo continuar "O que há de novo" | Claude |

## Passos
- [x] 1. Aspas sem barra no leitor + título dos feedbacks semanais — PR 282, main `73e85141`, deploy 49430835273
- [x] 2. Regras puras (`regras.ts`, `coresDoTipo.ts`, `regrasDaJanela.ts`) e jest
- [x] 3. Página e janela, e2e escritos (`novidades.spec.ts`, `novidades-janela.spec.ts`) — typecheck, eslint e jest ✅
- [x] 4. e2e das Novidades (`novidades`, `novidades-janela`) e guarda `sem-faixa-vazia` nas rotas de Novidades (1280 a 3440): 39 passaram; 1 falhou por premissa errada do teste ("Marcar todas" fica desligado quando tudo já foi visto, regra de sempre), corrigido e coberto por teste novo; reexecutados e verdes
- [x] 5. PR 283, CI verde, merge (`58858009`), deploy 49441000352
- [x] 6. Grade larga (15/12): a página usa a largura toda (filtros 260 | grade de 1 a 4 colunas | resumo 280), data no cabeçalho do cartão, áreas só com itens + "Mostrar todas as áreas", lista fixa de áreas validada no teste dos arquivos, "Treinos" → "Treino". Guarda `sem-faixa-vazia` sem exceção nas 5 larguras: verde. PR 317, main `369da3d1`, deploy 49509951271 (`bee00c46`, com sucesso). O spec da janela "Esc e ✕" em 390 estourou 60 s com a máquina a 100% de CPU e passou com timeout maior.

## Fora do escopo
- Imagem no corpo: o `markdown.ts` não aceita imagem de propósito; só vídeo.
- Rolagem voltando ao topo ao trocar de novidade na janela: pede prop nova na Folha.

## O que ficou para trás
- Nada renderizado nem capturado antes do PR (sem screenshots, como pedido).
