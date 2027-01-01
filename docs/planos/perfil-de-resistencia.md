# Perfil de resistência: o treinador prescreve e o aluno executa

Situação: Em andamento · Onde: branch `perfil-de-resistencia` · Atualizado: 31/12/2026

## Objetivo
O treinador pede, por exercício ou por série, como dividir o peso entre os pontos do movimento. O aluno vê o pedido e registra o que fez.

## Decisões
| # | Decisão | Valor | Quem decidiu |
| --- | --- | --- | --- |
| D1 | Formato | `perfilDeResistencia {divisao?: [{nome, percentual?}], recado?}` no exercício e na série; sem migration | Pedido (lista de pontos); Claude (nomes das chaves) |
| D2 | Série × exercício | O objeto da série ("Mudar só nesta") vale no lugar do do exercício, sem mesclar; mudar o do exercício depois não mexe nela | Claude |
| D3 | Nomes e explicação | Iniciais Em cima, No meio, Embaixo (no lugar de Alongado, Meio, Encurtado); o treinador renomeia (até 20 letras, conferido no servidor). Em cima pesa mais no começo, no meio no meio, embaixo no final: curva, desenho e explicação seguem a posição, não o nome | Gustavo, 29/12 |
| D4 | Ponto sem número ou com 0% | Guardado, conta zero, fora do resumo e do PDF; no lançamento do aluno aparece ("Treinador pediu 0%") | Gustavo, 29/12 |
| D5 | Percentual | Inteiro de 0 a 100, soma 100 na publicação; o passo de 5 é do controle | Gustavo, 29/12 |
| D6 | Troca de exercício (alternativa do dia, editor, todas as sessões, Over) | O perfil sai: foi escrito para o aparelho que saiu. No editor, avisa na hora com "Desfazer" | Gustavo, 29/12 |
| D7 | Pacote do aluno | O app desatualizado recusa plano com chave que não conhece. A API só manda o campo quando o app pede (`GET /aluno/painel?perfilDeResistencia=true`); sem pedir, o plano vai sem o perfil e o aluno treina e registra normalmente. O perfil só aparece com a API publicada (30/12) | Claude |
| D8 | Cardio | Não aceita perfil | Claude |
| D9 | Limites | 6 pontos, nome 20, recado 120 | Claude |
| D10 | Para quais séries | A divisão é do exercício e vale para todas. "Mudar só nesta" é opção discreta em cada série; num bloco de séries iguais, o app pergunta qual e separa a escolhida. Sai o "Vale para / Só algumas séries". No Simples vale para todas; mudar uma é do Avançado | Gustavo, 29/12 (bloco: Claude) |
| D11 | Trocar o nome do ponto ou ter mais pontos | Renomear: sim (D3). De 2 a 6 pontos: "Adicionar ponto" (sem nome, no fim) e "Editar pontos" (nome, ordem, remover). Remover não redistribui. Desenho, curva, atalhos e "Onde pesa mais" só com três. Publicado e histórico não mudam | Pedido da PR 2, 31/12; o mínimo de 2 só na tela: Claude |
| D12 | Atalhos | Descendente (em cima), U invertido (meio), Ascendente (embaixo): 100% num ponto. Linear não vira atalho | Gustavo, 29/12 |
| D13 | Lançamento do aluno | Só digitar o peso de cada ponto de um lado, sem grade de anilhas; vale qualquer peso até o limite. Grava a soma dos dois lados em kg e a montagem com um suporte por ponto | Gustavo, 29/12; só digitar: Saraiva, 30/12 |
| D14 | Back-off | O percentual da WS em cada ponto, numa sugestão só com um "Usar": a que dá para montar com as anilhas cadastradas; sem elas, a conta exata. É ela que o ✓ grava | Saraiva, 30/12. Ponto tão leve que a montagem daria zero ou mais que o dobro fica na conta exata: Claude |
| D15 | "Onde pesa mais" | Braço deitado pesa mais: começo = em cima, meio = do meio, final = de baixo. Vale a imagem | Gustavo, 29/12 |
| D16 | Histórico | O peso por ponto com o nome que valia naquele treino ("Cada lado: 20 kg em cima · 10 kg no meio"), mesmo renomeado depois. Sem campo novo: o suporte gravado já guarda o nome do dia. Vale antes de publicar | Gustavo, 29/12 |
| D17 | Alavanca | Sai de tudo: editor, pedido, validação, PDF, Ajuda e "Carga e ajustes". O que o aluno já gravou continua no histórico, num grupo próprio; a série nova não copia a posição | Saraiva, 30/12 |
| D18 | Soma | Precisa dar 100%; a tela mostra quanto falta ou passou | Gustavo, 29/12 |
| D19 | Desenho parado | A posição inicial: braço de cima deitado, do meio na diagonal, de baixo reto para baixo, no editor e na folha. Só "Onde pesa mais" gira, com o título e nada embaixo | Saraiva, 30/12 |
| D20 | Pedido na folha | Etiqueta "Treinador pediu N%" na cor de ação, exceção pedida à regra de só a ação principal levar a cor | Saraiva, 30/12 |
| D21 | Carga de trabalho de hoje | Com ela preenchida, a WS ainda não feita já mostra o peso de cada ponto pelo pedido, com "Usar"; o ✓ direto grava a divisão, e o back-off sai em cada ponto. A WS seguinte repete a divisão feita na anterior. A carga da última vez, a WS feita só com o total e o peso digitado na caixa da série não viram divisão | Gustavo, 30/12; WS seguinte e o que fica de fora: Claude |

| D22 | Cluster e Rest-pause | O peso de cada ponto é montado uma vez, no começo da série, e vale para todas as etapas; a montagem fica na série, sem migration; o servidor confere o total com as etapas que a usam | Gustavo, 30/12 |
| D23 | Etapa com % própria | Não herda o total montado: segue a sugestão dela | Claude, a confirmar |
| D24 | Mudar a montagem depois de registrar | Com etapa por fazer, o novo total vale dali em diante e o feito não muda. Sem nenhuma por fazer é correção: as que usavam o total de antes acompanham | Claude, a confirmar |
| D25 | Quando a divisão cai | Sem etapa por fazer e sem nenhuma feita com o total montado, ficam só a máquina e os ajustes; histórico, "Ver treino", PDF e última vez só mostram as anilhas se alguma etapa feita usou o total | Claude, a confirmar |
| D26 | Placas com pedido por ponto | Placas seguem sem divisão. Aviso "Seu treinador pediu o peso por ponto", um por exercício, com "Lançar em kg"; o já gravado em placas fica | Pedido da PR 2, 31/12 |
| D27 | Exercício fora da biblioteca | O editor avisa que o aluno vê o pedido só em texto, com "Adicionar à biblioteca" | Pedido da PR 2, 31/12 |
| D28 | "Minha máquina não divide o peso" | Na folha do peso por ponto. Fica na máquina do aluno (`semDivisao`, sincronizado, sem internet também) e numa cópia em cada série feita, então desmarcar depois não reescreve o histórico. O total digitado fica, a série já lançada por ponto não muda e "Dividir o peso" volta atrás. Vale por máquina, não por exercício | Pedido de 28/12; os detalhes: Claude, a confirmar |
| D29 | Pedido × feito | A API manda `divisaoPedida` em cada série do histórico, lida da versão do plano que foi executada, com a mesma permissão da montagem. "Ver treino" e Treinos concluídos: quadro Pedido e Feito; histórico: a linha "Pedido". Exercício trocado no dia não mostra pedido. No PDF fica só "Máquina sem esse ajuste" | Pedido de 28/12; os detalhes: Claude, a confirmar |

## Passos
- [ ] 1. API: formato, validação na publicação, cópias, rótulos do Over e o campo no pacote do aluno — commit: —
- [ ] 2. Regras puras do app (`dominio/perfilDeResistencia`), cópias, PDF e tolerância no `formatoDoPacote` — commit: —
- [ ] 3. Editor do treinador (`treinador/treino/PerfilDeResistencia`, e2e `perfil-de-resistencia.spec.ts`), com os três pontos, os atalhos e o desenho de 29/12 — commit: —
- [ ] 4. Ajuda e novidade do treinador — commit: —
- [ ] 5. Aluno: peso por ponto, back-off, "Onde pesa mais" e Ajuda (`dominio/pesoPorPonto`, e2e `perfil-no-treino-do-aluno.spec.ts`) — commit: —
- [ ] 6. O que o treinador vê depois (pedido × feito, D29) e "Minha máquina não divide o peso" (D28) — commit: —

PR #588. Telas aprovadas pelo Gustavo em 30/12, que liberou o merge com a CI verde e a revisão separada.

29/12: `main` juntada no ramo (com "Prescrição no envio" e "Carga e ajustes") e "Seletor de resistência" passou a se chamar "Alavanca de resistência" (o formato gravado não mudou).

30/12: decisões de 29/12 (D2, D3, D10, D11, D16 a D18) aplicadas sobre a base `perfil-de-resistencia`, sem commit. O histórico por ponto aparece em "Por divisão" e "Por dia" (aluno e ficha do treinador), no PDF das cargas, no histórico do exercício do aluno, no "Ver treino" e nos Treinos concluídos. Verificado só o relacionado: jest (501 suítes; a única falha, em `AlunoProvider.execucao`, passou sozinha: 35/35), 3 classes Java (19 testes) e os specs das telas mexidas. Typecheck, lint e suítes completas ficam para o lote.

30/12: os 7 pedidos do Saraiva (D13, D14, D16, D17, D19, D20 e a faixa da série com "Cada lado") aplicados sobre o lote 6. Sai em PR próprio, com CI inteira e revisão separada.

31/12: Cluster e Rest-pause por ponto (D22 a D25), sem migration e sem commit. Verificado: 3 classes Java da execução (vermelho antes da correção), jest do que mudou e das telas do aluno e do treinador, e2e do aluno e do treinador relacionados e capturas em 390 e 1366, claro e escuro. Faltam o ok nas telas, a revisão independente e as suítes completas.

31/12: número de pontos e avisos (D11, D26 e D27), só no app: sem API, sem migration e sem commit. Verificado: jest do que mudou e das telas do aluno e do treinador, e2e dos dois specs do perfil, de placas e do "Adicionar à biblioteca", casos novos 5 vezes, capturas em 360, 390 e 1366 (claro, escuro, areia e meia-noite). Faltam o ok nas telas, os geradores (novidades e Ajuda do assistente) e as suítes completas.

31/12: telas do número de pontos aprovadas pelo Gustavo, com ajustes: "Adicionar à biblioteca" no aviso, "Editar pontos" mais curto, e "Repetições" e "10%" sem quebrar em 360 px. Sem commit.

31/12: "Minha máquina não divide o peso" (D28) e pedido × feito (D29), sem migration e sem commit; a API ganha campos opcionais (`semDivisao` na máquina e na montagem, `divisaoPedida` no histórico) e sobe antes do app ou junto. Verificado: typecheck, lint, jest do que mudou, classes Java da execução e dos aparelhos, e2e das telas do aluno e do treinador mexidas e capturas em 360, 390 e 1366, claro e escuro. Falta a revisão independente (contrato do envio do treino) e a suíte completa.

## O que as decisões de 29/12 deixam como está
- Os três pontos são só o começo: desde 31/12 a máquina tem de 2 a 6 (D11).
- O aluno só lança por ponto em exercício da biblioteca e em kg: em placas (com aviso, D26) e na prévia o pedido vai em texto (Cluster e Rest-pause passaram a lançar em 31/12, D22).
- O back-off sai ponto a ponto só quando a WS de hoje tem a mesma divisão; com "Mudar só nesta" diferente, vale a conta pelo total.
- O histórico não traz o ponto que ficou sem peso, e o treinador sem a permissão de dado sensível vê só o total.
- Recorde, ranking e volume usam os dois lados somados: dividir diferente não separa o recorde.

## Fora do escopo
- Novo critério de recorde por divisão em %: recordes seguem por máquina e posição.

## O que ficou para trás
- App de treinador desatualizado que abre e salva o plano apaga o campo (basta recarregar a página).
- Cluster e Rest-pause por ponto (31/12): a API sobe antes do app ou junto, porque a anterior recusa a montagem nessas séries.
- A prévia "Ver como o aluno" não mostra o aviso de placas: nela não se registra.
- Com 2, 4, 5 ou 6 pontos não há explicação de onde cada um pesa: o app só conhece a posição dos três.
- Quem usava a alavanca passa a gravar sem ela: os registros novos formam outro grupo de comparação (o recorde antigo continua no histórico).
- Aba antiga que continua aberta e edita uma série já marcada com "Máquina sem esse ajuste" tira a marca daquela série. Sem camada de compatibilidade: recarregar a página resolve.

Revisão de 31/12: corrigida a reescrita de etapa feita no meio da série; linha só com a montagem não conta como registro no painel. Pendências baixas: (1) apagar e redigitar a carga da única etapa que usa o total perde a divisão (a série simples já é assim); (2) deixar um lado só na montagem mantém o total antigo nas etapas.
