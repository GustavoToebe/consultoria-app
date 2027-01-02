# App de computador: tarefas, foco, painel e música

Situação: Em andamento · Onde: Tarefas e Foco na `main` (PRs 1 e 2); painel flutuante na #705 (PR 3); música na branch `desktop-musica-32` (PR 4) · Atualizado: 02/01/2027

## Objetivo
O treinador ganha, só no app de computador, as próprias tarefas, sessão de foco com relógio, um painel por cima dos outros
programas e o controle da música. Pronto quando fechar e abrir o programa não perde tarefa nem alarme.

Na web e no celular não há menu, rota nem aviso de nada disso. As imagens de referência do pedido (`desktop-tarefas`,
`desktop-foco`, `desktop-painel`) ficam fora do repositório; as do Relógio do Windows são referência de comportamento, não de visual.

## Decisões
| # | Decisão | Valor | Quem decidiu |
| --- | --- | --- | --- |
| D1 | Dono da tarefa | Cada membro vê e altera só as próprias; nem o administrador vê as dos outros. Outra pessoa ou consultoria = 404. Delegar fica fora | pedido |
| D2 | Onde ficam as tarefas | No servidor (`tarefa`, V626). Sem internet, como o resto do app do treinador: mostra o último carregado em memória; criar e concluir falham com erro, sem fila nova | pedido |
| D3 | Alarmes, temporizadores e histórico de foco | Banco local criptografado, separados por conta; quem conta é o Rust (PR 2) | pedido |
| D4 | Chave de funcionalidade | Nasce ligado, sem variável | pedido ("Liga") |
| D5 | Permissão | Qualquer membro da equipe; ligar a um aluno pede `ALUNO_LER` e o escopo, a um interessado `INSCRICAO_LER`. Sem permissão nova | implementação |
| D6 | Perdeu o acesso à pessoa | A tarefa fica, sem nome e sem id; salvar sem escolher outra pessoa mantém o vínculo | pedido |
| D7 | Próxima repetição | Concluir cria só uma: a primeira depois de hoje (Brasília) na sequência da data. Mensal pula o mês sem o dia, como na agenda | implementação (confirmar) |
| D8 | Desfazer | Reabrir apaga a próxima se ela ainda estiver intocada; se foi editada ou concluída, fica, e concluir de novo não duplica | implementação |
| D9 | Concluídas | Apagadas 90 dias depois de concluídas (rotina diária) | pedido |
| D10 | Exportação do aluno | Leva só as tarefas de quem exporta, ligadas ao aluno ou à inscrição dele (o que a pessoa não pode ler não sai) | implementação (confirmar) |
| D11 | Exclusão dos dados | Anonimizar o aluno apaga as tarefas ligadas a ele, de todos os membros; inscrição apagada (anonimização ou retenção) leva as dela; membro apagado leva as próprias | pedido |
| D12 | Auditoria | Nenhuma: lista pessoal, e o registro mostraria ao administrador a atividade dela. Título e observação nunca vão a log nem a erro | implementação (confirmar) |
| D13 | Aviso de tarefa com hora | Notificação do computador enquanto o programa está aberto (inclusive na bandeja). Passou do horário com o programa fechado ou suspenso, não avisa atrasado (tolerância de 5 min) | implementação |
| D14 | Excluir tarefa | Não existe rota nem botão: o pedido não descreve | pendente (Gustavo) |
| D15 | Atrasada | Pela data: ontem ou antes. A de hoje com a hora já passada continua em Hoje | imagem de referência |
| D16 | Hora ou repetição sem dia | Preenche o dia de hoje na folha, em vez de mostrar erro | implementação |
| D17 | Aluno inativo | Pode ganhar tarefa pela ficha; o anonimizado não. A escolha de aluno na folha lista só os ativos | implementação |
| D18 | Banco do relógio | À parte do banco principal (`bancos/relogio/`, chave própria no cofre): o "Sair" da equipe apaga o principal, e o pedido é que alarmes e histórico se calem e voltem com a mesma conta. Conta excluída ou acesso retirado apaga; no computador compartilhado fica só na memória. Guardado sem prazo | implementação (confirmar o prazo) |
| D19 | Que hora vale | Alarme na hora local do computador; "hoje", ontem e dias seguidos em Brasília, como o resto do app | implementação (confirmar) |
| D20 | Atrasou | Tolerância de 30 s; depois disso não toca e aparece "Alarme das 07:00 não tocou" (o mesmo para o temporizador) até "Entendi" | implementação |
| D21 | Foco que acaba com o programa fechado ou o PC suspenso | Conta inteiro, no dia em que terminou, sem tocar; a tela abre em "Sessão concluída" | implementação (confirmar) |
| D22 | Avisos no foco | Só com o foco rodando: pausado ou na pausa, chegam na hora. Encerrar antes também mostra os guardados | implementação |
| D23 | Som | O de alarme do próprio Windows (PlaySound, sem crate nova), repetido por até 5 min. No Mac, só o som da notificação, uma vez | implementação |
| D24 | Parar e Adiar | No cartão dentro do programa, em toda janela; a notificação do sistema não tem botões | implementação |
| D25 | Encerrar antes do fim | Os minutos feitos contam | implementação |
| D26 | Meta do dia | Começa em 60 min | implementação (confirmar) |
| D27 | "Fixado" do painel | Alfinete liga e desliga o "por cima dos outros programas"; ligado no primeiro uso | implementação (confirmar) |
| D28 | Compromissos do painel | Só compromissos da agenda (sem eventos pessoais), de hoje a 7 dias, no máximo 4; Administrador vê os de todos, os demais os próprios | implementação (confirmar) |
| D29 | Olho | Compromisso vira "Aluno" ou "N alunos", tarefa vira "Tarefa", pessoa vira "Aluno" ou "Interessado", nome de temporizador some; o corpo de toda notificação do sistema vira "Abra o Overtraining para ver" (o aviso guardado no foco, dentro do programa, fica inteiro) | implementação (confirmar) |
| D30 | Painel ao abrir o programa | Reaparece só se estava aberto, depois de a janela principal aparecer. Fechar ou esconder a principal na bandeja não fecha o painel; destruir a principal, sim | implementação |
| D31 | Resumo sem internet | O último fica no banco cifrado da conta (junto da cópia do Início) e sai no "Sair" e na troca de permissão | implementação |
| D32 | Clique no painel com folha ou pergunta aberta na principal | A janela só vem à frente, sem trocar de tela: a folha não entra na guarda do "Sair sem salvar?" e o que foi escrito se perderia | implementação (confirmar) |
| D33 | Como lê a música | O painel pergunta a cada 2 s, só aberto, com a sessão em pé e a música ligada; sem evento nem laço no Rust. Vale a sessão que o próprio Windows considera a atual | implementação |
| D34 | Nada tocando | Some sem sessão de mídia ou com ela parada. Em pausa continua, para dar como retomar | implementação (confirmar) |
| D35 | Olho e música | O olho não esconde o que toca: a imagem "Nomes escondidos" do pedido mostra a música, e não é dado de aluno | pedido (imagem) |
| D36 | Desligar a música | Fone no alto do painel, ligado no primeiro uso, guardado em `painel.json`. Desligada, o Windows nem é consultado | implementação (confirmar) |
| D37 | Barra fina com a música | 600 px de largura com a música ligada (340 sem ela e no Mac), fixos: não muda de tamanho a cada programa que abre ou fecha | implementação (confirmar) |
| D38 | Nome do programa | O Windows dá um código, não o nome: os conhecidos saem por uma lista em `musica.rs`, o `.exe` vira nome, e o resto fica sem nome | implementação |

## Passos
- [x] 1. Tarefas: banco, API, regras, dados do app e aviso no computador — na `main`, com as telas em `dd329461f`
- [x] 1b. Tarefas: telas (página, folha da tarefa, menu, "Criar tarefa" na ficha) — `dd329461f`
- [ ] 2. Foco e relógio (Rust conta pelo horário de término; banco local por conta) — escrito na branch, sem commit; falta testar (evidência abaixo)
- [ ] 3. Painel flutuante (janela Tauri, capability própria, olho esconde nomes e títulos, medir CPU e memória) — escrito na branch `desktop-painel-32`, sem commit; **CPU e memória não medidas**
- [ ] 4. Música, só Windows (`GlobalSystemMediaTransportControlsSessionManager`) — escrito na branch `desktop-musica-32`, sem commit; **nada compilado, testado nem aberto** (evidência abaixo)

Nenhum passo gera, assina, promove ou publica versão do programa.

Evidência do passo 1 (01/01/2027, estado local sem commit, base `c49ed4747`; vence se o código mudar ou a `main` for juntada): API
`RepeticaoTest` e `TarefaIntegrationTest` 5 vezes, mais `Flyway`, `PapeisBanco`, `LimpezaDaProducao`, `Privacidade`,
`CicloPrivacidade`, `Arquitetura` e `TravaDosAlunosProprios`; app com os testes das tarefas 5 vezes, typecheck, lint dos arquivos
mudados e `e2e/desktop-atualizacao.spec.ts` (38 de 38). Suítes completas ficam para a CI. Falta a revisão independente.

Evidência do passo 1b (01/01/2027, estado local sem commit, mesma validade): `e2e/desktop-tarefas.spec.ts` (Tauri simulado; 390, 1280 e
1366 px, claro e escuro) 21 de 21 e mais 5 vezes (105 de 105); specs da ficha, do menu, da Ajuda e da atualização do programa 237 de 237
(10 pulados); a guarda de rotas (`sem-faixa-vazia`); jest das áreas mexidas, typecheck e lint dos arquivos. Não aberto no programa real.

Evidência do passo 2 (02/01/2027, sobre a d0959681, correções sem commit; vale até mudar o código do relógio): **incompleta**. A primeira CI
da #687 passou em 11 dos 21 casos de `e2e/desktop-foco.spec.ts` (sessão inteira, cronômetro, não tocou, fim em outra tela, erro ao abrir,
menu, navegador) e achou quatro defeitos, corrigidos: `excluindo!.id` lido no desenho pelo React Compiler derrubava Temporizador e Alarmes;
faltavam dois ícones em `lucideUsados`; o dia era lido no desenho; constante do Rust usada só nos testes. Depois disso passaram typecheck,
lint e 23 suítes do jest (229 testes). **Não rodaram no PC, por falta de memória:** `cargo clippy`, `cargo test` e a e2e; ficam para a CI.
As telas não foram conferidas em captura e nada foi aberto no programa real.

Evidência do passo 3 (02/01/2027, estado local sem commit sobre a `fd405fe9f`; vence se o código mudar ou a `main` for juntada):
`e2e/desktop-painel.spec.ts` (Tauri simulado; painel em 360×540 e barra em 340×60, claro e escuro; principal em 390 e 1366) 14 de 14 e mais
5 vezes (70 de 70), e `desktop-tarefas` e `desktop-foco` 42 de 42, **antes da última correção** (compromissos que ficavam depois de perder a
permissão, no `PublicadorDoPainel`) e da semente do relógio no spec. Depois dela: 31 suítes do jest ligadas, 228 testes (domínio, tarefas,
Ajuda, desktop, publicador), typecheck,
lint dos arquivos e `cargo clippy --all-targets -- -D warnings`. `cargo test` com 142 passando (1 ignorado). Não rodaram no PC, por falta de memória, e ficam para a CI: a e2e na
versão final (o spec do painel e as 22 telas diretas do `testes-afetados.mjs`) e o jest inteiro ligado (241 arquivos). **Nada foi aberto no programa real:** por cima dos outros, fora da barra de tarefas, sem roubar o foco, bandeja, monitor que sumiu,
notificação escondida, reabrir o programa, CPU e memória só se conferem no Windows instalado. Falta a revisão independente e os PDFs dos guias
(regerados no lote).

Evidência do passo 4 (02/01/2027, estado local sem commit sobre a `133bb7f87`): só `cargo fmt`, a conferência do `Cargo.lock` sem compilar
(`cargo metadata --locked --offline`) e o lint dos arquivos. Ficam para a CI: clippy, `cargo test`, compilar no Mac, typecheck, jest e
`e2e/desktop-painel.spec.ts`. **Crate:** `windows` 0.62.2, que o Tauri já traz; entra como dependência direta só com o recurso
`Media_Control` (nenhum pacote novo no lock). **Quanto o instalador cresce não foi medido**: comparar o da versão anterior com o desta antes
de publicar. Só no Windows instalado se confere: Spotify, YouTube no Chrome, nada tocando, programa que recusa um comando, CPU e memória com
o painel aberto por horas.

## Foco e relógio: como funciona
- `desktop/src-tauri/src/relogio_motor.rs`: a regra pura (foco, temporizadores, alarmes, cronômetro, o que se perdeu), sem relógio próprio:
  recebe o "agora". A contagem usa um relógio que não muda com a hora do sistema e inclui a suspensão; entre uma abertura e outra do
  programa, o horário de término. `relogio.rs`: banco cifrado, tique de 1 s, som, notificação e os comandos `relogio_abrir` e `relogio_agir`.
- O retrato inteiro sai no evento `overtraining:relogio` só quando algo muda (`null` = a conta fechou), para todas as janelas. A tela
  (`desktop/relogioDesktop`) descarta retrato com `ordem` menor e anda o tempo sozinha. Textos e validação: `dominio/relogio`.
- `treinador/foco/AvisosDoRelogio`, no layout do treinador, abre o relógio de quem entrou e mostra os cartões. Tela: `TelaFoco`
  (`/treinador/foco`, `?aba=temporizador|alarmes|cronometro`).
- `sistema_notificar` guarda o aviso durante o foco (`guardada: true`); o relógio notifica por dentro, sem a deduplicação de 60 s.

## Contrato das Tarefas (para a tela)

### API (`/tarefas`, só equipe; 404 para tarefa de outra pessoa)
| Rota | Corpo | Resposta |
| --- | --- | --- |
| `GET /tarefas` | | `Tarefa[]` (abertas e concluídas de quem pede) |
| `POST /tarefas` | `TarefaNova` (com `pedidoId`) | `Tarefa`; repetir o `pedidoId` devolve a mesma |
| `PUT /tarefas/{id}` | `TarefaDados` + `versao` | `Tarefa`; 409 `CONFLITO_EDICAO` |
| `POST /tarefas/{id}/concluir` | | `Tarefa` (idempotente; cria a próxima se repete) |
| `POST /tarefas/{id}/reabrir` | | `Tarefa` (idempotente) |

- `titulo` obrigatório (até 200), `observacao` até 2000, `data` `AAAA-MM-DD`, `hora` `HH:MM` (só com data).
- `repeticao`: `NUNCA` | `DIARIA` | `SEMANAL` (com `diasDaSemana`, `MONDAY`…`SUNDAY`) | `MENSAL`; repetir pede data.
- Na entrada, `alunoId` ou `inscricaoId` (nunca os dois). Na saída, `pessoa: { tipo: 'ALUNO'|'INTERESSADO', id, nome } | null`;
  `id` e `nome` nulos = sem acesso: mostrar "Aluno" ou "Interessado", sem link.
- Erros: 422 com `fieldErrors`; 404 pessoa fora do escopo; 409 `ALUNO_ANONIMIZADO`.

### App (pronto para a tela consumir)
- `api/tipos.ts` (`Tarefa`, `TarefaNova`, `TarefaDados`) e `api/rotas.ts`.
- `treinador/tarefas/useTarefas.ts`: lista com cache da sessão e as ações `criar`, `alterar`, `concluir`, `reabrir`.
- `dominio/tarefas.ts`: `gruposDeTarefas(tarefas, hoje)` (Atrasada, Hoje, Depois, Sem data, Concluídas), `legendaDaTarefa` e a
  regra do aviso.
- `treinador/tarefas/AvisosDeTarefas.tsx` já montado no layout do treinador.

### O que a tela deve fazer (imagem `desktop-tarefas`)
- Rota `/treinador/tarefas` e item no menu **só com `ehDesktop()`**; aberta na web ou no celular, redireciona para o Início.
- Campo "Nova tarefa" no topo: Enter cria e o campo segue pronto. Um `pedidoId` por intenção (`novoUid()` de `dominio/uid`), o mesmo na
  nova tentativa; o texto só sai do campo quando a criação volta.
- Grupos com título, Concluídas recolhida com a contagem; legenda em âmbar nas atrasadas.
- A bolinha conclui, com "Desfazer" (`reabrir`). Concluir não abre a folha.
- Folha "Tarefa": título, Aluno (ou interessado), Quando, Repetir, Observação, Salvar.
- O nome do aluno abre a ficha; a ficha ganha "Criar tarefa" com o aluno preenchido, também só no Desktop.
- Estados: carregando, erro, sem internet, lista vazia, título longo, pessoa sem acesso.
- Texto da Ajuda (`ajuda/conteudo.ts`) e PDFs dos guias entram junto da tela.

## Painel flutuante: como funciona
- `desktop/src-tauri/src/painel.rs`: a janela `painel` (sem moldura, fora da barra de tarefas, sem roubar o foco), preferências e posição
  em `painel.json`, o resumo só em memória e o repasse dos pedidos. A janela é local e o ACL do Tauri libera comando do app a toda janela
  local: por isso o `invoke_handler` (`lib.rs`) só deixa o painel chamar `COMANDOS_DO_PAINEL`. `capabilities/painel.json` só ouve eventos.
- A janela principal (`treinador/painelFlutuante/PublicadorDoPainel`) busca com as consultas que já existem, publica o resumo e executa os
  pedidos; o painel (`JanelaDoPainel`, `AbasDoPainel`) não tem sessão nem rotas e não chama a API. Foco: comandos do Rust direto.
- O que entra no resumo é escolhido campo a campo em `dominio/painelFlutuante`.

## Música: como funciona
- `desktop/src-tauri/src/musica.rs`: os comandos `musica_ler` e `musica_agir` (tocar, pausar, voltar, avançar), só para a janela do painel, fora
  da thread da janela e com prazo de 3 s. Nenhuma permissão do Tauri mudou.
- O que toca vai só na resposta ao painel. **Não entra no resumo**, que a principal guarda no banco, nem em log, erro ou diagnóstico.
- Tela: `BlocoDaMusica`, com `useMusica` (`desktop/painelFlutuante`), no rodapé do painel e na barra.
- Mac: a Apple não oferece API pública para ler o que outro programa toca; a interna (`MediaRemote`) passou a ser bloqueada para
  programas comuns no macOS 15.4. Lá o fone e o bloco não aparecem, e os comandos não devolvem nada.

## Fora do escopo
- Delegar tarefa; excluir tarefa (D14); fila offline de tarefas; qualquer publicação do programa.

## O que ficou para trás
- A busca global não acha Tarefas nem Foco: o catálogo dela (`dominio/telas`) é o mesmo da web, onde a tela não existe.
- Tarefa que cita o nome do aluno no título sem estar ligada a ele não é apagada na anonimização.
- Foco: mudar a hora do sistema com o programa fechado não dá para perceber (vale a hora nova); parar ou adiar pela notificação do
  sistema não existe; no Mac o som toca uma vez.
