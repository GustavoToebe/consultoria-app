# Overtraining — Central de notificações (treinador e aluno)

Situação: Em andamento (N1 a N5 feitos na API e no app; N7 feito para o que já existe; desafio e mensagem do treinador pendentes; CI pendente) · Onde: main (app) e Central (`central-api-back` e painel) · Atualizado: 21/12/2026, conferido na `origin/main` do app (20/12, `7d2f40c8b`) e da Central (15/12, `38470d4`)

## Objetivo

Um sino com contador, um painel e um histórico, iguais no app do treinador e no do aluno, que reúnem tudo o que hoje só chega como push ou fica espalhado: avisos do sistema, **novidades da plataforma** (que já existem), comunicados da Central e (depois) mensagens e desafios. A primeira entrega é o do **treinador**, no desenho da captura de 21/12 (título, resumo, "há N dias", corpo formatado, Fechar e Marcar como lido). A mesma estrutura serve ao aluno.

## O que já existe (conferido na main)

- **Novidades do treinador já estão prontas** (plano `novidades-redesenho.md`, concluído em 15/12): textos em `app/novidades/*.md` → `gerado/novidades.ts` → `app/src/novidades/` (`fonte`, `regras`, `JanelaDeNovidades`); página `/treinador/novidades` no rodapé do menu com a contagem de não vistas; janela de entrada com "Entendi" e "Lembrar amanhã"; API `GET /novidades/estado`, `POST /novidades/vistas` e `POST /novidades/adiar` (aluno recebe 403); tabela `novidade_vista` e `usuario.novidades_adiadas_ate` (V150). Tipos Novidade (azul), Melhoria (violeta) e Correção (verde). É nota de versão: entra com o deploy do app.
- **Push:** `TipoDePush` tem COMPROMISSO, PLANO_LIBERADO, ATUALIZACAO_ATENCAO, NOTA_NO_TREINO, COBRANCA_ATRASADA, ACESSO_PAUSADO, REENGAJAMENTO e SATISFACAO; as preferências ficam em `/eu/preferencias-de-push`.
- **Não existe:** sino, caixa de entrada, histórico de notificações, nada equivalente para o aluno. O `ListaDeNotificacoes.tsx` da agenda é lembrete de compromisso, não caixa de entrada. O `Cabecalho` já aceita `acoes` (é onde o sino entra). O plano `notificacao-treino-ao-vivo.md` está em andamento numa branch sem push e mexe no push: conferir antes de N1.
- **Central:** não tem comunicados nem novidades. Tem o canal Central → app por HMAC (contrato de integração v1, seção 5, até a 5.6) e um painel Angular onde a tela nova entra.

## Decisões

| # | Decisão | Valor | Quem decidiu |
| --- | --- | --- | --- |
| 1 | Público | Treinador e aluno, mesma estrutura; começa pelo treinador | Gustavo (21/12) |
| 2 | Novidades não são refeitas | O sino lista as novidades existentes (mesma fonte e mesmo estado `novidade_vista`) como um tipo. Uma contagem só no sino; o item "Novidades" do menu deixa de ter contador próprio e a página `/treinador/novidades` vira a lista completa, aberta pelo "Ver todas as novidades" do painel e pela Ajuda. Nada de segunda fonte | Proposta, conferido na main |
| 3 | Fonte única dos avisos | Todo push que já existe (`TipoDePush`) também grava um item no sino, com o mesmo texto fixo e genérico. O push vira só o aviso; o sino é o histórico | Proposta |
| 4 | Comunicados da Central | Tabela global, publicada pela Central por endpoint HMAC (seção nova do contrato v1) com tela de comunicados no painel da Central. Diferem das novidades: não dependem de deploy, têm público (treinador, aluno ou todos), agenda e expiração (manutenção, aviso comercial, campanha) | Gustavo (21/12) |
| 5 | Corpo do comunicado | Markdown limitado (títulos, negrito, lista, link, imagem), desenhado nativamente. Nunca HTML. O renderizador das novidades é reaproveitado e ganha imagem | Proposta |
| 6 | Preferências | As de push que já existem; o sino sempre registra | Proposta |
| 7 | Retenção | 90 dias para itens lidos; comunicado some ao expirar | Proposta |
| 8 | Offline | Fora do pacote do aluno. Guarda a última página em cache; "marcar como lida" é online, com atualização na hora | Proposta |
| 9 | Atualização | Sem websocket: ao abrir o app, ao focar a tela e ao chegar um push, no máximo 1 vez por minuto, no padrão de `dominio/perfilDaSessao` | Proposta |
| 10 | Conversas das automações | A "caixa privada" do passo 3A de `registro-e-acompanhamento-21-12.md` segue sendo a conversa; o sino só avisa e abre ela | Proposta |
| 11 | Destino do toque | Só rota interna do app, validada. Nunca URL externa com token | Regra do projeto |
| 12 | Janela de entrada | A janela "Entendi / Lembrar amanhã" das novidades continua só para novidade nova; comunicado urgente (marcado na Central) também abre janela | Proposta |

## Passos

- [x] N1. API: tabela `notificacao` (`@TenantId`, por usuário), serviço de registro chamado pelo `PushService`, listagem unificada (notificações + o estado das novidades, que o app junta ao conteúdo que já tem), contagem e "marcar como lida" (uma e todas) — feito no commit 3dd762f22 (V173 provisória; `GET /notificacoes`, `GET /notificacoes/contagem`, `POST /notificacoes/{id}/lida`, `POST /notificacoes/lidas`); run da CI: pendente. REENGAJAMENTO e SATISFACAO (push direto, fora da fila) passaram a gravar o aviso no N7
- [x] N2. API: `comunicado` (global) e `comunicado_leitura` entram na listagem unificada, alimentados por um job que **busca** `GET /integracao/v1/produtos/TREINOS/comunicados` na Central (contrato 6.10, HMAC do `CentralClient`; sem rota de entrada nem endpoint de publicação no app; a cada 10 min, `treinos.comunicados.intervalo-ms`, só com a integração ligada), com upsert pelo id e revalidação do corpo e do destino — feito no commit 3dd762f22 (V174 provisória); run da CI: pendente
- [x] N3. Regra pura em `dominio/notificacoes.ts` (agrupar por dia, "há N dias", contagem "99+", ícone por tipo, destino válido, soma de notificações + novidades + comunicados) com teste — feito no commit c74a33caa (mais `ItemDoSino`, `ListaDoSino` e as rotas `listarNotificacoes`, `contagemDeNotificacoes`, `marcarNotificacaoLida` e `marcarTodasNotificacoesLidas` em `api/`); run da CI: pendente
- [x] N4. App do treinador: sino no `Cabecalho`, painel lateral (folha no celular), abas Todas e Não lidas, "Marcar todas como lidas", folha do comunicado (Fechar e Marcar como lido), "Ver todas as novidades", e retirada do contador do item Novidades do menu — feito nos commits 754b5d787, bc30c9b1f e f5fe049cb; run da CI: pendente. **Revisto em 21/12 (decisão do Gustavo: sino só no Início perde o sentido):** o sino fica no canto de cima à direita de **toda tela do treinador**, em toda largura, pelo `ui/Cabecalho` (`ContextoDoTopo`, dado pelo layout do treinador; coluna própria à direita, fora das `acoes`, que descem de linha no celular; título quebra, sem reticências) e pela linha da trilha do `CabecalhoDaFicha`; 22/12: nas telas com a seta na trilha (`setaNaTrilha`, editores no PC) o sino também vai para a linha da trilha, porque a coluna ao lado do título fazia o "Publicar" descer de linha em 1280. O item Início do menu deixou de levar o número (o mesmo número duas vezes na tela confundia). O topo do menu lateral continua sem o sino (cortava o nome da consultoria). E2e: `sino-do-treinador.spec.ts` (Alunos, Números, Ajuda, ficha e editor de treino em 360, 390, 430 e 1280, sem rolagem para o lado); commit: pendente (sem commit nesta unidade); run da CI: pendente.
- [x] N5. App do aluno: mesmo sino e painel no Início, histórico em `/aluno/notificacoes` (sem novidades, que são só do treinador) — feito nos commits 754b5d787, bc30c9b1f e f5fe049cb; run da CI: pendente.
- [ ] N6. Central: seção nova no contrato v1, rota HMAC, e tela no painel para escrever, agendar e expirar comunicados (repositório `central`) — feito nos commits locais 21a053b (back, V021) e a7a00f8 (painel) da branch `central-comunicados-21-12`; run da CI: pendente. **Contrato mudou de direção:** o app **busca** `GET /integracao/v1/produtos/{produto}/comunicados` (contrato v1, 6.10, HMAC existente); o N2 do app vira uma busca periódica, sem rota de entrada nem endpoint de publicação no app
- [ ] N7. Ligar os tipos novos conforme as outras frentes entram (exame enviado, desafio, mensagem do treinador, cobrança) — **feito em 21/12 para o que já existe no código** (branch `aviso-exame-21-12`, commit: pendente; run da CI: pendente): `EXAME_ENVIADO` (exame cadastrado pelo aluno → só o responsável do aluno, ativo, com `EXAME_LER` e `ALUNO_SENSIVEL_LER`; sem ele, ninguém; sem push) e `SATISFACAO` e `REENGAJAMENTO` (saem direto e agora gravam o item; o reengajamento só quando o push chegou). Cobrança (`COBRANCA_ATRASADA` e `ACESSO_PAUSADO`) já gravava desde o N1. **Pendentes:** desafio e mensagem do treinador, porque as frentes não existem no código.
- [ ] N8. Separar trabalho de novidade (pedido do Gustavo de 22/12; branch `notificacoes-painel-22-12`, base `b78e0ebf3`; commit e run da CI: pendentes). Troca as decisões 2 (a contagem do sino inclui as novidades) e o "Todas e Não lidas" do N4:
  - abas "Para você" (avisos e comunicados) e "Novidades" (as do app), com "Só não lidas" e "Marcar todas como lidas" da aba aberta; o número do sino conta só "Para você" e novidade não vista vira um ponto;
  - novidades sem `destaque` numa linha por semana, que abre `/treinador/novidades?semana=`; `publico` (treinador, aluno ou interno, padrão treinador) no arquivo da novidade, e a interna nem entra no pacote do app;
  - avisos iguais da equipe no mesmo dia numa linha; o destino vai à própria atualização, cobrança ou ficha; "Marcar como não lida" (`DELETE /notificacoes/{id}/lida` e `POST /novidades/nao-vistas`); aviso de cobrança só com `ALUNO_LER` e `FINANCEIRO_LER`;
  - texto aberto com ← (mesmo ponto da lista), ✕ que fecha tudo, Anterior e Próxima e "Ver no app".
  - **Espera o Gustavo:** a lista de público e destaque das novidades já publicadas (nada foi reclassificado) e os tipos de aviso que o pedido cita e não existem: atualização enviada sem ponto de atenção, atraso avisado pelo aluno, mensagem, contrato assinado, cobrança paga ou com falha, interessado novo e menção na comunidade. **01/01/2027 (V626, branch `alimentos-avisos-novidades`; commit e run da CI: pendentes):** atraso avisado, resposta de aluno, contrato assinado, cobrança paga online e interessado estão no sino, cada um desligável, sem push novo. Seguem de fora a menção na comunidade (a função não existe), a cobrança com falha e a atualização sem ponto de atenção.

N1 e N2 ficam com o `executor` (contrato e migration); N3 também; N4 e N5 vão para o `executor-front`; N6 é outro repositório: ler o `AGENTS.md` da Central, mapear os dois lados e levar o HMAC à revisão. Ordem: Central (N6) antes do app (N2) quando houver rota nova. Antes de N1, ler `PushService` e `docs/regras/api-integracoes-e-plataforma.md` (Push do Expo): confirmar se o registro cabe na mesma transação do evento ou precisa ser idempotente por chave.

## Como fica

**Treinador.** Sino no cabeçalho com o número de não lidas. Abre um painel à direita no PC e uma folha embaixo no celular. Itens agrupados por dia, com ícone, título, texto curto, "há 2 h" e um ponto nos não lidos. Tocar abre o destino (a atualização do aluno, o treino com a nota) e marca como lida. Comunicado e novidade abrem a folha da captura: título, resumo, data, corpo, **Fechar** e **Marcar como lido**. No alto do painel, "Marcar todas como lidas" e as abas Todas e Não lidas. "Ver histórico" leva à página completa.

**Aluno.** O mesmo sino no Início. Itens: plano liberado, compromisso atualizado, lembrete de atualização, mensagem do treinador (quando a frente das automações entrar), desafios e comunicados para alunos. O aluno só vê os próprios itens.

## Dados

- `notificacao`: id, consultoria, usuário, tipo, título, texto, destino, chave de origem, criada em, lida em. Única por usuário, tipo e chave, para reenvio não duplicar.
- `comunicado` (global): título, resumo, corpo, público, urgente, publicar em, expira em, destino opcional. `comunicado_leitura`: usuário, comunicado, lida em (no mesmo molde de `novidade_vista`).
- Rotas por usuário autenticado, sempre só as dele: listar, contagem, marcar uma e marcar todas. Recurso de outro usuário responde 404.

**Aceite.** Treinador A não vê notificação de B nem de outra consultoria (404). Um push repetido não cria dois itens. "Marcar todas" zera o contador do aparelho e do outro aparelho do mesmo usuário na próxima atualização. Novidade já vista continua vista (não reaparece no sino). Comunicado publicado pela Central aparece para o público certo, some ao expirar e não chega ao aluno se o público for treinador. Contador anunciado ao leitor de tela ("3 notificações não lidas"). Funciona em 390 e 1280 px, claro e escuro.

## Fora do escopo

- Chat, notificação por e-mail e WhatsApp, central de preferências por tipo além do push, push novo, editor visual de comunicado no app, novidades para o aluno.

## O que ficou para trás

- Nenhuma entrega iniciada. Mexe em peça compartilhada (cabeçalho): suíte e2e completa.
