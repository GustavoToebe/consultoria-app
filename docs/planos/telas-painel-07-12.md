# Telas do painel do treinador, rodada de 07/12

Situação: Entregue no branch, aguardando o Gustavo (sem push nem PR) · Onde: branch `front/telas-painel-07-12` (worktree `consultoria-app-telas-painel`, saída da `origin/main` 97c49850; sem push nem PR até o Gustavo mandar) · Atualizado: 07/12/2026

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
- [x] 1. Regras de atenção (A) — commit `de87e279`; e2e `telas-painel-regras-07-12` verde em 1280, 1920 e 2560
- [x] 2. Aviso para quem sumiu e layout comum das Configurações (B, mais Marca, Contato, Recebimento, Lembretes e Padrões) — commit `788bc522`; e2e `telas-painel-aviso-07-12` e `telas-painel-configuracoes-previa-07-12` verdes (a 2ª após corrigir o seletor do h1 do Lembretes)
- [x] 3. Editores de questionário (C) — commit `93c53d7f`; e2e `telas-painel-editor-questionario-07-12` verde
- [x] 4. Modal do link de inscrição (D) — commit `03cd7add`; e2e `telas-painel-link-inscricao-07-12` verde
- [x] 5. typecheck limpo; lint 0 erros (10 avisos antigos em arquivos não tocados); jest completo 715 suítes e 17.684 testes; e2e dos 22 specs tocados e vizinhos: 369 passaram, 24 pulados (specs antigos só de celular), 0 falhas após o ajuste do seletor — evidência local, sem run de CI
- [x] 6. Decisões D6–D11 aplicadas — commits `53a0576f` (dois grupos nas Regras) e `7487b078` (editor: formulário até 1000, prévia 520–720, barra na largura do conjunto). Rodada final local, só o tocado, 1 worker (pedido de poupar CPU): typecheck limpo; lint 0 erros; jest dos arquivos relacionados 186 suítes e 1.869 testes verdes; e2e 266 passaram, 23 pulados (specs antigos só de celular), 0 falhas, em 1280, 1920 e 2560. Jest completo e demais e2e ficam com a CI do PR. Evidência local; a do PR e a do deploy entram abaixo quando existirem

## Fora do escopo
- Capturas de tela (não pedidas). Push, PR e merge só com a autorização do Gustavo (dada em 07/12 para esta branch, sem force).

## Decisões do Gustavo depois da entrega (07/12)
| # | Decisão | Valor |
| --- | --- | --- |
| D6 | Aviso em telas muito largas | aceito como está (bloco colado à lista, sobra à direita) |
| D7 | Regras de atenção em dois grupos | "Na atualização" (Nota até um número, Nota que caiu, Resposta Sim, Peso mudou) e "No app" (Poucos dias com treino, Item marcado, Nota no treino). Conferido no `AvaliadorDeAtencao.java`: "Peso mudou" vem da atualização (compara a resposta de peso com a da atualização anterior) |
| D8 | Editor de questionário em 1280 | lista suspensa + formulário + aba "Prévia", aceito |
| D9 | Editor: largura | formulário com teto de ~1000, prévia de 520 até ~720, o que sobrar é respiro à direita, sem centralizar; barra com a largura do conjunto |
| D10 | Padrões do acompanhamento em 1920 | uma fase por linha com a prévia ao lado, aceito |
| D11 | `EscolhaEmFolha` parece desabilitada; `InterruptorComMotivo` e `ContadorDeCaracteres` para `ui/` | só pendência (README, Pendências soltas); nada alterado |

## O que ficou para trás
- Design system: ver as duas pendências do D11 no README (Pendências soltas, "Telas do painel (07/12)").
- Não verificado: temas claro/escuro/areia só pelos tokens (sem captura, como pedido); leitor de tela real; aparelho nativo.
