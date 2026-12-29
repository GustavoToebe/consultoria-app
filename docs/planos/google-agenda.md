# Google Agenda (só ida)

Situação: Em andamento · Onde: branch `google-agenda-eventos-23-12` (da `main`; a base entrou pelo PR #508) · Atualizado: 23/12/2026

## Objetivo
Cada membro da equipe liga a própria conta do Google e passa a ver os compromissos em que é o responsável numa agenda
separada ("Overtraining") do Google Agenda, sem nome de aluno. É a opção B de `agenda-etapa4-22-12.md`.

## Decisões
| # | Decisão | Valor | Quem decidiu |
| --- | --- | --- | --- |
| 1 | Caminho | API do Google Calendar, escopo `calendar.app.created`. Em 29/12 passou a ser ida e volta, só com a agenda "Overtraining" que a plataforma cria (as outras agendas da pessoa não são lidas); a volta entra na parte 2 de `agenda-criar-google-29-12.md`, até lá é só ida | Gustavo |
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

## Passos
- [ ] 1. API (V233, OAuth, fila e job, privacidade, testes com Google de mentira) — commit/run: —; feito e testado local em 23/12 (classes das áreas com migration e arquitetura), sem commit
- [ ] 2. Tela `treinador/google-agenda`, cartão em Configurações, textos e e2e — commit/run: —; feito e testado local em 23/12 (typecheck, lint, jest, e2e da tela, agenda e configurações), sem commit
- [ ] 4. Evento pessoal e retorno no Google (V235) e a grade de janeiro/2000 e dezembro do último ano na Agenda (a tela pedia atualizações e retornos fora da faixa de datas e a API respondia 400) — commit/run: —; feito e testado local em 23/12, sem commit
- [ ] 3. Gustavo: projeto no Google Cloud, tela de consentimento, verificação do Google e variáveis na VPS — commit/run: —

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
- **Gustavo (passo 3):** no Google Cloud, criar o projeto, ativar a Google Calendar API, preencher a tela de consentimento
  (externa, app "Overtraining", política em `{APP_URL}/privacidade`, escopo `calendar.app.created`), pedir a verificação
  (em modo de teste o token vence em 7 dias: só usuários de teste) e criar o cliente OAuth "Aplicativo da Web" com o
  redirecionamento `{APP_URL}/treinador/google-agenda`. Na VPS: `TREINOS_GOOGLE_AGENDA_CLIENT_ID`, `_CLIENT_SECRET`,
  `_CHAVES` (`id:` + `openssl rand -base64 32`), `_CHAVE_ATIVA` e, por último, `_HABILITADO=true`; conferir se o compose da
  Central repassa as cinco variáveis.
- Texto de privacidade: ver "Antes de ligar a chave".
- Confirmar a decisão 15.
- A V235 tem função e gatilho: o classificador a marca `quebra` (deploy com parada curta).
- Nenhuma chamada real ao Google foi feita: falta um teste com conta real depois do passo 3.
- O local do compromisso e do evento pessoal é texto livre: se a equipe escrever um nome ali, ele vai ao Google.
