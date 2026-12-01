# Agenda: Início em lista, evento = compromisso, detalhes e edição unificados

Situação: Código da API e das três frentes de tela feito na árvore de trabalho (sem commit; nada publicado); falta o passo 5 (`mvn verify` completo, e2e, capturas e revisão) e renumerar a V123 para V123 antes do push · Onde: `main` (árvore de trabalho de 30/11) · Atualizado: 30/11/2026

Pedido do Gustavo de 30/11/2026 (referência: widget do Google Agenda no celular; os prints não estavam na conversa, o desenho vem do texto e de `docs/design-e-front.md`).

## Objetivo
O cartão "Agenda" do Início vira a lista dos próximos itens agrupada por mês, no jeito do Google Agenda; evento pessoal passa a ter o mesmo bloco, o mesmo balão, os mesmos detalhes e o mesmo editor do compromisso (um componente só para os dois).

## O que já existia
- App: `app/src/app/treinador/agenda.tsx` + 26 arquivos em `app/src/treinador/agenda/` (`itemDaAgenda.tsx`, `ResumoDoCompromisso.tsx` = balão ancorado, `FolhaCompromisso`, `FolhaCriar`, `FolhaEvento` = modal do evento, `CamposDoCompromisso`, `CamposDoEvento`, `PecasDoFormulario`, `useFormularioDo*`, `PainelDeAgendas`...). Preferência "Detalhes abrem" (`dominio/preferencias.ts`, LATERAL | CENTRO; lida por `ui/Folha`; modelo de painel lateral: `treinador/financeiro/PainelDaCobranca.tsx`). Cartão "Esta semana" do Início: `dominio/painelDoInicio.ts:832` (chave `agenda.semana`).
- API (`api/.../agenda/`): compromisso com **repetição** (série, escopo `ESTA|SEGUINTES|TODAS`), **lembretes** de 0 a 5 (V084), participantes com situação (`AGENDADO|REALIZADO|FALTOU`), cancelamento por flag (sem DELETE); evento pessoal com repetição, exceções e o mesmo escopo, cor vinda da agenda (`agenda_pessoal`), **sem** notificações. `GET /agenda/compromissos` e `/agenda/eventos` (janela máx. 62 dias), `GET /agenda/resumo`, `GET /alunos/aniversariantes?dias=0|3|7|15`. **Sem histórico** de "criado por / remarcado de / realizado por".

## Decisões
| # | Decisão | Valor | Quem decidiu |
| --- | --- | --- | --- |
| A1 | Sem endpoint novo para o Início: o cartão compõe os próximos 14 dias com `GET /agenda/compromissos`, `GET /agenda/eventos` e `GET /alunos/aniversariantes?dias=15` (filtra os 14 dias no app). Aniversariante é item sem edição (balão só informa). | composição no app | Claude |
| A2 | "Dia inteiro" e título só no evento: compromisso com aluno não tem título (o título é o nome do aluno ou "N alunos") nem dia inteiro (não faz sentido para atendimento com horário). O editor mostra só o que existe para cada tipo. | evento apenas | Claude; **aprovada pelo Gustavo em 30/11** (no compromisso o título é o nome do aluno ou "3 alunos") |
| A3 | Notificações no evento: `evento_agenda.lembretes_minutos integer[]` (0 a 5 itens, 1 a 40 320, sem repetir), como o compromisso (V084); evento antigo fica `{}` (sem lembrete); o app novo sugere 30 min ao criar. Disparo no aparelho do treinador pelo mesmo mecanismo dos lembretes do compromisso (`treinador/agenda/lembretes/`). | como V084 | Claude |
| A4 | Histórico do compromisso: tabela `compromisso_historico` (compromisso_id, tipo `CRIADO|REMARCADO|REALIZADO|FALTOU|CANCELADO|REATIVADO`, usuário, em, e para `REMARCADO` o horário anterior; o aluno afetado em `REALIZADO|FALTOU`); só texto fixo e nomes de membro/aluno já visíveis à equipe, nunca observação. `GET /agenda/compromissos/{id}/historico` (`AGENDA_LER`). O que aconteceu antes desta migration não tem histórico (sem retroativo). | nova tabela | Claude |
| A5 | Migration provisória **V123** (a V122 é da frente `execucao-e-fim-do-treino-30-11`). **Decisão do Gustavo (30/11):** renumerar ANTES do push, logo depois da última aplicada em produção (V121), em ordem e sem pular: V199 → V122 e V200 → V123; nunca renumerar uma migration que já rodou em banco além do de teste local. Contagens de `FlywayMigrationIntegrationTest` e `PapeisBancoIntegrationTest`: base da origin/main = 120, +1 por migration. | V122 e V123 no fim | Gustavo |
| A6 | Cor do bloco = cor da agenda (`agenda_pessoal.cor`; compromisso com aluno, pessoal e aniversários têm cor própria de agenda); aniversário com ícone de bolo; horário em Geist Mono. | — | Gustavo (pedido) |
| A8 | Compromisso que já existe e passa da meia-noite continua salvando: o erro "O fim precisa ser depois do início" só vale ao criar ou quando data, hora ou duração mudam (a API sempre aceitou o compromisso que atravessa a meia-noite, D18 de 03/11). No app, **em correção** em 30/11 (até lá `dominio/agendaPresencial` recusa sempre). **Atenção:** o comentário de `dominio/agendaLegivel.horarioNoRotuloDoCompromisso` cita uma "decisão D18 do Gustavo, 03/11" que permite o compromisso atravessar a meia-noite; recusar ao criar pode contrariá-la (a D18 de `agenda-calendario.md` é outra, sobre inativar). Confirmar com o Gustavo antes de tratar como regra. | só ao criar ou ao mudar o horário | Claude (30/11), a confirmar com o Gustavo |
| A9 | Rótulos do escopo: "Só este", "Este e os seguintes", "Todos" no editor, em cancelar e em excluir, para compromisso e evento (`ROTULOS_DO_ESCOPO`, uma constante só). | decidido pelo Gustavo em 30/11 | feito |
| A7 | Sem push. e2e das frentes em fila (um servidor por vez). A e2e **completa** (3 rodadas) só roda num worktree próprio, em commit fixo, com `npm ci` próprio e nenhuma frente escrevendo nele; se a pasta for a mesma, a rodada não vale. | — | Gustavo (30/11) |

## Contratos
API: `EventoRequest.lembretesMinutos` e `EventoResponse.lembretesMinutos` (e na ocorrência) `int[]`; `GET /agenda/compromissos/{id}/historico` → `{eventos:[{tipo, porNome|null, em, de|null, alunoNome|null}]}`; o `CompromissoResponse` não muda.
App (exports estáveis entre as frentes G1, G2 e G3; só acrescente, não quebre os que existem):
- G2 exporta `treinador/agenda/ItemDaAgendaAberto.tsx`: `<ItemDaAgendaAberto item={ItemDaAgenda|null} ancora? aoFechar aoEditar(item) aoAlterado() />` (balão → detalhes na lateral ou no centro conforme a preferência; excluir/cancelar, presença, histórico) e o bloco unificado em `itemDaAgenda.tsx` (`BlocoDaAgenda`).
- G3 exporta `treinador/agenda/EditorDaAgenda.tsx`: `<EditorDaAgenda visivel aoFechar inicial?={{tipo?: 'COMPROMISSO'|'EVENTO', data?, hora?}} editar?={item} aoSalvar() />` (segmento de tipo ao criar, tipo fixo ao editar, "Só este / Este e os seguintes / Todos").
- G1 (Início) usa os dois acima; o `ItemDaAgenda` é o tipo que `itemDaAgenda.tsx` já define.

## Ondas e donos de arquivo
- G-API `executor`: `api/.../agenda/*` (lembretes do evento, histórico), migration V123, testes da agenda. Não toca `ArquiteturaTest` nem os testes de contagem de migration (relata o que falta). Maven só quando eu liberar.
- G1 `executor-front`, **Início**: `dominio/painelDoInicio.ts` (+ teste), `dominio/agendaDoInicio.ts` (novo), `treinador/painel/*` (cartão novo), `app/treinador/index.tsx`, e2e `inicio-agenda-lista.spec.ts`.
- G2 `executor-front`, **bloco, balão e detalhes**: `treinador/agenda/itemDaAgenda.tsx`, `ResumoDoCompromisso.tsx`, `DetalheDoCompromisso.tsx`, novos `ItemDaAgendaAberto`, `DetalheDoEvento`, `app/treinador/agenda.tsx`, `VisaoDoMes`, `GradeDeHorarios`, `ListaDoCalendario`, `MiniCalendario` (só o bloco), e2e `agenda-balao-e-detalhes.spec.ts`.
- G3 `executor-front`, **editor unificado**: `FolhaCriar`, `FolhaEvento`, `FolhaCompromisso`, `CamposDoCompromisso`, `CamposDoEvento`, `PecasDoFormulario`, `useFormularioDo*`, `ListaDeNotificacoes`, `MenuCriar`, novo `EditorDaAgenda`, `dominio/agenda*.ts` (validação de horário, repetição), e2e `agenda-editor-unificado.spec.ts`. Apaga o que ficar sem uso.
- Depois: integração, `mvn verify`, e2e em fila, capturas, revisão.

## Passos
Evidência do passo 1: `mvn` direcionado às classes de teste das frentes, 187/187 verde depois das correções de 30/11 (execução do coordenador). `mvn verify` completo e e2e: em andamento/pendentes. Nenhum passo tem commit: a entrega é a árvore de trabalho de 30/11.
- [x] 1. G-API: `evento_agenda.lembretes_minutos` (0 a 5, da série inteira; 400 `LEMBRETES_SO_NA_SERIE` com "Só este" numa série), `compromisso_historico` e `GET /agenda/compromissos/{id}/historico` (`AGENDA_LER`, só texto fixo e nomes), V123 — commit/run: sem commit; árvore de trabalho de 30/11; mvn direcionado 187/187 (acima)
- [x] 2. G1 Início em lista (`treinador/painel/CartaoAgendaDoInicio`, `dominio/agendaDoInicio`: próximos 14 dias, até 8 itens, compõe `/agenda/compromissos`, `/agenda/eventos` e `/alunos/aniversariantes?dias=15`; o cartão "Esta semana" saiu) — commit/run: sem commit; árvore de trabalho de 30/11
- [x] 3. G2 bloco, balão e detalhes (`BlocoDaAgenda` tonal, `TOM_DO_BLOCO` 0,16/0,26, contorno inteiro na cor da agenda quando aberto; `ItemDaAgendaAberto`, `BalaoDoItem`, `DetalhesDoItem`; "Detalhes abrem" lateral/centro; Aniversários em MAGENTA) — commit/run: sem commit; árvore de trabalho de 30/11
- [x] 4. G3 editor unificado (`EditorDaAgenda`: tipo só ao criar, "Salvar em" Só este / Este e os seguintes / Todos antes de salvar, sem painel rápido, título e dia inteiro só no evento, notificações no evento; `FolhaCriar`, `FolhaEvento`, `FolhaCompromisso`, `ResumoDoCompromisso` e `DetalheDoCompromisso` apagados) — commit/run: sem commit; árvore de trabalho de 30/11
- [ ] 5. Integração, verificações e capturas (`capturas\30-11-agenda\`) — commit/run: —

## Ordem de verificação (decisão do Gustavo, 30/11)
1. As frentes terminam o código (só specs pontuais de e2e, em fila, com a trava única de e2e).
2. Maven, um de cada vez; depois `tsc` e `lint`.
3. Com a máquina livre (nenhum agente rodando nada pesado): as 3 suspeitas isoladas, 10 vezes na branch e 10 na main antiga (`agenda-aluno-avisos` :64, arrastar :352, `complementos-orientacoes-e-suplementos` :517). Falha na branch e passa na main = regressão, que volta para a frente da Dieta.
4. Só então as 3 rodadas seguidas da e2e completa, no worktree congelado. Nenhum outro agente roda nada pesado enquanto ela roda. A rodada 1 anterior foi parada (contaminada pela carga, timeouts de 1 min).

### Acréscimos do Gustavo (30/11, relatório de encerramento da "Intermitências do e2e")
- Etapa 3 ganha a 4ª suspeita: `concluir-treino.spec.ts:293` (503 `RETORNO_INDISPONIVEL`, 1 min de timeout), também 10 vezes na branch e 10 na main antiga; conferir se tem relação com o `@ExigeRetorno` ou com a exceção do `SessaoMidiaAlunoController` no `ArquiteturaTest` (o e2e usa API simulada, então a hipótese é que não tem; confirmar).
- `concluir-treino.spec.ts` (~:260): a "Intermitências" repetiu o clique em "Concluir treino" na `correcoes-30-11` sem provar a causa (pode esconder defeito real). Desfazer a repetição na etapa 3, descobrir a causa e corrigir o teste (espera certa) ou o app. A tela nova "Salvar treino" (F3) não pode herdar a repetição.
- Os 3 arrastes e a Agenda ainda não foram vistos na tela: além do teste isolado, captura ou vídeo curto do arrastar na dieta (1280x600) e na suplementação (etapa 3), e as capturas da Agenda em `capturas\30-11-agenda\`.
- Base do worktree congelado: a branch `correcoes-30-11` (1cc49658, PR #117 verde, já contém a `origin/main` com a V121), mais as frentes (este plano e o da Agenda). Depois das 3 rodadas, preencher os campos `__E2E__` de `C:\Users\gusta\Documents\capturas\30-11-correcoes\RELATORIO.md`.
- Relatório final: a tabela item | status inclui "Início do treinador com os avisos de nota": o que ficou (selo "Atenção" no histórico + `GET /notas-de-exercicio/avisos`) e o que falta (cartão no Início, "Visto").

## Fora do escopo
- Dia inteiro e título no compromisso com aluno; histórico retroativo; push remoto de lembrete do evento (o lembrete é local, como o do compromisso).

## O que ficou para trás
Cada item também está em "Pendências soltas" do README, com o próximo responsável.
- A8: compromisso existente que passa da meia-noite (correção do app em andamento em 30/11; confirmar com o Gustavo).
- A9: rótulos do escopo diferentes entre o editor e o cancelar/excluir.
- `AgendaService.apagarDoAluno` não grava `CANCELADO` no histórico do compromisso de grupo que fica cancelado quando sai o último aluno.
- Specs antigas da agenda (`agenda-calendario`, `agenda-composicao`, `agenda-criar-unificado`) ainda procuram "Mais opções", o painel rápido ou "Esta semana": conferir na rodada de e2e.
- Passo 5 inteiro: capturas da Agenda, e2e, `mvn verify` completo e revisão; nada conferido no nativo.
