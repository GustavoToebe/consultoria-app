# Confirmação de e-mail no cadastro de treinador

Situação: Implementado e verificado localmente, sem push e sem deploy; falta a decisão do Gustavo sobre a brecha do convite de equipe (achado 1 da revisão) antes de reabrir o cadastro · Onde: branch local `confirmacao-email-cadastro` (pasta `consultoria-app-confirmacao-email`, base `7d50c88a`, mesclada com a main `5d9df601`), commit `bb686531` · Atualizado: 28/11/2026

## Objetivo
Quem se cadastra como treinador só passa a existir (linha em `usuario`, consultoria criada) depois de provar, por um link enviado ao próprio e-mail, que o e-mail é seu. Isso fecha a tomada de consultoria pela adoção por e-mail do `ProvisionamentoService` e permite reabrir o cadastro com segurança.

## Estado na produção (28/11/2026, noite)
- `TREINOS_INTEGRACAO_ATIVA=true`: por isso o cadastro foi fechado **só pela variável** (`TREINOS_CADASTRO_ABERTO=false`, API recriada com `recriar.sh`, imagem `e520736efb33`). `GET /publico/configuracao` devolve `cadastroAberto:false` e o `POST /auth/cadastro-treinador` com corpo válido dá 404. A trava `@cadastroFechado` do proxy está comentada (`consultoria.caddy.modelo` na branch `proxy-cadastro-aberto` da Central, commits `d9c09c6` e `b7710b6`, sem push): quem abre e fecha é a variável.
- Consultorias criadas pelo cadastro aberto: **0** (consulta de leitura; o banco tem 1 consultoria, a do Saraiva).
- E-mail ligado na VPS (`TREINOS_EMAIL_HABILITADO=true`, provedor `resend`, chave presente; cota do plano grátis do Resend: 100 e-mails por dia, dividida com esqueci-senha, convites e lembretes).

## Como é hoje (código de `7d50c88a`)
- `AuthController.cadastroTreinador` → `CadastroTreinadorService.cadastrar` → `CriacaoDeConta.criarTreinador`: cria consultoria + usuário com a senha digitada e devolve a sessão na hora; e-mail repetido dá 409 `EMAIL_EM_USO`.
- `ProvisionamentoService` acha o administrador por `IntegracaoRepositorio.treinadorPorEmail` (só a tabela `usuario`, perfil de acesso total, ativo): se existe, **adota** (`VINCULADO`, sem convite); se não, cria consultoria + convite do sistema (`usuario_convite`, `criado_por` nulo, 7 dias).
- `ux_usuario_email` (índice único em `lower(email)`) vale no sistema todo.

## Decisões
| # | Decisão | Valor | Quem decidiu |
| --- | --- | --- | --- |
| D1 | Como fechar a brecha da adoção | **Confirmação de e-mail** (opção 2); "não adotar" (opção 1) descartada: o e-mail é único e o comprador não aceitaria o convite; adotar é o certo para quem se cadastra de graça e depois contrata | Gustavo (28/11) |
| D2 | `ProvisionamentoService` e contrato v1 com a Central | **Não mudam**; a adoção continua e passa a ser segura, porque só existe `usuario` com e-mail provado | Gustavo (28/11) |
| D3 | Plano padrão no cadastro (opção 3) | Fora deste plano; as duas armadilhas ficam em "Pendências soltas" | Gustavo (28/11) |
| D4 | Cadastro fechado (variável `false`) até esta correção estar em produção e revisada | Fechado | Gustavo (28/11) |
| D5 | **Desenho: tabela própria `cadastro_pendente`, sem criar consultoria no pedido** (substitui o desenho de reaproveitar o convite do administrador). A consultoria e o usuário nascem só na confirmação, por `CriacaoDeConta.criarTreinador`, que já existe | Sim | Gustavo (28/11) |
| D6 | ~~`consultoria.origem`~~ | **Deixa de ser necessário** | Gustavo (28/11) |
| D7 | Validade 48 h; um pedido por e-mail (o novo substitui o anterior e invalida o link antigo) | Sim | Gustavo (28/11) |
| D8 | Texto próprio "Confirme seu e-mail", montado na API com `EnviadorDeEmail.Mensagem` (como `AvisoDeTrocaDeEmailDeAcesso` e `LembretesDeCobranca`): preparar na transação, enviar depois do commit, nada do endereço em log; não usa o texto de convite da biblioteca | Sim | Gustavo (28/11) |
| D9 | Cota do Resend: teto diário só para e-mails de cadastro e limite por e-mail, além do Turnstile e do limite por IP; acima do teto o pedido responde 202 sem enviar. Números propostos: **3 por e-mail por hora, 20 por dia no total** (20% da cota), confirmação 20 por IP a cada 10 min | Proposta | **Claude, a confirmar** |

## Impedimentos checados no código (nenhum bloqueia)
- **Tabela e permissões:** o app role recebe a tabela nova pelo `ALTER DEFAULT PRIVILEGES` de `scripts/roles-banco.sql`; tabela global, sem `@TenantId`, acessada por JDBC com a regra de SQL nativo justificada no `ArquiteturaTest`. Próxima migration livre: **V120** (a última da `main` é a V119).
- **Limites:** `ContadorBanco.tentar(chave, agora, janela)` já aceita janela própria; só o `LimiteTentativas` fixa a janela de 600 s. Basta novos métodos (por e-mail em 1 h, total do dia em 24 h, confirmação por IP) que passam a janela.
- **Rotas:** o `SecurityConfig` lista as rotas públicas de `/auth` (e a regra de CSRF, linhas 44, 45 e 121 a 126) uma a uma: a rota de confirmação entra nas duas listas.
- **E-mail "de verdade":** o padrão é `plataforma.auth.email.provedor=log` (finge o envio). O cadastro só abre se `habilitado` e provedor diferente de `log`. O perfil de teste usa provedor `log` com `EmailDeTeste`: entra a propriedade `treinos.cadastro.aceita-provedor-log` (padrão `false`, `true` só em `application-test.yml`).
- **Tempo de resposta:** com e-mail novo o pedido grava e envia, com e-mail existente não: o envio sai em **thread virtual** depois do commit (a mesma estratégia do esqueci-senha da biblioteca), então a diferença que sobra é uma escrita de uma linha. Risco residual aceito e registrado.
- **Convite da Central vencido:** `convitePendenteDoAdministrador` e a reemissão ignoram a validade. A trava do R1 usa a mesma noção (convite do sistema **não usado**, vencido ou não), para a Central poder reemitir sem o e-mail já ter conta.
- **Concorrência na confirmação:** trava da linha do pedido (`for update`) + `ux_usuario_email` como rede de segurança; perder a corrida vira "link inválido".

## Desenho
1. **Migration V120 `cadastro_pendente`**: `id`, `email` (normalizado, único em `lower(email)`), `nome_consultoria`, `nome`, `codigo_hash` (único), `expira_em`, `criado_em`. Dado pessoal (e-mail e nomes): nunca em log nem em mensagem de erro; apagado na confirmação e pela limpeza.
2. **Pedido** `POST /auth/cadastro-treinador` com `{nomeConsultoria, nome, email, turnstileToken}` (**sem senha**): fechado = 404 antes de tudo; e-mail não "de verdade" = 503 `CADASTRO_INDISPONIVEL`; Turnstile e limite por IP como hoje; conta o limite por e-mail e o teto do dia **sempre** (assim o limite não revela se o e-mail existe). Responde **202 com corpo fixo** exista o e-mail ou não (sem 409 `EMAIL_EM_USO`). Só grava e envia se: não há `usuario` com o e-mail, não há convite da Central não usado para o e-mail e os limites permitem. Gravar = substituir o pedido anterior do e-mail (link antigo morre). Link `APP_URL/cadastro-confirmar#codigo=<token>` (fragmento), token opaco (`OpaqueTokenGenerator`), só o hash no banco.
3. **Confirmação** `POST /auth/cadastro-treinador/confirmar` com `{codigo, senha}` (código no corpo, nunca no caminho): limite por IP; hash → pedido vigente, trava, confere de novo `usuario` e convite da Central (R1); `RegrasSenha`; `CriacaoDeConta.criarTreinador` + receitas padrão + sessão, **exatamente o que o cadastro faz hoje**; apaga o pedido. Qualquer falha (código inexistente, vencido, usado, e-mail que já tem conta) = a mesma resposta de link inválido. Existe convite da Central para o e-mail: não cria e responde com a orientação de usar o convite da contratação.
   **Contrato fechado (28/11, o mesmo passado à API, aos testes e ao app):** pedido = `POST /auth/cadastro-treinador {nomeConsultoria, nome, email, turnstileToken}` → **202 `{"aceito":true}`** sempre (404 fechado; 503 `CADASTRO_INDISPONIVEL` sem e-mail "de verdade"; 429 por IP); confirmação = `POST /auth/cadastro-treinador/confirmar {codigo, senha}` → 200 `LoginResponse`; 404 `CADASTRO_LINK_INVALIDO` ("Link inválido ou vencido. Faça o cadastro de novo.") para código inexistente, vencido, usado, malformado ou e-mail que já tem conta; 409 `CADASTRO_CONVITE_DA_CONTRATACAO` ("Este e-mail tem uma contratação em andamento. Use o convite enviado a ele.") sem criar nada; 429 por IP. Propriedades: `treinos.cadastro.aceita-provedor-log`, `treinos.cadastro.validade-horas`, `treinos.cadastro.limpeza-agendada`, `treinos.limites.cadastro-email-hora`, `cadastro-dia-total` e `cadastro-confirmar-ip`.
4. **Limpeza diária** (`@Scheduled`, cerca de 04:30 de Brasília, `TREINOS_CADASTRO_LIMPEZA_AGENDADA` padrão ligada, desligada nos testes): apaga **só pedidos vencidos há 24 h ou mais**; nunca toca em consultoria.
5. **App**: a tela de cadastro perde os campos de senha, mostra "Enviamos um link para o seu e-mail" depois do envio (com "Reenviar", respeitando o limite) e trata o 503; tela nova de confirmação (`/cadastro-confirmar`) com senha e confirmar senha; `app/src/api/rotas.ts` e o cliente da API.
6. **Docs**: seção do cadastro do `AGENTS.md`, `docs/integracao-central.md` e a Ajuda, se citar o cadastro.
7. **Reabertura**: só com deploy, revisão e testes verdes: `TREINOS_CADASTRO_ABERTO=true` na VPS (o proxy já está aberto), com o e-mail ligado.

## Riscos
- **R1, cruzamento cadastro × Central (encolhe).** Sem consultoria nem convite do cadastro, o provisionamento não vê pedido pendente: contratar antes de confirmar cria a consultoria da Central normalmente. A confirmação posterior encontra o `usuario` (depois que a pessoa aceitou o convite) ou o convite da Central não usado e **não cria nada**. Não sobra consultoria paga sem administrador.
- **R2, spam de e-mail a terceiros:** Turnstile, limite por IP, por e-mail e teto diário (D9).
- **R3, adoção** (critério c): continua por `treinadorPorEmail`, agora só com e-mail provado; prova por teste, sem alterar o `ProvisionamentoService` nem o contrato.
- **R4, cota do Resend:** o teto diário protege esqueci-senha e convites; acima dele o cadastro é silencioso (202 sem enviar), por escolha.

## (f) Contas criadas entre hoje e a correção
Hoje são **zero** e o cadastro está fechado. Regra: não reabrir antes da correção. Se mesmo assim existir alguma (reabertura indevida), é conta **sem e-mail provado**: listar por consulta de leitura (consultoria sem `direitos_locais`, criada depois da abertura de 28/11), nunca apagar dado automaticamente e decidir com o Gustavo caso a caso: desativar o login até o dono do e-mail provar a posse pelo "Esqueci minha senha", ou apagar se estiver vazia.

## Revisão independente
Revisão do `revisor` (advisor Opus) sobre o diff antes de qualquer merge: autenticação e quem pode ter conta (nada em `usuario` sem e-mail provado, não revelar a existência de e-mail, tempo de resposta), o SQL nativo e o isolamento, o cruzamento com o provisionamento (R1) e a migration.

### Resultado da revisão (28/11/2026, `revisor`, sobre o diff local)
Confirmado correto: nenhuma rota cria conta sem o código; token de 256 bits, só o hash no banco, link no fragmento; uso único e corrida entre confirmações (`FOR UPDATE` + `delete` na mesma transação); upsert por `lower(email)`; transação global fora do `TenantContext` e receitas depois do commit; respostas e cabeçalhos iguais no pedido; V120 e privilégios; CSRF.
Achados:
1. **Alto, anterior a esta mudança, confirmado no código (`EquipeService.convidar`/`aceitar` e `IntegracaoRepositorio.treinadorPorEmail`):** o convite de equipe devolve o código a quem convida, e `aceitar` cria um `TREINADOR` com o perfil do convite sem provar o e-mail; o provisionamento adota qualquer administrador ativo. Cenário: o atacante, com conta própria provada, convida `vitima@x` como Administrador, aceita o convite com senha dele e, quando a vítima contrata, a contratação vira `VINCULADO` à consultoria do atacante. A frase "fecha a adoção" vale só para o caminho do cadastro. **Não corrigido:** exige mudar o `ProvisionamentoService` (adotar só o fundador da consultoria, marcado na criação) ou o contrato do convite (gravar `email_confirmado_em` e não devolver o código quando o e-mail saiu): decisão do Gustavo. Variante menor: `PUT /alunos/{id}/acesso` cria usuário ALUNO com qualquer e-mail e bloqueia o cadastro daquele e-mail (não há adoção).
2. Médio, **corrigido**: o teto diário global contava todo pedido, inclusive os que não enviam; agora conta só o que grava e envia e registra um aviso sem dado pessoal quando dispara.
3. Baixo: diferença de milissegundos no pedido (e-mail com conta × novo), custo de sondagem alto pelo Turnstile e pelos limites. Aceito.
4. Baixo: corrida entre a confirmação e um provisionamento da Central no mesmo instante (nasceria também uma consultoria da Central com convite inaceitável). Fechar pede trava por e-mail no provisionamento, que não pode mudar. Aceito.
5. Baixo: o nome da conta é o do último pedido do e-mail, que pode ter sido de outra pessoa; a tela de confirmação não o mostra. Mostrar o nome da consultoria na confirmação reduziria o risco.
6. Baixo: nome repetido de consultoria numa corrida vira "link inválido" (`CriacaoDeConta` trata qualquer violação como `EMAIL_EM_USO`; código anterior ao cadastro).
7. Baixo: o app fixa "48 horas" e a API deixa a validade configurável (1 a 720 h).

## Testes
**Como o `ApiDeTeste` cria treinador (decisão):** continua usando o **pedido + confirmação pela API**, com o token lido do `EmailDeTeste`, e devolve o mesmo JSON de login de hoje. Motivos: o helper é construído com `new ApiDeTeste(mvc, json)` em 256 classes (333 chamadas), sem acesso a beans do Spring; criar pelo serviço (`CriacaoDeConta`) obrigaria a mudar todas elas ou a usar um acesso estático escondido; e passar pela API de verdade faz a suíte inteira exercitar o fluxo novo. Custo aceito: duas chamadas por treinador e os limites do perfil de teste altos (o teto do dia também), com `aceita-provedor-log=true`.

Integração (API):
- `CadastroComConfirmacaoIntegrationTest`: 202 idêntico (status, corpo e cabeçalhos) com e-mail novo, existente e com convite da Central; nenhuma linha em `usuario` nem em `consultoria` antes da confirmação; e-mail enviado com o link no fragmento e sem o endereço em log; confirmação cria consultoria, usuário, receitas e sessão; código usado, vencido, malformado ou de e-mail que já tem conta dão a mesma resposta; novo pedido do mesmo e-mail invalida o link antigo; fechado dá 404; sem e-mail "de verdade" dá 503 e `cadastroAberto:false`; limites (IP, e-mail, teto do dia) respondem 202 sem enviar; confirmação limitada por IP.
- `LimpezaDeCadastrosPendentesIntegrationTest`: apaga só pedido vencido há 24 h ou mais; mantém o vigente e o vencido há menos; nunca apaga consultoria; idempotente.
- `CadastroEProvisionamentoIntegrationTest`: confirmado + provisionamento = `VINCULADO` sem convite; contratar antes de confirmar cria a consultoria da Central e a confirmação posterior não cria nada; os testes atuais do provisionamento passam **sem alteração**.
- Atualizar: `ApiDeTeste`; `AuthIntegrationTest`, `CadastroFechadoIntegrationTest`, `VerificacaoHumanaIntegrationTest`, `ErroJsonIntegrationTest`; `FlywayMigrationIntegrationTest` e `PapeisBancoIntegrationTest` (+1 migration); `ArquiteturaTest` (SQL nativo do repositório novo); `application-test.yml`.

E2e (Playwright, 390 e 1280): cadastro sem senha mostra a mensagem de envio e igual para e-mail repetido; o link some com `cadastroAberto:false`; o 503 mostra o texto da API; a tela de confirmação define a senha com um código de teste e entra no painel; código inválido mostra o erro genérico.

Verificações: `mvn verify` (toca em `api/`), `typecheck`, `lint`, `jest` e a suíte e2e completa (mudança de contrato da API e de login).

## Passos
- [x] 1. Plano revisado com o desenho de `cadastro_pendente` (D5 a D9) — commit/run: o commit de docs que traz este arquivo, logo depois do `bb686531`
- [x] 2. API: migration V120, repositório, pedido, confirmação, e-mail, limites, limpeza, configuração — commit `bb686531`; `mvn verify` ✅ (BUILD SUCCESS, JaCoCo cumprido) sobre a árvore já com a main `5d9df601`
- [x] 3. Testes da API (helper, classes atualizadas e novas) — commit `bb686531`; `CadastroComConfirmacaoIntegrationTest`, `…LimitesIntegrationTest`, `CadastroTetoDiarioIntegrationTest`, `CadastroSemEmailDeVerdadeIntegrationTest`, `LimpezaDeCadastrosPendentesIntegrationTest`, `CadastroEProvisionamentoIntegrationTest`: 57 testes ✅ depois das correções da revisão
- [x] 4. App: tela de cadastro, tela de confirmação, cliente, e2e — commit `bb686531`; `e2e/cadastro-com-confirmacao.spec.ts` ✅ (390 e 1280)
- [x] 5. Verificações locais — `mvn verify` ✅; `typecheck` ✅, `lint` ✅ (0 erros, 10 avisos antigos), `jest` ✅ (578 suítes, 15.965 testes). E2e: **a rodada completa de 28/11 não vale**: sobrou um servidor de e2e órfão na porta 8099 (da primeira rodada, parada antes do merge) e as rodadas seguintes o reaproveitaram (`reuseExistingServer`), então testaram o build de antes do merge; por isso 14 testes de 6 specs pareciam falhar "também na main pura". Refeito em 29/11 com servidor novo (`CI=1`, porta `E2E_PORTA=8531`, `TEMP`/`TMP`/`TMPDIR` próprios, órfão encerrado): `ajuda`, `configuracoes`, `editor-mobilidade`, `evolucao-colunas`, `importacao-assistida`, `overtraining-pay-treinador` e `cadastro-com-confirmacao` = 198 testes ✅ no commit `e7ec9876`. **A suíte completa precisa ser refeita com build limpo depois do próximo merge da main.** Lição: ao parar uma rodada de e2e, conferir `netstat` da porta e matar o `servidor.mjs` antes de começar outra
- [x] 6. Revisão do `revisor` e correções — correções no `bb686531` (teto do dia só no pedido que envia, com log sem dado pessoal); achados sem correção nas Pendências soltas
- [x] 7. Docs (`AGENTS.md`, integração, liberação) — `bb686531`; Ajuda não ganhou texto (a Ajuda não descreve o cadastro) e os PDFs dos guias foram regerados uma vez depois do merge
- [ ] 8. Deploy e reabertura (`TREINOS_CADASTRO_ABERTO=true`), **só com ordem do Gustavo**, e só depois de decidir a brecha do convite de equipe e de ter o e-mail de verdade ligado (`TREINOS_EMAIL_HABILITADO` com provedor real) — commit/run: —

## Bateria de 29/11/2026 (sobre o merge com `origin/main` em `834db812`, HEAD `7c4d94e3`)
Uma verificação pesada por vez, e2e com build limpo (`CI=1`, porta 8531 e TEMP próprios, sem servidor órfão): `tsc` ✅; `lint` ✅ (0 erros, 10 avisos de variável não usada em testes); `jest` ✅ (578 suítes, 15.966 testes); `mvn verify` ✅ (4.035 testes, 0 falhas, 4 pulados, 36 min); e2e completa: 4.258 passaram, 424 pulados e **3 falharam**, todas intermitência de carga (`concluir-treino.spec.ts:111`, `cores-execucao.spec.ts:39`, `pontos-de-atencao.spec.ts:181`, esta com `page.goto net::ERR_ABORTED`); as três specs rodadas isoladas depois: 29/29 verdes. `TREINOS_CADASTRO_ABERTO` segue `false`; push no `main` fica para o Gustavo liberar.

## Fora do escopo
- Opção 3, plano padrão no cadastro (a consultoria nascer com `direitos_locais`): ver as duas armadilhas em "Pendências soltas" do README.
- Reenvio do mesmo e-mail com mensagem melhor para quem tem convite da Central: hoje a orientação aparece na confirmação.

## O que ficou para trás
- `CONSULTORIA_JA_VINCULADA` e o bloqueio de 72 h (README, "Pendências soltas").
- Diferença residual de tempo entre e-mail novo e existente (uma escrita), aceita.
