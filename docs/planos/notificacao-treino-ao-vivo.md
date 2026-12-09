# Notificação do treino ao vivo (Android)

Situação: Em andamento · Onde: branch `front/notificacao-treino-ao-vivo` (worktree, sem push) · Atualizado: 08/12/2026

## Objetivo
A notificação do treino em andamento (barra e tela de bloqueio) passa a mostrar, num cartão escuro, o treino, o exercício e a série, mais três números grandes que **contam sozinhos**: Tempo (duração do treino), Descanso (contagem regressiva, em destaque) e Volume. É a etapa 2 do [treino-fora-do-app.md](treino-fora-do-app.md) (passo 6). Android primeiro; iPhone só planejado. **Precisa de APK novo** (módulo nativo).

## Como é feito hoje (levantamento de 08/12/2026, `origin/main` `ed79270c`)
- Biblioteca: `expo-notifications` 57. Nenhum módulo nativo próprio no Android (o único módulo local, `modules/excluir-do-backup`, é só iOS).
- Camada: `app/src/aluno/treinoForaDoApp/notificacoes.ts` aplica o plano calculado por `dominio/treinoForaDoApp.ts` (`planoDeNotificacoes`); `ProvedorDoTreinoForaDoApp.tsx` decide quando.
- **Fixa**: `scheduleNotificationAsync` com id fixo por usuário, sem gatilho (apresentação imediata), `sticky: true` (vira `setOngoing`), `autoDismiss: false`, canal `treino-em-andamento` (importância baixa, sem som nem vibração), uma categoria com o botão "Concluir série". Texto estático: título = exercício, corpo = "Série 2 de 7 · 50 kg × 10" ou, no descanso, "Descanso até 20:51" + "Próxima: Série 2 de 7". **Não conta**: cada texto novo é uma nova apresentação, e o relógio é só a hora de término.
- **Aviso do fim do descanso**: segunda notificação, agendada por `DATE` (alarme **inexato** do `expo-notifications`) no canal escolhido nas preferências (por cima da tela ou só na barra, som, vibração), botões "Próxima série" e "+30 s".
- **Quando atualiza**: o provedor reaplica quando muda a série em foco, o descanso, a preferência ou a permissão, no fim do descanso (um `setTimeout` do JS) e ao voltar ao primeiro plano. Só a parte que mudou (assinatura do conteúdo) é reapresentada. Sai ao concluir, descartar, sair da conta e na partida sem treino.
- **Foreground service: não usa.** O descanso (`Descanso`, instante de término) vive só na memória do `AlunoProvider`; o início do treino e as séries estão no SQLite do aparelho.
- **"Concluir série" não marca a série** (D2 do plano de origem): abre a execução no exercício em foco. Mantido.
- **O que o timer do app já tem** (`BarraDescanso`): "−15 s", "+15 s" e "Pular descanso" (`ajustarDescanso`, `pularDescanso`). Por isso entram na notificação.

## Caminho proposto
1. **Módulo nativo local** `app/modules/notificacao-do-treino/` (Expo Modules API, Kotlin; o autolinking pega a pasta `modules/` sem config plugin nem mexer no `app.json`, como o `excluir-do-backup` no iOS). Publica, atualiza e remove **só a notificação fixa**. O aviso de fim do descanso continua no `expo-notifications`, igual a hoje.
2. **Layout próprio**: `Notification.Builder` do framework (minSdk 24 já tem tudo), `DecoratedCustomViewStyle`, `RemoteViews` recolhido e expandido, com um cartão escuro desenhado dentro da notificação (legível no tema claro do sistema, porque o fundo é do próprio layout). Números em `monospace` (fonte do sistema; a Geist Mono não entra em `RemoteViews`).
3. **Contagem sem JS**: `Chronometer` do `RemoteViews` (`setChronometer` + `setChronometerCountDown`). Duração: contagem progressiva; descanso: regressiva. O JS manda instantes de relógio de parede e o Kotlin converte para `SystemClock.elapsedRealtime()`. A notificação só é reapublicada quando algo muda (série concluída, descanso novo ou ajustado, fim do descanso), nunca por segundo.
4. **Fim do descanso**: o `Chronometer` regressivo passa de zero e mostra tempo negativo, e o `setTimeout` do JS não roda em segundo plano. O módulo agenda um `AlarmManager.setAndAllowWhileIdle` (inexato, o mesmo tipo do aviso de hoje) para um `BroadcastReceiver` que republica a fixa já em "Hora da série N". O receiver só republica se a fixa ainda está ativa (senão ressuscitaria um treino concluído); o alarme é cancelado ao remover e a cada atualização.
5. **Toques**: corpo e "Concluir série" são `PendingIntent.getActivity` (Android 12+ proíbe abrir activity a partir de broadcast) com um extra lido por `OnNewIntent` (app aberto) ou por `acaoDeAbertura()` (partida a frio), e entram no mesmo `reacaoAoToque` de hoje. "+15 s" e "Pular descanso" são broadcasts que viram evento para o JS, que chama `ajustarDescanso`/`pularDescanso`: a verdade do descanso continua só no JS (com o processo morto o toque se perde, como o "+30 s" da D4 do plano de origem). Todo `PendingIntent` é `FLAG_IMMUTABLE`.
6. **Android 16 (Live Updates), bônus**: uma notificação promovida **não pode ter `RemoteViews`** (a documentação do Android exige estilo padrão, `ongoing` e título), então é outro ramo, sem o cartão: notificação padrão com cronômetro, `setShortCriticalText` e o extra de promoção (`Notification.Builder.setRequestPromotedOngoing` **não existe** no `android.jar` da API 36; o pedido vai pelo extra `android.requestPromotedOngoing`). Escolhido só com `SDK_INT >= 36` e `canPostPromotedNotifications()`. **Está no código, mas desligado** (`PROMOVER_NO_ANDROID_16 = false` em `dominio/treinoForaDoApp.ts`, que vai no JSON como `promover`; ligar depois de conferir é só JS, por OTA, sem APK novo; D9): `canPostPromotedNotifications()` só diz que o app tem a permissão e que o aluno não desligou a promoção, não que o aparelho vai promover, e num Samsung com Android 16 a fixa sairia sem o cartão escuro. Ligar só depois de conferir num aparelho que promova. `ProgressStyle` ficou de fora: a barra seria estática (D6).
7. **iPhone (só plano, não implementar)**: Live Activity com `ActivityKit` exige uma *widget extension* (Swift/SwiftUI) com `NSSupportsLiveActivities` no `Info.plist`, o descanso como `Text(timerInterval:)` (conta sozinho) e atualização por `Activity.update` vindo do app (push-to-update só se um dia quisermos atualizar com o app morto, que exige APNs). Precisa de build novo do iOS e do Apple Developer; a Apple não pede declaração especial. Fica para a frente do iPhone.

## O que o nativo exige e o impacto
- **Código**: módulo Kotlin (≈ 250 linhas), dois layouts XML, um ícone pequeno monocromático (haltere, vetor) e o `AndroidManifest.xml` do módulo com o receiver e `POST_PROMOTED_NOTIFICATIONS` (entra por *merge*; não é permissão pedida em tempo de execução). Sem config plugin, sem `app.json`, sem dependência npm nova.
- **Fingerprint / APK**: o `runtimeVersion` é `policy: fingerprint`. Pasta nova em `modules/` com Android muda o fingerprint, então o JS desta frente **só chega a APK novo** (nunca por OTA a um APK antigo; o JS que chama o módulo nunca é entregue a um binário sem ele). Depois do merge, **todo OTA tirado da `main` deixa de chegar aos APKs antigos até o aluno instalar o novo**: afeta o ritmo das próximas publicações, não só esta. O APK de teste sai pelo perfil `preview` (canal `preview`). Conferência do fingerprint antes e depois no passo 5.
- **Play Store: nenhuma declaração nova.** Sem foreground service não há tipo de serviço nem formulário "Permissões de serviço em primeiro plano". `POST_NOTIFICATIONS` já existe (`expo-notifications`). Não usamos alarme exato (`SCHEDULE_EXACT_ALARM`/`USE_EXACT_ALARM` pedem declaração e política própria na Play).
- **Se um dia o foreground service for indispensável** (o Android matar o timer, ou o Gustavo querer a notificação impossível de deslizar): tipo `specialUse` (com a propriedade de subtipo e justificativa) e a declaração "Permissões de serviço em primeiro plano" no Play Console (App content), com descrição e vídeo do uso; `health` exige permissões de sensor e atividade que o app não tem, e `shortService` dura 3 minutos. **Hoje não é indispensável**: o `Chronometer` conta dentro do SystemUI, a notificação é do sistema e não depende do processo do app; o único trabalho do app no fim do descanso é o alarme, que o Android entrega com o app morto.

## Estados da notificação (o que o jest cobre)
| Estado | Recolhida | Expandida | Botões |
| --- | --- | --- | --- |
| Em série | ícone · nome do treino · selo "Série 2 de 7" · **Tempo** (progressivo) | linha "Exercício · 50 kg × 10"; três números: Tempo, Descanso "—", Volume | Concluir série |
| Em descanso | idem, com o **Descanso** (regressivo, destaque) à direita | linha da **próxima** série; Tempo, **Descanso** em destaque, Volume | Concluir série · +15 s · Pular descanso |
| Descanso acabou | título "Hora da série 2" · selo · Tempo | linha da série; Descanso "Pronto" fixo | Concluir série |
| Sem notificação | — | — | sem treino em andamento, sem permissão, preferência desligada, concluído ou descartado |

Acessibilidade: o texto da notificação (`contentText` e `contentDescription`, o que o TalkBack lê) é estático e útil, por exemplo "Descanso de 1 minuto e 30 segundos, termina às 20:51. Próxima: série 2 de 7, 50 quilos por 10." O cronômetro ao vivo não é narrado (não dá, e anunciaria a cada segundo). Nada novo na tela de bloqueio além do que já aparece: nome do exercício e da série; **o Volume e a carga seguem a preferência "Carga e repetições no bloqueio"** (desligada, o bloco Volume some e a linha do exercício fica sem carga). A visibilidade segue o padrão do sistema (conteúdo oculto se o aluno escolheu esconder dados sensíveis).

## Decisões
| # | Decisão | Valor | Quem decidiu |
| --- | --- | --- | --- |
| D1 | Sem foreground service | O `Chronometer` conta no SystemUI e o alarme faz a troca. Risco aceito: o alarme é inexato e, com o aparelho em Doze (parado, tela apagada por muito tempo), a troca para "Hora da série" pode atrasar; nesse intervalo o cronômetro mostra tempo negativo. O aviso sonoro do fim do descanso segue no `expo-notifications` (mesma limitação já registrada). Alarme exato fica fora (declaração na Play) | Claude, pelo pedido de 08/12 |
| D2 | Módulo local em vez de biblioteca | `expo-notifications` não monta `RemoteViews` nem `Chronometer`; o Notifee não faz layout próprio e não tem manutenção garantida. Código nosso, curto, sem dependência nova | Claude |
| D3 | Só a fixa sai do `expo-notifications` | Apaga-se o caminho da fixa (conteúdo, categoria "Concluir série", `scheduleNotificationAsync` da fixa). O aviso do fim, os canais dele, as preferências e a permissão ficam. `removerNotificacoesDoTreino` continua dispensando também o id antigo (cobre quem atualiza o app com a fixa antiga na barra) | Claude |
| D4 | ★ "Concluir série" continua sem marcar | Mantém a D2 do plano de origem: abre a execução no exercício em foco. O pedido dizia "atualiza a cada série concluída (no app ou pelo botão)": a série concluída **na tela** atualiza a notificação na hora; "pelo botão" é abrir o app, porque só a tela do exercício conhece rascunho, sugestão de carga e as regras do ✓ | Claude (a confirmar com o Gustavo) |
| D5 | ★ "+15 s" e "Pular descanso" entram | Existem no timer do app. Valem só com o app vivo em segundo plano (a verdade do descanso é o JS) | Claude, pelo pedido |
| D6 | Barra de progresso do descanso: fora | A `ProgressBar` de um `RemoteViews` não anda sozinha; sem atualizar pelo JS a cada segundo ela mentiria, e o pedido proíbe atualizar por segundo. Pendência (README) | Claude |
| D7 | Cor de destaque | A cor da marca da consultoria (`marca` do tema, que já está no aparelho) se tiver contraste de pelo menos 3:1 sobre o fundo do cartão; senão o vermelho do Overtraining. Calculado na regra pura | Claude |
| D8 | Volume amarrado a "Carga e repetições no bloqueio" | Volume é dado novo na tela de bloqueio; some quando a preferência está desligada | Claude (a confirmar) |
| D9 | Android 16 só como bônus, **desligado** | Ramo sem `RemoteViews` (notificação padrão com cronômetro e `setShortCriticalText`, sem `ProgressStyle`), protegido por versão e por `canPostPromotedNotifications()`, com *fallback* para o layout próprio, mas atrás de `promover` no JSON, que a constante `PROMOVER_NO_ANDROID_16 = false` (`dominio/treinoForaDoApp.ts`) mantém desligado (ligar sai por OTA): ligado, um Android 16 que oferece a promoção mostraria a fixa simples no lugar do cartão, e o pedido era "sem depender disso". O literal do extra não consta do `android.jar` e nada foi conferido em aparelho | Claude (a confirmar com o Gustavo) |
| D10 | Sem preferência nova | A fixa continua ligada/desligada por "Notificação do treino" e os botões por "Botão Concluir série" (que agora governa também "+15 s" e "Pular descanso": tudo ou nada, para não criar uma segunda opção nem toque acidental); a "Contagem regressiva ao vivo" prevista no passo 6 do plano de origem não vira opção (o layout novo substitui o antigo) | Claude |
| D11 | Sem Android nesta máquina | Nenhum SDK do Android, então o Kotlin só compila no EAS (as assinaturas das APIs foram conferidas contra o `android.jar` da API 36) e a conferência visual é no Samsung do Gustavo, pelo APK de preview | — |

## Passos
- [x] 1. Plano (este arquivo), índice e apontamento no `treino-fora-do-app.md` — commit 6069cdb9
- [x] 2. Regra pura `notificacaoAoVivo` em `dominio/treinoForaDoApp.ts` (estados, textos, cor, acessibilidade, volume, botões) e jest — commit: ver `git log` da branch (lote único do passo 5)
- [x] 3. Módulo nativo `modules/notificacao-do-treino` (Kotlin, layouts, ícone, manifest, receiver, alarme, ramo Android 16 desligado) — idem; **não compilado localmente** (sem SDK do Android): o Kotlin compila no EAS
- [x] 4. Integração: `notificacoes.ts` (fixa pelo módulo, tira o caminho antigo), `nativo.ts`, provedor (dados novos, toques `+15`/`Pular`, partida a frio) e jest — idem
- [x] 5. Verificação: `typecheck` e `lint` verdes; `jest` (resultado no relatório); fingerprint confirmado diferente com o módulo (`687a4329…` com, `6d0f4ab7…` sem); APK `preview` no EAS — run `76a97126-8e4f-47d3-a38a-571cc25480ae`: FINISHED em 08/12/2026 (o Kotlin compilou no Gradle do EAS; ainda não conferido em aparelho — falta o roteiro no Samsung)
- [ ] 6. Conferência no Samsung do Gustavo (roteiro abaixo) — Gustavo

## Roteiro de conferência (Samsung, APK preview)
1. Começar um treino com "Concluir treino" ligado: a fixa aparece na barra e na tela de bloqueio (cartão escuro, selo "Série 1 de N", Tempo andando).
2. Marcar uma série: a notificação passa a mostrar o descanso regressivo em destaque sem o app aberto; a barra de notificações expandida mostra os três números e os botões.
3. "+15 s" e "Pular descanso" mudam o descanso (app em segundo plano).
4. No fim do descanso: o aviso de hoje (som/vibração das preferências) e a fixa vira "Hora da série N".
5. Tema claro do sistema: o cartão continua legível. TalkBack: a notificação lê o texto estático.
6. Concluir ou descartar o treino: a fixa some. "Carga e repetições no bloqueio" desligada: sem carga e sem Volume.

## Ajuste visual (09/12/2026): ícone menor, cartão mais largo
Pedido do Gustavo depois de ver o cartão no Samsung: o ícone grande à esquerda rouba espaço.
- **Quem desenha o ícone grande à esquerda: o sistema (One UI).** Nosso código não tem `setLargeIcon`, nem `ImageView`, nem margem para ícone; o módulo só chama `setSmallIcon`. A moldura (ícone do app e cabeçalho) é da decoração do `DecoratedCustomViewStyle` e não se esconde sem sair desse estilo (que traria o visual antigo de volta); não foi contornada.
- **`smallIcon` estava errado:** era um haltere. Agora é a silhueta monocromática das três barras da marca (`notif_treino_icone.xml`, branco com fundo transparente, a partir de `assets/marca/icone-barras.svg`).
- **Mais espaço no cartão:** padding lateral de 12 dp para 8 dp nas duas versões; recolhida com título e selo "Série N de M" na mesma linha (o título trunca antes do selo) e o número à direita; expandida com o exercício em até 2 linhas e Tempo e Descanso em colunas iguais (o Volume fica na largura do conteúdo). Chronometer, botões, cores e a leitura falada não mudaram.
- **Favicon da web:** conferido, já é a marca atual das três barras (`public/favicon.svg`, `favicon.ico` com 16/32/48 px e `assets/images/favicon.png`, todos do commit 2e2e8852); não mexi. Se o print mostrou outro desenho, é cache do navegador.
- **Não conferido em aparelho.** O APK de preview deste ajuste não foi gerado por esta sessão (o APK final, com tudo junto, sai depois do merge, a pedido da sessão que orquestra); conferir no Samsung: o cartão com ícone do sistema, o corte da recolhida com fonte grande e o exercício em 2 linhas.

## Fora do escopo
- Marcar a série pela notificação sem abrir o app (D4).
- Barra de progresso do descanso (D6).
- Ligar o ramo do Android 16 (D9; é a constante `PROMOVER_NO_ANDROID_16`, por OTA).
- iPhone: Live Activity só planejada acima.
- Alarme exato e foreground service (D1).

## O que ficou para trás
- (cada sobra também vai para "Pendências soltas" no README)
- Conferir no aparelho: tudo do roteiro, em especial a altura da recolhida e o corte com fonte grande na Samsung, o atraso do alarme em Doze (D1) e, se um dia ligar, o Android 16 (D9).
- Risco do alarme que dispara no mesmo instante em que o JS publica um descanso novo (a troca para "Hora da série" sobrescreve o novo): raro, não tratado.
- Se a fixa nativa for dispensada pelo aluno (Android 14+) ela volta na próxima mudança ou ao voltar ao app (mesmo comportamento da D7 do plano de origem).
