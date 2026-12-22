# Treino concluído: nunca com 0 séries, um selo só e cartão de compartilhar

Situação: Em andamento · Onde: branch `treino-concluido-21-12` (worktree `consultoria-app-concluido`) · Atualizado: 21/12/2026

## Objetivo
O aluno só conclui o treino com pelo menos 1 série marcada, no app e na API. A tela "Mandou bem!" mostra um selo só por estado ("Treino completo" ou "Fiz em parte · X de Y séries"), o cartão de compartilhar traz só números que existem e os botões ficam em grade alinhada, com foto (usar, câmera, trocar, remover) em duas colunas iguais.

## Decisões
| # | Decisão | Valor | Quem decidiu |
| --- | --- | --- | --- |
| D1 | Concluir exige pelo menos 1 série marcada (regra já combinada) | App: botão desabilitado com "Marque pelo menos uma série"; API recusa | Gustavo (21/12) |
| D2 | Um selo só: "Treino completo" (verde) ou "Fiz em parte · X de Y séries" (âmbar suave); o "✓ Concluído" solto no topo sai | Pedido do Gustavo | Gustavo (21/12) |
| D3 | Cartão só com números que existem: duração (≥ 1 min), volume (> 0), séries (> 0); sem "—" nem "0"; um número só fica maior | Stories 9:16 e Feed 4:5 distribuídos (marca no topo, "Nº treino" grande no centro, números embaixo, "via Overtraining" no rodapé) | Gustavo (21/12) |
| D4 | Botões: "Compartilhar nos Stories" largo; grade 2 colunas iguais (Baixar imagem, Copiar texto, Publicar na comunidade, Mais opções); privacidade em lista com ícones | Pedido do Gustavo | Gustavo (21/12) |
| D5 | Foto: "Usar minha foto" e "Câmera" em 2 colunas iguais; com foto, "Trocar foto" e "Remover foto"; câmera pede permissão só ao tocar e, se negada, mostra mensagem com "Abrir configurações"; foto fica só no aparelho, sem EXIF/GPS | Pedido do Gustavo | Gustavo (21/12) |
| D6 | Sessão só-guia (Aquecimento e FS, nenhuma série pede registro) conclui sem série marcada, mas não conta como treino com carga na frequência, no XP, no painel nem na comunidade. Opção (a): coluna `sessao_concluida.so_guia boolean NOT NULL DEFAULT false` (migration aditiva V183 provisória, `compativel` no classificador; renumerar no merge). Os 27 registros antigos ficam `false` e continuam contando; nada é apagado | API: `SessaoConcluidaService.receber` grava `so_guia` e `IndiceVersao.sessaoSoGuia` decide; filtro `so_guia = false` nas contagens. App: o botão "Concluir treino" deve valer o mesmo critério por sessão (hoje `ehSerieSomenteGuia` olha a série, não a sessão); recusa da API = `RECUSADO` `SEM_SERIES_MARCADAS` | Gustavo (21/12) |

## Passos
- [ ] T1. Causa dos treinos concluídos com 0 séries: por onde passaram (lista do dia, "Mover para hoje", data passada, offline) e fechar todos os caminhos no app.
- [ ] T2. API: recusar conclusão (COMPLETA ou PARCIAL) sem série marcada da mesma sessão, com cuidado com a ordem da fila offline; teste de integração. Feito no working tree (sem commit): recusa `SEM_SERIES_MARCADAS`, exceção da sessão só-guia (D6) e V183; run da CI: pendente.
- [ ] T3. Tela "Mandou bem!": selo único e sem "✓ Concluído" solto.
- [ ] T4. Cartão de compartilhar (regra pura em `dominio/cartaoDoTreino.ts`) e leiaute Stories e Feed.
- [ ] T5. Botões de compartilhar e de foto em grade, permissão da câmera, privacidade em lista.
- [ ] T6. Verificações: jest, typecheck, lint, e2e em 360, 390 e 430 sem rolagem horizontal; CI do PR.

## Evidência
- Contagem na produção (leitura, 21/12 22h): 439 sessões concluídas, 27 sem nenhuma série marcada (16 COMPLETA e 11 PARCIAL; 25 sem linha alguma em `execucao_serie`, 2 só com séries desmarcadas; datas de 30/11 a 21/12; só 5 enviadas em dia diferente do treino).
