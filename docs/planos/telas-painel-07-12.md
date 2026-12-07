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

## Fora do escopo
- Capturas de tela (não pedidas). Push e PR (só quando o Gustavo mandar).

## O que ficou para trás
- Decisões do Gustavo: (1) Aviso: com o menu aberto sobra faixa à direita (~136 px em 1920, ~776 em 2560, ~1.592 em 3440); o bloco segue colado à lista (decisão de 06/12). Centralizar exige trocar o `alignSelf` em `BlocoComPrevia` e rever `tela-larga-configuracoes.spec`. (2) Regras: o 3º grupo se chama "O aluno marcou ou escreveu" (a "Nota no treino" é nota escrita). (3) "Peso mudou" fica em "Dados do aluno" embora compare respostas do questionário. (4) Editor: em janela de 1280 (área ~993) fica lista suspensa + formulário + aba "Prévia" (3 colunas só com ~1600 de janela); a aba não virou "Ver prévia" porque outros specs clicam nela. (5) Editor sem teto: em 3440 o formulário chega a ~2.200 px. (6) Padrões do acompanhamento em 1920: uma fase por linha com a prévia ao lado, em vez da grade 2×2 (voltar: `CICLO_MINIMO` = 572).
- Design system: `EscolhaEmFolha` parece desabilitada (a folha do link usa `EscolhaSuspensa`); levar `InterruptorComMotivo` e `ContadorDeCaracteres` para `ui/`.
- Não verificado: temas claro/escuro/areia só pelos tokens (sem captura, como pedido); leitor de tela real; aparelho nativo.
