# Treino em andamento fora do app

Situação: Em andamento (etapa 1) · Onde: branch `feat/treino-fora-do-app` (PR separado da etapa 2) · Atualizado: 04/12/2026

## Objetivo
O aluno acompanha o treino fora do app, no estilo do Hevy e do temporizador do relógio do celular: notificação fixa com o exercício e a série, aviso por cima da tela quando o descanso acaba e preferências próprias (no aparelho) para tudo isso. Android primeiro. Etapa 1 sai por OTA (sem módulo nativo novo, sem mexer em `app.json`); a etapa 2 (contagem ao vivo e Live Updates) precisa de APK novo e é outro PR.

## Decisões
| # | Decisão | Valor | Quem decidiu |
| --- | --- | --- | --- |
| D1 | Onde guardar as preferências | No aparelho, junto das outras (`Preferencias`, AsyncStorage por usuário); sem API nem migration. `vibracao` passou de liga/desliga para forte, média, fraca ou sem (o `false` antigo vira "sem") | Gustavo (pedido de 04/12) |
| D2 | ★ "Concluir série" **não marca sozinho** | O botão abre a execução no exercício em foco. Só a tela do exercício conhece o rascunho, a sugestão de carga, as placas e as regras do ✓ (`INCOMPLETA`, série de forma de carga ilegível, etapas e cardio); marcar de fora criaria um segundo caminho de gravação. O pedido já previa esse recuo | Claude, pelo pedido de 04/12 |
| D3 | ★ "Próxima série" e o toque no corpo | Também abrem a execução no exercício em foco **agora** (nunca no que estava gravado na notificação) | Claude |
| D4 | ★ "+30 s" não abre o app | `opensAppToForeground: false`: estende o descanso e reagenda. Só funciona com o app vivo em segundo plano; com o app morto o toque se perde (o descanso só existe na memória do `AlunoProvider`, que também se perderia) | Claude |
| D5 | ★ Canais | Importância, som e vibração não mudam depois de criados: o canal do aviso é um por combinação (lugar × som × vibração, até 16, `canalDoAvisoDeDescanso`), criado só quando usado; o id nunca é reaproveitado com outra configuração. "Treino em andamento" é um canal só, baixa prioridade, sem som e sem vibração | Claude |
| D6 | ★ "Só na barra" | Aviso sem pop-up (importância padrão, com som e vibração da preferência); "por cima da tela" é importância alta | Claude (a confirmar) |
| D7 | Fixa de verdade | `sticky: true` (vira `setOngoing`) e `autoDismiss: false` (o padrão cancela a notificação ao toque). Do Android 14 em diante o usuário pode dispensar notificação "ongoing" de app que não é serviço em primeiro plano: aceito; o app a reapresenta na próxima mudança | Claude |
| D8 | App aberto | O aviso do fim do descanso não aparece (a barra e a vibração do app já avisam); a fixa só entra na lista, sem alerta. Tratador único do aluno em `comportamentoNoPrimeiroPlano` (`setNotificationHandler` guarda só o último) | Claude |
| D9 | Permissão | Reaproveita o carregador e a guarda do Expo Go dos lembretes. Pede sozinho uma única vez, quando o primeiro treino entra em andamento e o aparelho nunca perguntou (`status` `undetermined`, guardado pelo Android; `permissaoNuncaPedida`); depois de uma recusa, mesmo com `canAskAgain`, só o botão das preferências pede; negada, as preferências mostram o aviso e o atalho para as configurações do Android, sem insistir | Claude |
| D10 | "Concluir treino" da consultoria | Sem ele não há treino em andamento (mesma regra da barra): nenhuma notificação | Gustavo |
| D12 | Som do aviso (revisão do PR #148) | Só a fixa leva `sound: false`. O aviso leva `sound: true` (salvo "sem som e com vibração", que leva `sound: false` e `vibrate`): no expo-notifications, `sound: false` sem `vibrate` vira `setSilent` (sem som, vibração nem pop-up, por cima do canal). No Android 8+ o canal decide; no Android 7 (minSdk 24, sem canal) o aviso "sem som e sem vibração" toca o som padrão (`shortcut:` em `notificacoes.ts`) | Claude (revisão) |
| D13 | Só Android (revisão do PR #148) | O provedor não monta fora do Android (no iPhone as preferências que desligam isto não aparecem): nada pede permissão nem publica | Claude (revisão) |
| D14 | Sobra da fixa (revisão do PR #148, LGPD) | `limparDadosDoAluno` (sair e sessão recusada) remove a fixa e o aviso do usuário; na partida, com os registros lidos (`carregando` falso) e sem treino em andamento, o provedor remove uma vez o que sobrou (app morto no meio do treino, "Concluir treino" desligado). Enquanto a permissão não foi lida (`estado` nulo) o plano não é aplicado (a fixa não some e volta, o aviso não é cancelado). Tocar na notificação já no exercício não empilha a mesma tela | Claude (revisão) |
| D11 | Sem Android nesta máquina | Capturas e conferência da notificação real só no aparelho do Gustavo; o PR traz o roteiro | — |

## Passos
- [x] 1. Regra pura em `dominio/treinoForaDoApp.ts` (preferências, canal, conteúdo, plano, toque) e teste — commit 51af091b
- [x] 2. Camada do Android (`aluno/treinoForaDoApp`): canais, categorias, apresentação e cancelamento, tratador único, permissão — commit 51af091b
- [x] 3. Integração: a tela do exercício publica a série em foco, o provedor sincroniza, ouve o toque e mostra/oculta a barra — commit 51af091b
- [x] 4. Preferências › Treino (aluno) + e2e + aviso de permissão — commit 51af091b
- [x] 5. PR da etapa 1 com CI verde, capturas e roteiro de teste manual — PR #148 (commits 51af091b e 4b8b452a, achados da revisão independente corrigidos: D12 a D14); CI `testar-app` verde em 04/12. Falta conferir no aparelho Android real e a decisão do Gustavo sobre a vibração legada (MEDIA x FRACA)
- [ ] 6. Etapa 2 (APK novo): `setUsesChronometer`/`setChronometerCountDown`, Live Updates no Android 16+, preferência "Contagem regressiva ao vivo" — PR separado, não gerar APK sem o ok

## Fora do escopo
- Marcar a série pela notificação sem abrir o app (D2).
- Permissão de alarme exato (`SCHEDULE_EXACT_ALARM`): sem ela, no Android 12+ o `expo-notifications` agenda com `setAndAllowWhileIdle` (alarme não exato) e o aviso do descanso pode atrasar com o aparelho parado. Exige mudar `app.json`; vai para a etapa 2.
- iOS: a etapa 1 é só Android (nenhuma conferência em iPhone).

## O que ficou para trás
- (cada sobra também vai para "Pendências soltas" no README)
- Vibração (achado 6 da revisão, decisão do Gustavo): legado vibração true virou MEDIA (mais forte que o antigo Light); FRACA reproduz o antigo; decidir.
- Conferir no aparelho (sem Android nesta máquina): aviso do descanso com som e pop-up em cada combinação do canal, fixa que não pisca na abertura, sobra removida ao reabrir e ao sair.
