# Over: ajustes rápidos de custo, controle e confiança (item 98)

Situação: Em andamento · Onde: branch `ia-ajustes-rapidos-98` · Atualizado: 02/01/2027

## Objetivo
O Over falha menos, para quando a pessoa manda, cobra uma vez só, gasta menos por mensagem e deixa medir e voltar atrás.

## Decisões
| # | Decisão | Valor | Quem decidiu |
| --- | --- | --- | --- |
| 1 | Família de ferramentas do plano | Pelo classificador (`ALTERACAO TREINO` ou `DIETA`); só as propostas do outro saem | Claude, a confirmar |
| 2 | Proposta "editada" | Item não encontrado escolhido, ou rascunho salvo de novo até 7 dias depois de aplicar (rotina diária, só pela data, sem cópia do plano); desfazer conta como recusada | Claude, a confirmar |
| 3 | Disjuntor | 5 falhas passageiras seguidas, 1 minuto, em memória por instância | Pedido e Claude |
| 4 | Sem índice único no `pedidoId` | A trava de um turno por conversa já impede a corrida, e índice em tabela que existe quebraria a publicação azul e verde | Claude |
| 5 | Validade do cache | Continua 5 minutos; medir pede modelo real e ordem do dono | Gustavo |

## Passos
- [ ] 1. Código, testes e docs dos 10 pontos — commit/run: — (no PC, sem compilar nem testar; só eslint no app)
- [ ] 2. CI, revisão (permissão, crédito e banco) e lote — commit/run: —
- [ ] 3. Medir depois de publicado: média de `tokens_entrada`, `tokens_saida`, `tokens_lidos` e `tokens_gravados` de `agente_mensagem` por `modelo` e `forca`, com as chaves `ferramentas-por-conversa` e `cache-do-texto-fixo` desligadas e ligadas — commit/run: —

## Fora do escopo
- Tirar as propostas em pergunta só de consulta (mais economia; mudaria o comportamento).
- Mudar a franquia de créditos e a validade do cache.
- Comparar o classificador novo com modelo real (`instrucao-anterior` volta a versão 1).

## O que ficou para trás
- Envio repetido não devolve alunos sugeridos, tela de destino nem "Guardar isso?" (não são gravados).
- Uma proposta posterior do Over no mesmo plano marca a anterior como editada.
