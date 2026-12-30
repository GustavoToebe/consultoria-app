# Google Agenda (ida e volta)

Situação: Em andamento · Onde: parte 1 (só ida) na `main`; parte 2 (servidor e tela da ida e volta) no branch `agenda-criar-parte-2`, a tela sem commit · Atualizado: 29/12/2026

## Objetivo
Cada membro da equipe liga a própria conta do Google e passa a ver os compromissos em que é o responsável numa agenda
separada ("Overtraining") do Google Agenda, sem nome de aluno. É a opção B de `agenda-etapa4-22-12.md`.

## Decisões
| # | Decisão | Valor | Quem decidiu |
| --- | --- | --- | --- |
| 1 | Caminho | API do Google Calendar, escopo `calendar.app.created`. Em 29/12 passou a ser ida e volta, só com a agenda "Overtraining" que a plataforma cria (as outras agendas da pessoa não são lidas); a volta é a parte 2, abaixo | Gustavo |
| 2 | Título do evento | Do compromisso com aluno, só o tipo (Consulta, Retorno, Avaliação, Compromisso); nunca nome, observação, e-mail, telefone, saúde ou cobrança. Em 29/12: o título escrito do evento pessoal vai quando a opção "Mostrar o título dos meus eventos" está ligada; desligada, vai "Compromisso" (parte 2) | Gustavo |
| 3 | O que vai | Data, hora, local e link da chamada (mínimo da proposta); o local é texto livre da equipe | proposta aprovada |
| 4 | O que vai para a agenda | Compromisso em que o membro é o responsável, evento pessoal dele e retorno de interessado em que é o responsável, todos só com o tipo no título ("Compromisso", "Retorno") | Gustavo (23/12, mudou) |
| 5 | Ao ligar | Copia o que está pela frente: compromissos não cancelados, eventos pessoais, ocorrências remarcadas e retornos pendentes (a série que ainda não acabou vai inteira, com o passado dela) | Gustavo (23/12) |
| 6 | Cancelar, excluir, trocar de responsável | O evento sai do Google de quem não é mais o responsável | Claude |
| 7 | Desconectar | Apaga a agenda "Overtraining" no Google (senão ficaria parada no tempo), revoga e apaga o token | Gustavo (23/12) |
| 8 | Onde conecta | Só na web (o Google só devolve para endereço https): o app do celular mostra a situação e desconecta | Gustavo (23/12) |
| 9 | Retorno do Google | Tela web `{APP_URL}/treinador/google-agenda`, concluída por chamada **autenticada**: o `state` só vale para o mesmo usuário e consultoria, por 10 min, uma vez | Claude |
| 10 | Chave | `TREINOS_GOOGLE_AGENDA_HABILITADO` (desligada: depende de segredo); sem ela nada aparece e as rotas dão 503 | convenção |
| 11 | Fila | Gatilhos em `compromisso`, `evento_agenda`, `evento_agenda_excecao`, `inscricao_retorno` e `inscricao` marcam o que mudou; o job lê o estado atual e grava ou apaga (idempotente; id do evento = id do item) | Claude |
| 12 | Migration | V233 e V235 (origem na fila e os gatilhos novos) | convenção |
| 13 | Termos | O parágrafo da ida e volta já está na seção 5 do aviso de privacidade desde 29/12 (seção abaixo); a revisão do advogado fica para depois | Gustavo, 29/12 |
| 14 | Suporte da Central | A sessão de suporte não conecta nem desconecta conta do Google | Claude |
| 15 | Retorno | Não tem hora, local nem link: vai como evento de **dia inteiro**. Fica no Google só enquanto a Agenda o mostra (pendente e inscrição em atendimento). Exceção à permissão: o responsável por um retorno sem `INSCRICAO_LER` recebe "Retorno" e a data | Claude, a confirmar |
| 16 | Série pessoal | Vai como uma série do Google (RRULE); ocorrência excluída vira data de exceção e a remarcada vai como evento à parte | Claude |

| 17 | Eco e "o que mudou" | Cada item ligado guarda um retrato (hash do título e do local, horário e regra). Igual ao retrato = nada a fazer. Não usa ETag: o evento pessoal é sempre lido antes de ser enviado | Claude |
| 18 | O que nasceu no Google | Vira evento da agenda "Pessoal" (a criada pela pessoa, ou a mais antiga); o app só o retoca por PATCH, sem apagar descrição nem convidados de lá | Claude |
| 23 | Opção do título desligada | Vale para o que o app manda, inclusive do que nasceu no Google: o app não escreve título lá (o título de lá fica como está); o do app não muda | Claude |
| 24 | Reserva online | O evento de uma reserva (e título começando com "Reserva: ") vai só como "Reserva"; mudar ou apagar no Google não mexe na reserva: o app manda de novo | revisão, 29/12 |
| 25 | Nascido no app e repetição que o app não tem | Nunca vira cópia: o do app fica como está e a falha `ITEM_IGNORADO` avisa. Uma edição depois no app volta a mandar o dele | revisão, 29/12 |
| 19 | O que o app não representa | Só no que nasceu no Google: intervalo, "2ª terça", mais de 1 dia, mais de 24 h ou menos de 5 min: vira cópia só de leitura (31 dias para trás e 366 para a frente, até 100), com `EVENTO_SO_NO_GOOGLE` ao editar | Claude |
| 20 | Sem `AGENDA_ALTERAR` | A sincronização continua só de ida para essa pessoa | Claude, a confirmar |
| 21 | "Aplicar no app" | Usa as rotas de sempre (mesmas regras e avisos). Retorno não tem exclusão no app: apagado no Google, a tela oferece "Concluir retorno" ou "Manter" | Claude, a confirmar |
| 22 | Intervalo de leitura | `TREINOS_GOOGLE_AGENDA_INTERVALO_SEGUNDOS`, padrão 300; "Sincronizar agora" e abrir a Agenda no máximo a cada 30 s | Claude |

## Passos
- [ ] 1. API (V233, OAuth, fila e job, privacidade, testes com Google de mentira) — commit/run: —; feito e testado local em 23/12 (classes das áreas com migration e arquitetura), sem commit
- [ ] 2. Tela `treinador/google-agenda`, cartão em Configurações, textos e e2e — commit/run: —; feito e testado local em 23/12 (typecheck, lint, jest, e2e da tela, agenda e configurações), sem commit
- [ ] 4. Evento pessoal e retorno no Google (V235) e a grade de janeiro/2000 e dezembro do último ano na Agenda (a tela pedia atualizações e retornos fora da faixa de datas e a API respondia 400) — commit/run: —; feito e testado local em 23/12, sem commit
- [ ] 3. Gustavo: projeto no Google Cloud, tela de consentimento, verificação do Google e variáveis na VPS — commit/run: —

- [ ] 5. Parte 2, servidor (V607, V608, `GoogleAgendaVolta`, rotas, contrato em `api/tipos.ts` e `api/rotas.ts`) — commit/run: —
- [ ] 6. Parte 2, tela (imagem 4 do pedido) e textos — commit/run: —; feito em 29/12, sem commit (e2e `google-agenda.spec.ts`, guarda `sem-faixa-vazia`, Ajuda e novidade em rascunho)

**A parte 2 só entra junto com a tela (revisão, 29/12):** o servidor não sobe sem a tela e os textos ("Nunca vai" e o aviso curto).
A opção do título já vem ligada no servidor, então a tela **precisa** mostrar o interruptor "Mostrar o título dos meus eventos".

## O que a tela da parte 2 precisa
- `obterGoogleAgenda()` devolve situação, `conectadoEm` ("Conectado desde dd/mm", sem e-mail), `sincronizadoEm`, `mostrarTitulo`,
  `sincronizaDeVolta`, `mudancas` e `falha` (mensagem, o que fazer e código com "Copiar código").
- Erro ao conectar: `ErroApi.campos` traz `codigoDeSuporte`. Se o Google voltar com `?error=`, chamar `registrarRecusaGoogleAgenda`.
- `sincronizarGoogleAgenda()` no botão e ao abrir a Agenda; `salvarPreferenciasGoogleAgenda` no interruptor.
- Cartões "Mudou no Google": `listarMudancasGoogleAgenda()`; o nome do aluno vem de `GET /agenda/compromissos/{id}` (nunca desta
  rota). "Aplicar no app" = `PUT /agenda/compromissos/{id}` (ou `/situacao` se `apagado`) e, no retorno, `PUT`/`concluir`;
  depois recarregar a lista. "Manter" = `manterMudancaGoogleAgenda`.
- Ícone do Google nos itens: `listarItensGoogleAgenda()`; os de `somenteNoGoogle` não têm editar nem excluir ("Edite no Google").
- Textos aprovados de "Nunca vai" e o aviso curto no título, local e link (ver o pedido); "Abrir no Google Agenda"; dizer para
  escolher a agenda "Overtraining" ao criar no Google; "Criar de novo" na `AGENDA_APAGADA` (mesmo fluxo de conectar).
- Novidades: uma entrada quando a parte 2 for liberada. O texto da Ajuda já diz ida e volta.

## Como ficou a tela da parte 2 (29/12; os itens com "a confirmar" são escolha do Claude)
- Tela: conta (situação, "Conectado desde", última sincronização, Sincronizar agora, Abrir no Google Agenda, Desconectar), "O que vai e o
  que volta", a opção do título e um cartão por mudança. No celular, na ordem da imagem 4 (as mudanças no fim, a confirmar); no PC,
  em duas colunas, cada cartão na mais baixa.
- Agenda: sincroniza ao abrir, avisa quando há mudança à espera ("Ver o que mudou", a confirmar) e marca com o ícone do Google. O evento que
  só se edita lá não tem editar, excluir, duplicar nem arrastar.
- A opção do título só muda depois de conectar: sem conta, `PUT /agenda/google/preferencias` não grava nada (a confirmar se a API
  deve guardar a escolha antes; hoje a primeira cópia já leva os títulos).
- Reserva mudada no Google volta calada para o horário do app: a tela só diz a regra, porque a API não conta que desfez.
- Novidade `nov-2026-12-agenda-google-ida-e-volta` em `rascunho`: publicar quando a chave for ligada.

## Limites conhecidos da parte 2
- Nenhuma chamada real ao Google: conferir com conta real `events.list`/`instances` sob `calendar.app.created`, os parâmetros
  aceitos com `syncToken`, o que acontece com a ocorrência alterada quando a série muda e os motivos de 403.
- Sem ETag: mudança feita no Google entre a leitura e o envio, no mesmo ciclo, é sobrescrita.
- Cópia só de leitura tem no máximo 100 ocorrências e 31 dias por evento de vários dias.
- O evento que só se edita no Google não pode ser apagado aqui; apagar a agenda pessoal inteira o tira do app, mas não do Google.

## Fora do escopo
- Conectar pelo app do celular; ler ou mudar as outras agendas da conta. (A volta do que muda no Google saiu daqui em 29/12: é a parte 2.)

## Antes de ligar a chave
1. Advogado revisa o parágrafo abaixo.
2. Colocar o parágrafo na seção 5 de `termos/aviso-de-privacidade.md` e subir `Termos.VERSAO` (pede novo aceite de todos),
   acertando os testes de `termos/`.

Parágrafo aprovado em 29/12 e aplicado na seção 5 (mesma `VERSAO` 2026-12-28 do ranking); a revisão do advogado fica para depois.

Parágrafo aplicado:

> **Google Agenda (opcional, só a equipe).** Cada pessoa da equipe pode ligar a própria conta do Google a uma agenda separada,
> chamada "Overtraining", criada pela plataforma. Vão para essa agenda os compromissos em que a pessoa é a responsável, os
> eventos pessoais dela e os retornos de interessados sob sua responsabilidade. Dos compromissos vão o tipo (por exemplo,
> "Consulta"), a data, o horário, o local e o link da chamada. Dos retornos vão a palavra "Retorno" e a data. Dos eventos
> pessoais vão a data, o horário, o local, a repetição e, quando o aplicativo oferecer a opção "Mostrar o título dos meus
> eventos" e ela estiver ligada (vem ligada), o título escrito pela pessoa; sem essa opção, ou com ela desligada, vai só
> "Compromisso". A plataforma não envia o nome do aluno ou do interessado, e-mail, telefone, observações, descrições, dados de
> saúde nem cobranças; o que a pessoa digitar no local, no link ou no título vai como foi escrito.
>
> Enquanto a sincronização nos dois sentidos não for oferecida no aplicativo, a plataforma só envia e não lê nenhuma agenda do
> Google. Quando for, ela passa a ler também a agenda "Overtraining", e somente ela: as outras agendas da pessoa não são lidas.
> Um evento criado nessa agenda vira evento pessoal de quem conectou, com título, data, horário, dia inteiro, local e
> repetição, sem convidados, descrição nem anexos. Mudança ou exclusão de evento pessoal feita lá vale também na plataforma.
> Mudança ou exclusão de compromisso ou retorno feita lá não é aplicada sozinha nem avisa o aluno: a pessoa vê a diferença e
> escolhe aplicar, com os avisos normais de uma edição, ou manter, e aí o Google volta ao que está na plataforma. O assistente
> de inteligência artificial não consulta os eventos pessoais nem a agenda "Overtraining" do Google.
>
> Desconectar apaga a agenda "Overtraining" no Google e revoga o acesso; o que está na plataforma continua nela. Para a conexão
> funcionar, a plataforma guarda, de forma protegida, a autorização dada pela pessoa e a ligação entre os itens dos dois lados.
> Ela não recebe a senha nem o e-mail da conta do Google. O que vem do Google não é vendido, nem usado para propaganda ou para
> treinar modelos de inteligência artificial. O uso das informações recebidas das APIs do Google segue a Política de Dados do
> Usuário dos Serviços de API do Google, inclusive os requisitos de uso limitado. [REVISAR COM ADVOGADO: envio de dados de
> compromisso ao Google e transferência internacional]

## Antes de desligar a chave (depois de ligada)
Encerrar as conexões **antes**: com `TREINOS_GOOGLE_AGENDA_HABILITADO=false` o job não roda e as rotas dão 503, então os
tokens ficariam guardados e a agenda "Overtraining" parada na conta de cada pessoa. Desconectar todas (ou marcar
`encerrar_em = now()` e esperar o job esvaziar `google_agenda_conexao`) e só então desligar.

## O que ficou para trás
- **Ordem para ligar (29/12):** 1) PR #591 no ar; 2) chave secreta na VPS; 3) PR #569 no ar; 4) Gustavo liga `_HABILITADO`.
- **Gustavo (passo 3):** no Google Cloud, criar o projeto, ativar a Google Calendar API, preencher a tela de consentimento
  (externa, app "Overtraining", política em `{APP_URL}/privacidade`, escopo `calendar.app.created`), pedir a verificação
  (em modo de teste o token vence em 7 dias: só usuários de teste) e criar o cliente OAuth "Aplicativo da Web" com o
  redirecionamento `{APP_URL}/treinador/google-agenda`. Na VPS: `TREINOS_GOOGLE_AGENDA_CLIENT_ID`, `_CLIENT_SECRET`,
  `_CHAVES` (`id:` + `openssl rand -base64 32`), `_CHAVE_ATIVA` e, por último, `_HABILITADO=true`; conferir se o compose da
  Central repassa as cinco variáveis.
- Texto de privacidade: o parágrafo da ida e volta já está na seção 5; a parte 2 não muda os termos.
- Confirmar as decisões 15, 20 e 21.
- A V235 tem função e gatilho: o classificador a marca `quebra` (deploy com parada curta).
- Nenhuma chamada real ao Google foi feita: falta um teste com conta real depois do passo 3.
- O local do compromisso e do evento pessoal é texto livre: se a equipe escrever um nome ali, ele vai ao Google.
