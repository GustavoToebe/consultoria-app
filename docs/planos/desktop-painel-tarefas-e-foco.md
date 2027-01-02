# App de computador: tarefas, foco, painel e música

Situação: Em andamento · Onde: branch `desktop-tarefas` (PR 1) · Atualizado: 01/01/2027

## Objetivo
O treinador ganha, só no app de computador, as próprias tarefas, sessão de foco com relógio, um painel por cima dos outros
programas e o controle da música. Pronto quando fechar e abrir o programa não perde tarefa nem alarme.

Na web e no celular não há menu, rota nem aviso de nada disso. As imagens de referência do pedido (`desktop-tarefas`,
`desktop-foco`, `desktop-painel`) ficam fora do repositório; as do Relógio do Windows são referência de comportamento, não de visual.

## Decisões
| # | Decisão | Valor | Quem decidiu |
| --- | --- | --- | --- |
| D1 | Dono da tarefa | Cada membro vê e altera só as próprias; nem o administrador vê as dos outros. Outra pessoa ou consultoria = 404. Delegar fica fora | pedido |
| D2 | Onde ficam as tarefas | No servidor (`tarefa`, V627 provisória). Sem internet, como o resto do app do treinador: mostra o último carregado em memória; criar e concluir falham com erro, sem fila nova | pedido |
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

## Passos
- [ ] 1. Tarefas: banco, API, regras, dados do app e aviso no computador — commit/run: —
- [ ] 1b. Tarefas: telas (página, folha da tarefa, menu, "Criar tarefa" na ficha) — commit/run: —
- [ ] 2. Foco e relógio (Rust conta pelo horário de término; banco local por conta) — commit/run: —
- [ ] 3. Painel flutuante (janela Tauri, capability própria, olho esconde nomes e títulos, medir CPU e memória) — commit/run: —
- [ ] 4. Música, só Windows (`GlobalSystemMediaTransportControlsSessionManager`; se precisar do crate `windows`, avisar versão e quanto o instalador cresce antes) — commit/run: —

Nenhum passo gera, assina, promove ou publica versão do programa.

Evidência do passo 1 (01/01/2027, estado local sem commit, base `c49ed4747`; vence se o código mudar ou a `main` for juntada): API
`RepeticaoTest` e `TarefaIntegrationTest` 5 vezes, mais `Flyway`, `PapeisBanco`, `LimpezaDaProducao`, `Privacidade`,
`CicloPrivacidade`, `Arquitetura` e `TravaDosAlunosProprios`; app com os testes das tarefas 5 vezes, typecheck, lint dos arquivos
mudados e `e2e/desktop-atualizacao.spec.ts` (38 de 38). Suítes completas ficam para a CI. Falta a revisão independente.

Evidência do passo 1b (01/01/2027, estado local sem commit, mesma validade): `e2e/desktop-tarefas.spec.ts` (Tauri simulado; 390, 1280 e
1366 px, claro e escuro) 21 de 21 e mais 5 vezes (105 de 105); specs da ficha, do menu, da Ajuda e da atualização do programa 237 de 237
(10 pulados); a guarda de rotas (`sem-faixa-vazia`); jest das áreas mexidas, typecheck e lint dos arquivos. Não aberto no programa real.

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

## Notas para os próximos passos
- Foco: 15, 25, 50 min ou outro, tarefa e pausa opcionais; minutos, meta, ontem e dias seguidos só para a própria pessoa, sem XP.
  Durante o foco, segurar só os avisos do Overtraining (o aviso de tarefa passa a respeitar isso na PR 2); alarme e temporizador tocam sempre.
- Alarmes: não tocar atrasado ("Alarme das 07:00 não tocou"); um id de `sistema_notificar` por disparo (há deduplicação de 60 s).
  Som do sistema, testado com a janela escondida. A tela diz que o app precisa estar aberto e oferece "Iniciar com o sistema".
- Painel: uma só janela, tipo novo em `janelas.rs`, sem arquivos, tokens nem banco; quem busca é a principal. Sem peso, saúde, dieta nem cobrança.
- Música: nada do que toca sai do computador nem vai a log; preferência para desligar. Mac: sem promessa, registrar o que se descobrir.

## Fora do escopo
- Delegar tarefa; excluir tarefa (D14); fila offline de tarefas; qualquer publicação do programa.

## O que ficou para trás
- A busca global não acha Tarefas: o catálogo dela (`dominio/telas`) é o mesmo da web, onde a tela não existe.
- Tarefa que cita o nome do aluno no título sem estar ligada a ele não é apagada na anonimização.
