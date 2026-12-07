# Onboarding rápido do aluno: Planos na inscrição, Aprovar em 1 passo, Login OTP sem senha, Anamnese por link e Editor ágil (04/12)

Situação: Aprovado pelo Gustavo em 04/12/2026 — **implementar as 4 frentes completas de uma vez** · Onde: branch `feat/onboarding-otp-anamnese` (worktree `.claude/worktrees/onboarding-otp-anamnese`, base `origin/main`) · Atualizado: 05/12/2026 (D19, ajuste "entrada do aluno por código, avisar na hora", branch `entrada-e-acesso-ajustes`, sem push)

> **Instrução de execução para o Claude:** Implementar **as 4 frentes completas de uma só vez**, seguindo a divisão em ondas e donos de arquivo abaixo (nunca dois agentes escrevendo no mesmo arquivo; uma única migration `V139` (provisória: renumera só se outra frente tomar o número antes do merge) com um único dono; `mvn verify` e suíte `e2e` um de cada vez no fechamento, commits na branch, push e um PR; sem merge, deploy, OTA nem APK (isso é da sessão Handoff, com o ok do Gustavo)). Atualizar `AGENTS.md`, Ajuda (`conteudo.ts` + `node scripts/guias/gerar.mjs`) e contagens de migrations no fechamento.

---

## Objetivo
Eliminar a burocracia na entrada de alunos para o treinador e para o aluno:
1. Permitir ocultar planos comerciais internos (`Free`, `Aluno antigo`, etc.) e desligar a seção de planos por link de inscrição/ficha rápida;
2. Unificar a conversão de Interessados em **1 passo ("Aprovar aluno")** copiando o WhatsApp, gerando contratação/cobrança, liberando o acesso ao app na hora e entregando mensagem pronta de boas-vindas para o WhatsApp;
3. Trocar o fluxo manual de "Gerar convite + criar senha" por **acesso imediato pelo e-mail com login por código de 6 dígitos (OTP)** para o aluno (mantendo contingência manual no menu `⋯` e senha + MFA para a Equipe);
4. Permitir enviar/copiar **link direto de uso único da Anamnese** (`/anamnese#codigo=...`) para o aluno responder sem precisar logar antes (além de continuar disponível logado no app), e acelerar o **cadastro/edição de Anamnese e Inscrição** com modelos prontos de fábrica, tela unificada da Inscrição e adição/publicação rápida no editor.

---

## Decisões (confirmadas pelo Gustavo em 04/12/2026)

| # | Decisão | Valor | Quem decidiu |
| --- | --- | --- | --- |
| D1 | **Planos na Inscrição e Ficha rápida (2 níveis)** | **(1)** Flag `mostrar_na_inscricao boolean NOT NULL DEFAULT true` em `plano_comercial` (`Financeiro › Planos`), filtrada em `PlanosDaInscricao.ativos`: planos internos desmarcados nunca saem em rota pública nem são aceitos em `planoComercialId` público. **(2)** Flag `perguntar_plano boolean NOT NULL DEFAULT true` em `questionario` (configuração de cada link público de `INSCRICAO` e Ficha rápida): desligada, `GET /publico/inscricoes/{codigo}` devolve `perguntarPlano = false` e `planos = []`, escondendo toda a seção "Plano / Qual plano combinou?" (inclusive a pergunta `plano_combinado` da Ficha rápida). `mostrarPrecoDosPlanos` só tem efeito quando `perguntarPlano = true`. | Gustavo, 04/12 |
| D2 | **Campos da Inscrição / "Outro"** | `INSTAGRAM` entra em `CampoDaInscricao` (pode ser escondido por link, ex.: Ficha rápida enxuta; links existentes mantêm visível por padrão). Na página completa, o texto complementar de `"Outro / ainda não sei"` (`planoOutroTexto`) passa a **opcional** no app (igual à API, que já aceita nulo). Na `criarFichaRapida`, o campo `EMAIL` nasce visível e **obrigatório** (`emailObrigatorio` ou validação quando `EMAIL` visível na Ficha rápida) para o aluno já chegar com e-mail de acesso. | Gustavo / análise aprovada, 04/12 |
| D3 | **Login do Aluno por OTP de 6 dígitos no e-mail (padrão) e Equipe com senha + MFA** | **Aluno (`/aluno/entrar`):** fluxo principal é digitar o e-mail → receber código numérico de **6 dígitos** (validade de 10 min, uso único, hash SHA-256 em tabela global `codigo_login_email`, até 5 tentativas erradas do código antes de invalidá-lo, protegido por Turnstile no pedido + `LimiteTentativas` por IP e por e-mail; resposta sempre `202 {"aceito":true}` para nunca enumerar contas; **substituído pela D19 em 05/12**). Digitar o código válido abre a sessão normal (`AuthService.sessaoNova`: JWT 15 min + refresh de 30 dias). Link discreto *"Entrar com senha"* continua disponível em `/aluno/entrar` para alunos que tenham senha definida. **Equipe (`/treinador/entrar`):** mantém login atual por **senha + MFA** (`usuario` de `TREINADOR` continua exigindo `senha_hash NOT NULL` por CHECK no banco). | Gustavo, 04/12 |
| D4 | **Fim do "Gerar convite" obrigatório — Acesso nasce liberado pelo e-mail** | `usuario.senha_hash` passa a aceitar `NULL` **apenas** para `papel = 'ALUNO'` (`CHECK (papel = 'TREINADOR' AND senha_hash IS NOT NULL OR papel = 'ALUNO')`). Quando o treinador cria aluno com e-mail (`POST /alunos`, `PUT /alunos/{id}` em aluno ainda sem acesso, importação ou `Aceitar/Aprovar` inscrição) e o e-mail ainda não está em `usuario`, o serviço **já cria e vincula o `Usuario` ativo sem senha (`senha_hash = null`)** na mesma transação (levando `telefone_sem_acesso` para `usuario.telefone`). Se o e-mail já estiver em uso em outra conta (`usuario.existeEmail`), no cadastro manual/importação o aluno é salvo sem acesso com aviso claro (não perde a ficha) ou no `CartaoAcesso` acusa `EMAIL_EM_USO`. | Gustavo, 04/12 |
| D5 | **Contingência manual no `CartaoAcesso` (menu `⋯`)** | No `CartaoAcesso`, quando o aluno já tem `Usuario` liberado, a situação mostra `"Acesso liberado"` com o e-mail de acesso, botão `"Enviar acesso no WhatsApp"` (mensagem pronta explicando que basta digitar o e-mail e o código de 6 dígitos) e `"Alterar e-mail"`. No menu `⋯` (`Ações do acesso`), permanecem como contingência: `"Definir senha provisória"` (`PUT /alunos/{id}/acesso`) e `"Gerar link de convite"` (caso o e-mail da consultoria/Resend esteja desligado ou o aluno queira trocar o próprio e-mail pelo convite), além de Pausar e Desativar acesso. `UsuariosDoApp.buscarPorLogin` filtra `u.getSenhaHash() != null` para que conta sem senha nunca autentique por senha em branco. | Gustavo, 04/12 |
| D6 | **"Excluir minha conta" para aluno sem senha (OTP)** | Em `POST /aluno/conta/excluir`, se o aluno tem `senha_hash != null`, aceita `senha` (como hoje) **ou** `codigoOtp`; se `senha_hash == null`, o `CartaoExcluirConta` envia um código de 6 dígitos (`POST /aluno/conta/excluir/codigo`, autenticado `ALUNO`, limitado por `LimiteLogin`) e confirma com `{codigoOtp, confirmacao: "EXCLUIR"}`. Mantém conformidade total com App Store 5.1.1(v) e Google Play. | Análise aprovada, 04/12 |
| D7 | **Correção do WhatsApp perdido no aceite + Aprovação em 1 passo em Interessados** | **(a) Correção de bug:** `InscricaoService.aceitar` passa `i.getWhatsapp()` no 3º argumento (`telefone`) de `AlunoRequest` (hoje passa `null` e perde o WhatsApp!). **(b) Fluxo de 1 passo (`POST /inscricoes/{id}/aprovar` ou extensão de `aceitar`):** um único botão primário `"Aprovar aluno"` na `FolhaDaInscricao` (e no Kanban ao mover para Aceitas) abre uma única folha/painel enxuto já preenchido com: E-mail de acesso (editável ali se veio vazio), opção de pagamento (`Pagamento confirmado` com plano + valor para já criar `ContratacaoAluno` + 1ª cobrança paga na hora quando Financeiro ativo e usuário tem `FINANCEIRO_ALTERAR`, **ou** `Aceitar sem cobrança / cobrar depois`), e seletor de Anamnese (padrão marcada). Numa única ação cria: Aluno (com WhatsApp + Instagram + Sexo + Objetivo) + Acesso OTP liberado + Contratação/Cobrança (opcional) + Anamnese com link gerado. O pós-aprovação exibe `"Enviar boas-vindas no WhatsApp"` (`wa.me/55...`) e `"Copiar mensagem"` já com o link da anamnese + instruções de acesso ao app! | Gustavo, 04/12 |
| D8 | **Link público de uso único da Anamnese (`/anamnese#codigo=...`) + também logado no app** | Toda anamnese `PENDENTE` passa a ter um código opaco de 256 bits (`OpaqueTokenGenerator`, guardado **somente** como SHA-256 em `anamnese.codigo_publico_hash`, único). O código bruto vai **exclusivamente no fragmento** `APP_URL/anamnese#codigo=...` (lido e limpo da barra de endereço com `useSemFragmentoNoEndereco`, enviado só no corpo/cabeçalho, nunca em path, query, log ou auditoria). `POST /alunos/{id}/anamneses` e `POST /anamneses/{id}/link` (`ANAMNESE_ALTERAR` + `ALUNO_SENSIVEL_LER`, gera/renova o hash enquanto `PENDENTE`) devolvem `{link}` (`Cache-Control: no-store`). Na `FolhaEnviar`, no `CartaoAnamnese` (item `PENDENTE`) e no pós-aceite aparecem **"Enviar e copiar link"**, **"Copiar link"** e **"Enviar no WhatsApp"**. | Gustavo, 04/12 |
| D9 | **Segurança LGPD estrita na Anamnese pública** | As rotas públicas (`AnamnesePublicaController` em `CONTROLLERS_PUBLICOS`, descoberta de tenant via `AnamnesePublicaBusca` em `SQL_NATIVO_PERMITIDO` filtrando `situacao = 'PENDENTE'` e `codigo_publico_hash`) **NUNCA devolvem respostas salvas nem dados do cadastro do aluno**: `POST /publico/anamneses/consultar {codigo}` devolve apenas `{consultoria: MarcaPublica, primeiroNome, anamneseId, questionarioVersaoId, modelo: PerguntasPublicas, fotosHabilitadas}` (`no-store`, limite por IP em `LimiteTentativas`). Fotos de referência das perguntas e upload de fotos da resposta usam o mesmo `codigo` (no cabeçalho `X-Anamnese-Codigo` / multipart) só enquanto `PENDENTE`. No `POST /publico/anamneses/enviar {codigo, questionarioVersaoId, respostas}`, valida com `ValidadorAtualizacao`, executa o mesmo `PerfilDaAnamnese` (preenchendo campos vazios do aluno ou gerando pendências de revisão), muda para `ENVIADA`, **zera `codigo_publico_hash = null` na mesma transação** (link morre imediatamente após o envio!) e grava auditoria `ANAMNESE_ENVIADA`. Dispensar ou anonimizar também zera o hash. Enquanto `PENDENTE`, o aluno **também** pode responder logado no app (`/aluno/anamnese`), o que igualmente zera o hash público. | Gustavo, 04/12 |
| D10 | **Destino `TELEFONE` na Anamnese sem acesso** | Com a V048 (`aluno.telefone_sem_acesso`) e a D4, se um aluno sem `Usuario` responder a pergunta com destino `TELEFONE` na anamnese (ex.: pelo link público quando não tinha e-mail), `PerfilDaAnamnese` grava em `aluno.telefone_sem_acesso` quando vazio (em vez de ignorar), e `aplicar` funciona com ou sem `Usuario`! | Análise aprovada, 04/12 |
| D11 | **Editor e Cadastro rápido de Anamnese e Inscrição (Frente 4)** | **(a) Modelos prontos (`FABRICA`):** `POST /questionarios` passa a aceitar `origem = FABRICA` também para `ANAMNESE` (com opção de modelo `COMPLETA` — rotina, treino, lesões, hábitos alimentares, medidas/peso e fotos guiadas com `DestinoNoPerfil` já ligado — ou `ESSENCIAL` curta de 10 perguntas) e para `INSCRICAO` (`CAPTACAO` completa e `FICHA_RAPIDA`). **(b) Configuração da Inscrição unificada no Editor:** no `EditorQuestionario` de `INSCRICAO`, incorporar o painel de configuração do link daquele questionário (`aberta`, `perguntarPlano`, `mostrarPrecoDosPlanos`, `camposOcultos` incluindo `INSTAGRAM`, `responsavelId`, `textoApresentacao` e botão `Copiar link`), alimentando a Prévia ao vivo com os campos fixos e planos reais daquele questionário (não apenas do padrão!), mais botão `"Editar perguntas e campos"` direto em `CartaoLinkInscricao`. **(c) Edição e publicação rápida:** barra de adição rápida em 1 clique no rodapé de cada seção (`+ Texto`, `+ Escolha única`, `+ Múltipla`, `+ Sim/Não`, `+ Fotos`, `Mais tipos…`) e botão primário **"Publicar"** que já salva o rascunho pendente + publica numa única ação (abrindo modal só se houver avisos do `ValidadorQuestionario`). | Gustavo, 04/12 |
| D12 | **Escopo de implementação** | **Implementar as 4 frentes de uma vez só** na árvore atual, organizadas nas ondas abaixo. | Gustavo, 04/12 |
| D13 | **Migration única** | Usar **`V139__onboarding_otp_e_anamnese_por_link.sql`** (a última em produção, `origin/main`, era a V137; **renumerada de V138 para V139 em 05/12/2026**, porque a lista de espera da landing tomou a V138 na `main` antes do merge: arquivo `V139__onboarding_otp_e_anamnese_por_link.sql`, total 132 nos dois testes). Subir em `+1` o total esperado em `FlywayMigrationIntegrationTest` e `PapeisBancoIntegrationTest`. | Gustavo, 04/12 |
| D14 | **OTP: limites por e-mail e comparação** | Além das 5 tentativas por código: por e-mail somando os códigos, **5 pedidos por hora e 10 erros por dia, este por e-mail e IP** (ajuste da revisão, 05/12: o teto só por e-mail deixava um terceiro travar o aluno por 24 h; o freio contra força bruta segue sendo 5 erros por código e 5 pedidos por hora; quem já está logado usa um balde próprio, `sessao`); passado disso, pedido responde `202` uniforme sem enviar (**no pedido de entrada, substituído pela D19 em 05/12: 429**; o pedido de quem já está logado segue 202) e verificação responde `429 LOGIN_LIMITADO`/`401` uniforme. Hashes comparados em tempo constante (`MessageDigest.isEqual`). Nunca logar e-mail nem código. | Gustavo, 04/12 |
| D15 | **Aluno sem senha (`senha_hash` nulo)** | "Trocar senha" na Conta não exige a senha atual quando não há senha: oferece **"Criar senha"** confirmando por código (e-mail). Todo uso de `senha_hash` revisado: login, MFA, troca de senha, convite, anonimização e exclusão. | Gustavo, 04/12 |
| D16 | **Alunos já cadastrados sem acesso** | **Não** ganham `Usuario` em lote (nenhuma migration de dados). O acesso automático vale só ao **criar, editar ou aprovar** (D4). | Gustavo, 04/12 |
| D17 | **Fotos pela anamnese pública** | Mesmo limite de tamanho e tipo do upload logado, máximo de fotos por anamnese e limite por IP. | Gustavo, 04/12 |
| D19 | **Pedido de código avisa na hora (05/12; substitui o "sempre 202" da D3, da D14 e dos contratos abaixo)** | Experiência primeiro, mantendo o Turnstile e os limites contra varredura. `POST /auth/otp/solicitar`: `202 {"aceito":true}` só com o código enviado; `404 OTP_EMAIL_SEM_ACESSO` ("Não encontramos acesso liberado para este e-mail. Confira com seu treinador o e-mail cadastrado.") igual para e-mail inexistente, aluno inativo, acesso desativado, anonimizado e conta da equipe, sem gastar a cota por hora do e-mail e sem e-mail em log ou mensagem; a pausa por ATRASO mantém o usuário ativo e recebe o código; `429 LOGIN_LIMITADO` + `Retry-After` na cota de 5 pedidos por hora do e-mail com conta, no teto de erros do dia do par e-mail e IP e no teto novo de **20 respostas sem acesso por IP em 24 h** (`treinos.limites.otp-sem-acesso-ip-dia`; conferido antes da busca: passado dele todo pedido do IP é 429, inclusive de aluno com acesso); `503 CODIGO_INDISPONIVEL` sem e-mail de verdade. Ordem: Turnstile, limite por IP, e-mail de verdade, erros do dia, teto sem acesso, busca, cota por hora. Fecha a P6 (diferença de tempo), que perdeu o sentido. Testes: `OtpDoAlunoIntegrationTest`, `VerificacaoHumanaIntegrationTest`, `CadastroSemEmailDeVerdadeIntegrationTest`. | Gustavo, 05/12 |
| D18 | **Aprovar com `PAGO_AGORA`** | Cria cobrança paga: exige `FINANCEIRO_ALTERAR`, auditoria completa e teste de integração com o valor em centavos (`long`/`BigDecimal`, nunca ponto flutuante). | Gustavo, 04/12 |

---

## Esquema de Banco (`V139__onboarding_otp_e_anamnese_por_link.sql`)

1. **`plano_comercial`**:
   - `ADD COLUMN mostrar_na_inscricao boolean NOT NULL DEFAULT true;`
2. **`questionario`**:
   - `ADD COLUMN perguntar_plano boolean NOT NULL DEFAULT true;`
3. **`usuario` (suporte a aluno passwordless por OTP)**:
   - `ALTER TABLE usuario ALTER COLUMN senha_hash DROP NOT NULL;`
   - `ALTER TABLE usuario ADD CONSTRAINT ck_usuario_treinador_com_senha CHECK (papel <> 'TREINADOR' OR senha_hash IS NOT NULL) NOT VALID;`
   - `ALTER TABLE usuario VALIDATE CONSTRAINT ck_usuario_treinador_com_senha;`
4. **`codigo_login_email` (tabela global, sem `consultoria_id`, como `cadastro_pendente` da V120)**:
   - `id uuid PRIMARY KEY`, `usuario_id uuid NOT NULL REFERENCES usuario(id) ON DELETE CASCADE`, `codigo_hash character(64) NOT NULL`, `tentativas smallint NOT NULL DEFAULT 0`, `expira_em timestamptz NOT NULL`, `criado_em timestamptz NOT NULL DEFAULT now()`;
   - `CREATE UNIQUE INDEX ux_codigo_login_email_usuario ON codigo_login_email (usuario_id);` (um código ativo por usuário: pedir outro substitui o anterior e zera `tentativas`).
5. **`anamnese` (link público de uso único)**:
   - `ADD COLUMN codigo_publico_hash character(64);`
   - `CREATE UNIQUE INDEX ux_anamnese_codigo_publico_hash ON anamnese (codigo_publico_hash) WHERE codigo_publico_hash IS NOT NULL;`
   - `ALTER TABLE anamnese ADD CONSTRAINT ck_anamnese_codigo_so_pendente CHECK (codigo_publico_hash IS NULL OR situacao = 'PENDENTE') NOT VALID;`
   - `ALTER TABLE anamnese VALIDATE CONSTRAINT ck_anamnese_codigo_so_pendente;`

---

## Contratos Principais (API ↔ App)

### Frente 1 — Planos e Inscrição Pública
- `PlanoComercialRequest` / `PlanoComercialResponse`: ganha `mostrarNaInscricao: Boolean` (`null` no PUT mantém o gravado; `POST` padrão `true`).
- `ConfiguracaoRequest` / `ConfiguracaoResponse` / `LinkDeInscricaoResponse`: ganha `perguntarPlano: Boolean` (`null` no PUT mantém).
- `CampoDaInscricao`: ganha `INSTAGRAM` (escondível por link).
- `InscricaoPublica` (`GET /publico/inscricoes/{codigo}`): ganha `perguntarPlano: boolean`; quando `false`, `planos` sai `[]` e `POST` ignora/recusa `planoComercialId`. `PlanosDaInscricao.ativos` e `exigirAtivo` filtram `p.isMostrarNaInscricao() && !p.isArquivado()`.

### Frente 2 — Login OTP do Aluno e Acesso Automático
- `POST /auth/otp/solicitar {email, turnstileToken?}` → Turnstile + `LimiteTentativas` (IP + e-mail) → sempre `202 {"aceito": true}` (**substituído pela D19, 05/12**). Se existir `Usuario` ativo com `papel = ALUNO` (e aluno ativo, não anonimizado, acesso não `MANUAL`) e e-mail real habilitado (`EnviadorDeEmail`), gera código numérico de 6 dígitos (`SecureRandom`, `000000`–`999999`), grava SHA-256 com `expira_em = now() + 10 min` em `codigo_login_email` e dispara e-mail pós-commit (usando `RemetenteDaConsultoria` da consultoria do aluno!). Nunca loga e-mail nem código.
- `POST /auth/otp/verificar {email, codigo}` → `LimiteLogin` (IP + conta) → confere usuário ativo `ALUNO` + hash + `expira_em` + `tentativas < 5` (falha incrementa `tentativas` em transação própria; na 5ª apaga a linha; erro uniforme `401 CREDENCIAIS_INVALIDAS` "Código inválido ou expirado."). Sucesso consome a linha, chama `AuthService.sessaoNova` e emite cookie/refresh + `LoginResponse` igual ao `/auth/login`, auditando `LOGIN_SUCESSO`.
- `GET /publico/configuracao`: ganha `otpEmailDisponivel: boolean` (para `/aluno/entrar` saber se o envio de e-mail está ativo; se desligado em ambiente dev local sem e-mail, cai automaticamente para o formulário de senha/convite).
- `AlunoService`: criar/editar aluno ativo com `email` válido sem `usuario_id` tenta provisionar `Usuario` passwordless (`senha_hash = null`) automaticamente quando o e-mail está livre; `AlunoDetalhe` expõe `temSenhaDefinida: boolean` (para o `CartaoAcesso` diferenciar conta só OTP vs conta com senha).
- `POST /aluno/conta/excluir/codigo` (`hasRole('ALUNO')`) e `POST /aluno/conta/excluir {senha?, codigoOtp?, confirmacao}`.

### Frente 3 — Aprovar em 1 Passo + Anamnese por Link
- `POST /inscricoes/{id}/aprovar` (`INSCRICAO_ALTERAR` + `ALUNO_ALTERAR`; opcionais conforme flags: `FINANCEIRO_ALTERAR`, `ALUNO_CONVITE`, `ANAMNESE_LER`+`ANAMNESE_ALTERAR`+`ALUNO_SENSIVEL_LER`):
  - Corpo: `{versao, email?, modoFinanceiro: 'PAGO_AGORA' | 'COBRAR_DEPOIS' | 'CORTESIA', planoComercialId?, valorCentavos?, anamneseQuestionarioId?}`.
  - Transação única: trava consultoria e inscrição → copia `whatsapp` para telefone do aluno, `instagram`, `sexo`, `objetivo` → cria `Aluno` + libera `Usuario` OTP (se tiver `email` livre) → marca inscrição `ACEITA` (e `CONFIRMADO_MANUAL` se `PAGO_AGORA`, ou `aceitaSemCobranca` se `CORTESIA`) → se `planoComercialId` informado com `PAGO_AGORA` ou `COBRAR_DEPOIS`, cria `ContratacaoAluno` (`primeiroPeriodoPago = (modo == PAGO_AGORA)`) → se `anamneseQuestionarioId` informado, atribui anamnese **já gerando o link público** (`anamneseLink`).
  - Resposta `AprovacaoResponse` (`no-store`): `{inscricaoId, alunoId, whatsapp, emailDeAcesso, acessoLiberado, emailEmUso, contratacaoId, anamneseId, anamneseLink, conviteContingencia}`.
- Anamnese (Equipe):
  - `POST /alunos/{id}/anamneses` passa a devolver `AnamneseAtribuidaResponse` (ou `AnamneseResumo` com `linkPublico` recém-gerado na resposta de criação, `no-store`).
  - `POST /anamneses/{id}/link` (`ANAMNESE_ALTERAR` + `ALUNO_SENSIVEL_LER`, `no-store`): gera/renova `codigo_publico_hash` de uma anamnese `PENDENTE` e devolve `{link}`.
- Anamnese Pública (`CONTROLLERS_PUBLICOS` — `AnamnesePublicaController`):
  - `POST /publico/anamneses/consultar {codigo}` → `{consultoria, primeiroNome, anamneseId, questionarioVersaoId, modelo, fotosHabilitadas}` (`no-store`).
  - `POST /publico/anamneses/imagens/{imagemId}` `{codigo}` (ou cabeçalho `X-Anamnese-Codigo` em `GET /publico/anamneses/imagens/{imagemId}`) → bytes da imagem de referência se citada na versão (`no-store`).
  - `POST /publico/anamneses/fotos` (multipart `arquivo` + `codigo`) e `DELETE /publico/anamneses/fotos/{fotoId}` (`X-Anamnese-Codigo`) → upload/remoção de foto pendente daquela anamnese.
  - `POST /publico/anamneses/enviar {codigo, questionarioVersaoId, respostas}` → grava respostas, roda `PerfilDaAnamnese`, muda para `ENVIADA` e zera `codigo_publico_hash = null` (`204`).

### Frente 4 — Editor e Modelos de Questionários
- `CriarQuestionarioRequest`: ganha `modeloFabrica?: 'PADRAO' | 'ANAMNESE_COMPLETA' | 'ANAMNESE_ESSENCIAL' | 'INSCRICAO_CAPTACAO' | 'INSCRICAO_FICHA_RAPIDA'`.
- Fábricas no backend (`ModelosDeQuestionarioFabrica`):
  - `ANAMNESE_COMPLETA`: 5 seções prontas (Dados e Rotina com destinos `DATA_NASCIMENTO`, `SEXO`, `PESO`, `OBJETIVO`; Histórico de Treino; Saúde e Lesões com perguntas condicionais; Hábitos Alimentares; Fotos iniciais Frente/Lado/Costas).
  - `ANAMNESE_ESSENCIAL`: 2 seções enxutas (~10 perguntas essenciais + destinos básicos).
  - `INSCRICAO_CAPTACAO` e `INSCRICAO_FICHA_RAPIDA`.
- App (`EditorQuestionario` + `SecoesDoQuestionario` + `ListaDeQuestionarios`):
  - Escolha dos modelos prontos em `FormularioNovo` nas 3 abas (`Atualização`, `Anamnese`, `Inscrição`);
  - Bloco unificado "Configuração da página e do link" dentro do `EditorQuestionario` de qualquer questionário `INSCRICAO` (lendo `/questionarios/{id}/link`), refletindo `camposOcultos`, `perguntarPlano` e `mostrarPrecoDosPlanos` na Prévia ao vivo;
  - Faixa de botões rápidos no fim de cada seção (`+ Texto`, `+ Escolha única`, `+ Múltipla`, `+ Sim/Não`, `+ Fotos`, `Mais tipos…`);
  - Botão `"Publicar"` salva rascunho pendente automaticamente antes de publicar, sem exigir clique prévio em `"Salvar rascunho"` e sem modal extra quando não há avisos.

---

## Ondas e Donos de Arquivo (1 arquivo de escrita = 1 dono por onda)

- **Onda 1 — Fundação de Banco e API (paralela por domínio, `V139` com dono único E1):**
  - **E1 (`executor` — Migration `V139` + Auth OTP + Acesso Automático + Exclusão de Conta):**
    - `api/src/main/resources/db/migration/V139__onboarding_otp_e_anamnese_por_link.sql`
    - `api/src/main/java/br/com/treinos/api/auth/**` (`CodigoLoginEmailRepositorio`, `OtpAlunoService`, `AuthController`, `AuthService`, `Usuario`, `UsuariosDoApp`, `ConfiguracaoPublicaController`, `LimiteTentativas`)
    - `api/src/main/java/br/com/treinos/api/alunos/**` (`AlunoService`, `AcessoDoAlunoService`, `ConviteService`, `AlunoDtos`)
    - `api/src/main/java/br/com/treinos/api/privacidade/**` (`ExclusaoDeContaService`, `AnonimizacaoRepositorio`, `AnonimizacaoService`)
    - `api/src/test/java/br/com/treinos/api/arquitetura/ArquiteturaTest.java`, `FlywayMigrationIntegrationTest.java`, `PapeisBancoIntegrationTest.java` + testes de integração de OTP e Acesso.
  - **E2 (`executor` — Planos na Inscrição + Aprovação em 1 Passo + WhatsApp no Aceite):** *(inicia escrita em entidades após `V139` pronta ou em arquivos disjuntos)*
    - `api/src/main/java/br/com/treinos/api/pagamentos/PlanoComercial*.java`, `PagamentosDtos.java`
    - `api/src/main/java/br/com/treinos/api/inscricoes/**` (`PlanosDaInscricao`, `CampoDaInscricao`, `ConfiguracaoInscricaoService`, `InscricaoService`, `InscricaoPublicaService`, `InscricaoController`, `InscricaoDtos`)
    - Testes `PlanoNaInscricaoIntegrationTest`, `InscricoesIntegrationTest`, `AprovacaoUnificadaIntegrationTest`.
  - **E3 (`executor` — Anamnese por Link Público + Modelos de Fábrica de Questionários):**
    - `api/src/main/java/br/com/treinos/api/anamneses/**` (`Anamnese`, `AnamneseService`, `AnamneseController`, `AnamneseDtos`, `PerfilDaAnamnese`, novos `AnamnesePublicaBusca`, `AnamnesePublicaService`, `AnamnesePublicaController`)
    - `api/src/main/java/br/com/treinos/api/fotos/FotoAlunoController.java` / rota pública de foto da anamnese
    - `api/src/main/java/br/com/treinos/api/questionarios/**` (`ModelosDeQuestionarioFabrica`, `Questionario`, `QuestionarioService`, `QuestionarioDtos`)
    - Testes `AnamnesePorLinkIntegrationTest`, `AnamnesePerfilIntegrationTest`, `QuestionarioFabricaIntegrationTest`.

- **Onda 2 — Frontend `app/` (em paralelo após contratos de API fechados):**
  - **F1 (`executor-front` — Camada `api/` e `dominio/` compartilhada):**
    - `app/src/api/**`, `app/src/sessao/**`, `app/src/dominio/planosDaInscricao.ts`, `dominio/inscricoes.ts`, `dominio/acessoAoApp.ts`, `dominio/anamnese.ts`, novo `dominio/otpAluno.ts` + testes unitários Jest.
  - **F2 (`executor-front` — Entrada OTP do Aluno + Conta + Cartão Acesso na Ficha):**
    - `app/src/ui/EntradaDoPublico.tsx`, `app/src/app/(entrada)/aluno/entrar.tsx`, `app/src/aluno/CartaoExcluirConta.tsx`, `app/src/treinador/CartaoAcesso.tsx` + Jest/E2E (`login-otp-aluno.spec.ts`, `acesso-aluno.spec.ts`).
  - **F3 (`executor-front` — Página Pública de Inscrição + Planos no Financeiro + Aprovação em 1 Passo em Interessados):**
    - `app/src/app/inscricao/[codigo].tsx`, `app/src/publico/inscricao/EscolhaDoPlano.tsx`, `app/src/treinador/interessados/**` (`CartaoLinkInscricao.tsx`, `FolhaDaInscricao.tsx`, `QuadroKanban.tsx`), `app/src/treinador/financeiro/**` (formulário de Plano Comercial com `mostrarNaInscricao`) + Jest/E2E (`inscricao*.spec.ts`, `interessados*.spec.ts`).
  - **F4 (`executor-front` — Página Pública da Anamnese `/anamnese` + `CartaoAnamnese` com Copiar Link/WhatsApp):**
    - Nova rota `app/src/app/anamnese.tsx` e `app/src/publico/anamnese/**`, `app/src/treinador/anamnese/CartaoAnamnese.tsx` + Jest/E2E (`anamnese-link-publico.spec.ts`).
  - **F5 (`executor-front` — Editor Rápido de Questionários + Modelos Prontos + Inscrição Unificada):**
    - `app/src/treinador/questionarios/**` (`ListaDeQuestionarios.tsx`, `EditorQuestionario.tsx`, `SecoesDoQuestionario.tsx`, `CamposFixosDaInscricao.tsx`, `PreviaDoQuestionario.tsx`) + Jest/E2E (`questionarios-editor.spec.ts`).

- **Onda 3 — Revisão, Documentação e Baterias Finais (sessão principal + `revisor`):**
  - Revisão `revisor` (isolamento multi-tenant em `AnamnesePublicaBusca` e `CodigoLoginEmailRepositorio`, zero vazamento LGPD no `consultar` da anamnese, rate limits, limpeza de fragmento `#codigo=`, anonimização e exclusão de conta sem senha);
  - Atualizar `AGENTS.md`, `app/src/ajuda/conteudo.ts` e regenerar guias PDF (`node scripts/guias/gerar.mjs`);
  - Rodar sequencialmente: `mvn verify` em `api/`, `npm run typecheck`, `npm run lint`, `npm test` em `app/`, e specs E2E impactadas (ou suíte completa por mudança de contrato/login).

---

## Contratos fechados na execução (04/12, vencem os trechos acima onde divergirem)

Estado real do `origin/main` (7fe15d74): última migration V137 → **V139** (renumerada em 05/12, depois que a `main` ganhou a V138 da lista de espera; já escrita, com `codigo_login_email.finalidade` `LOGIN|EXCLUIR_CONTA|CRIAR_SENHA`, único por `(usuario_id, finalidade)`). Não existe `CartaoExcluirConta`: a exclusão está em `app/src/aluno/conta/LinhaExcluirConta.tsx` + `app/src/app/excluir-conta.tsx` + `SessaoProvider.excluirConta`; "Trocar senha" é `app/src/aluno/conta/FolhaTrocarSenha.tsx`. `ModelosDeQuestionarioFabrica` não existe (a fábrica de ATUALIZACAO é a tabela `atualizacao_modelo`).

**Dono de cada arquivo (API):** E1 = `auth/**` (inclui `LimiteTentativas`), `alunos/**`, `privacidade/**`, `application*.yml`; E2 = `pagamentos/PlanoComercial*`, `PagamentosDtos`, `inscricoes/**`; E3 = `anamneses/**`, `fotos/**`, `questionarios/**`. `ArquiteturaTest`, `ApiDeTeste` e as contagens de migration são da sessão principal (já editados). Ninguém roda Maven na Onda API (compilação e testes pela sessão principal depois).

**OTP (E1):**
- `POST /auth/otp/verificar` registra no `LimiteLogin` com a conta `otp:<e-mail>` (a chave do `/auth/login` é o e-mail puro: erros de código com o e-mail de um treinador não travam o login com senha dele; `LimiteLogin` 1.10.0 tira SHA-256 de `conta` + e-mail em minúsculas).
- `POST /auth/otp/solicitar {email, turnstileToken?}` → ~~sempre `202 {"aceito":true}`~~ (Turnstile via `VerificacaoHumana`; `LimiteTentativas` por IP; por e-mail: 5 pedidos/h e 10 erros/dia somando as finalidades, D14; ~~estourou → 202 sem enviar~~). **Substituído pela D19 (05/12): 202 só com envio, 404 `OTP_EMAIL_SEM_ACESSO`, 429 `LOGIN_LIMITADO` + `Retry-After`, 503 `CODIGO_INDISPONIVEL`.**
- `POST /auth/otp/verificar {email, codigo}` → `LoginResponse` igual ao `/auth/login` (cookie/refresh como o login via `SessaoHttp`); erro uniforme `401 CREDENCIAIS_INVALIDAS` "Código inválido ou expirado."; limite por IP+conta do módulo (`LimiteLogin`) → 429 `LOGIN_LIMITADO`.
- Só `Usuario` `ALUNO` ativo, aluno ativo, não anonimizado e acesso não desativado; e-mail de verdade ligado (`EnviadorDeEmail`, `RemetenteDaConsultoria`, pós-commit). Código `SecureRandom` 6 dígitos, SHA-256 (`OpaqueTokenGenerator.hash`), comparação `MessageDigest.isEqual`, 10 min, uso único, 5 tentativas (na 5ª apaga). Nunca logar e-mail nem código.
- `GET /publico/configuracao` ganha `otpEmailDisponivel: boolean` (= e-mail de verdade ligado).
- `POST /eu/senha/codigo` (ALUNO sem senha) → `202 {"aceito":true}` envia código `CRIAR_SENHA`; `POST /eu/senha/criar {codigo, senhaNova}` (`RegrasSenha`) → `LoginResponse` com sessão nova (derruba as outras); com senha já definida → `409 SENHA_JA_DEFINIDA`. `PUT /eu/senha` de quem não tem senha → `409 SEM_SENHA_DEFINIDA` (mensagem manda criar senha). `GET /eu` ganha `temSenha: boolean`; `AlunoDetalhe` ganha `temSenhaDefinida: boolean`.
- Exclusão (D6): `POST /aluno/conta/excluir/codigo` (ALUNO, finalidade `EXCLUIR_CONTA`, `LimiteLogin`, 202); `POST /aluno/conta/excluir {senha?, codigoOtp?, confirmacao}`: com senha definida aceita `senha` OU `codigoOtp`; sem senha exige `codigoOtp`.
- `Usuario`: `senhaHash` anulável só para ALUNO (fábrica `Usuario.alunoSemSenha(...)`); `UsuariosDoApp.buscarPorLogin` não devolve conta sem senha; revisar todo uso de `senhaHash` (login, MFA, troca, convite `ConviteService.aceitar` define a 1ª senha, `AcessoDoAlunoService.definir` com conta sem senha, anonimização, redefinição). `LimiteTentativas` ganha `anamnesePublicaConsulta(ip)`, `anamnesePublicaEnvio(ip)`, `anamnesePublicaFoto(ip)` (mesmo padrão e tipo de retorno de `inscricao(ip)`; propriedades `treinos.limites.*`).
- `AlunoService.criar` e `alterar` (aluno sem acesso, ativo, `email` válido, e-mail livre): criam e vinculam `Usuario` ativo sem senha na mesma transação, levando `telefone_sem_acesso`; e-mail em uso → salva sem acesso (não perde a ficha) e a resposta/ficha deixa isso visível por `emailDeAcesso == null`. Importação por planilha: mesmo provisionamento. Não há provisionamento em lote de quem já existe (D16).

**Inscrição (E2):** `PlanoComercialRequest/Response.mostrarNaInscricao` (`null` no PUT mantém; POST padrão `true`); `ConfiguracaoRequest/Response`, `LinkDeInscricaoResponse` e `InscricaoPublica` ganham `perguntarPlano` (`null` mantém; `false` → `planos=[]` e `planoComercialId` público recusado/ignorado); `CampoDaInscricao.INSTAGRAM`; `PlanosDaInscricao` filtra `mostrarNaInscricao && !arquivado`; ficha rápida nasce com `EMAIL` visível e obrigatório (D2); `aceitar` passa `whatsapp` como telefone (D7a).
- `POST /inscricoes/{id}/aprovar` (`INSCRICAO_ALTERAR` + `ALUNO_ALTERAR`; `PAGO_AGORA` exige `FINANCEIRO_ALTERAR`; anamnese exige `ANAMNESE_ALTERAR` + `ALUNO_SENSIVEL_LER`): corpo `{versao, email?, modoFinanceiro: PAGO_AGORA|COBRAR_DEPOIS|CORTESIA, planoComercialId?, motivoValor?, valorCentavos?, anamneseQuestionarioId?}` (valor customizado segue a regra existente de contratar: exige `motivoValor`; sem valor vale o do plano); resposta `AprovacaoResponse {inscricaoId, alunoId, whatsapp, emailDeAcesso, acessoLiberado, emailEmUso, contratacaoId, anamneseId, anamneseLink, conviteContingencia}` (`no-store`; `conviteContingencia` = true quando o acesso não foi liberado). `acessoLiberado = AlunoDetalhe.emailDeAcesso() != null` após `AlunoService.criar`; `emailEmUso = email informado && !acessoLiberado`. Uma transação; auditoria `INSCRICAO_APROVADA` (resumo fixo) + as do contrato/cobrança paga; D18: teste com valor em centavos.
- Chama `AnamneseService.atribuirComLink(UUID alunoId, UUID questionarioId, UUID usuarioId)` (E3) → `AnamneseAtribuida(AnamneseDetalhe anamnese, String link)` (record em `AnamneseDtos`).

**Anamnese (E3):** `anamnese.codigo_publico_hash` (V139); `POST /alunos/{id}/anamneses` passa a responder `AnamneseAtribuidaResponse {anamnese: AnamneseDetalhe, link}` (`no-store`); `POST /anamneses/{id}/link` (`ANAMNESE_ALTERAR` + `ALUNO_SENSIVEL_LER`) → `{link}`; link = `APP_URL + "/anamnese#codigo=" + código` (código nunca em log, caminho, query ou auditoria; renovar invalida o anterior); hash zerado ao enviar (logado ou público), dispensar e anonimizar. Públicas em `AnamnesePublicaController` (`/publico/anamneses/...`, `permitAll`, código no corpo ou no cabeçalho `X-Anamnese-Codigo`, `AnamnesePublicaBusca` SQL nativo mínimo filtrando `situacao='PENDENTE'`): `consultar`, `imagens/{id}` (POST `{codigo}`), `fotos` (multipart `arquivo` + `codigo`; JPEG sem metadados, 1 MB, máx. 12 fotos por anamnese pública, limite por IP D17), `DELETE fotos/{fotoId}` (`X-Anamnese-Codigo`), `enviar` (204). O `consultar` devolve **só** `{consultoria: MarcaPublica, primeiroNome, anamneseId, questionarioVersaoId, modelo, fotosHabilitadas}` — `modelo` no mesmo formato que `GET /aluno/anamnese` entrega as perguntas, **sem respostas e sem dado do cadastro**. `PerfilDaAnamnese`: destino `TELEFONE` sem acesso grava em `aluno.telefone_sem_acesso` quando vazio (D10). `POST /questionarios` aceita `modeloFabrica` (`PADRAO|ANAMNESE_COMPLETA|ANAMNESE_ESSENCIAL|INSCRICAO_CAPTACAO|INSCRICAO_FICHA_RAPIDA`) criando o rascunho já preenchido (classe nova `ModelosDeQuestionarioFabrica`); `origem=FABRICA` deixa de ser 400 para ANAMNESE e INSCRICAO.

**Auditoria: 66 → 69 ações (grupo Alunos do app, espelho em `acoesAuditoria.ts`, `categoriasDeAuditoria.ts` e `categoriasDeAuditoria.test.ts`).** Todas com resumo fixo, sem e-mail, código, nome nem valor:

| Ação | Onde é registrada | Permissão exigida | No plano |
| --- | --- | --- | --- |
| `ALUNO_ACESSO_LIBERADO` | `AcessoAutomaticoDoAluno` (criar, editar ou aprovar com e-mail; D4, D5, D16) | `ALUNO_CONVITE` checada dentro (`AcessoAtual.pode`): sem ela o aluno nasce sem acesso, como antes | D4, D5, D16 (acréscimo da revisão independente, P1) |
| `ANAMNESE_LINK_GERADO` | `AnamneseService.gerarLink` (`@Auditar`; `POST /anamneses/{id}/link` e na atribuição com link) | `ANAMNESE_ALTERAR` + `ANAMNESE_LER` + `ALUNO_SENSIVEL_LER` | D8, D9 (E3) |
| `INSCRICAO_APROVADA` | `AprovacaoDaInscricao` (`POST /inscricoes/{id}/aprovar`) | `INSCRICAO_ALTERAR` + `ALUNO_ALTERAR` (+ `FINANCEIRO_ALTERAR` no pagamento confirmado, D18) | D7, D18 (E2) |

---

## Passos
Evidência de 05/12/2026 (branch `feat/onboarding-otp-anamnese`; commits: `dc7e7b0f` API, `1f7f43f3` app, `ec055dac` docs, `483820f9` merge da `main` com a V139, `182f1840` ajustes pós-merge, `d5f2f247` segundo merge da `main`). Sem merge, deploy, OTA nem APK: segue com a sessão Handoff.
**PR [#154](https://github.com/GustavoToebe/consultoria-app/pull/154), CI verde** (run [47488192814](https://github.com/GustavoToebe/consultoria-app/actions/runs/47488192814): `escopo`, `testar-api` e `testar-app` passaram; `imagem-*` e `publicar` não rodam em PR).
- [x] 1. Migration `V139` (era V138; a lista de espera tomou a V138 na `main`) + API Frente 2 (OTP do aluno, acesso automático por e-mail, exclusão de conta com OTP, `ArquiteturaTest` e contagens de migration, total 132) — commits `dc7e7b0f` e `483820f9`; `mvn clean verify` 4.429 testes, 0 falhas, 4 pulados, JaCoCo 92,7% das linhas
- [x] 2. API Frente 1 e Frente 3a (`mostrarNaInscricao`, `perguntarPlano` e `INSTAGRAM` no link, WhatsApp copiado no aceite, rota `aprovar`) — commit `dc7e7b0f`; `PlanoNaInscricaoIntegrationTest`, `AprovacaoUnificadaIntegrationTest` (valores em centavos, D18)
- [x] 3. API Frente 3b e Frente 4 (`codigo_publico_hash` e rotas públicas da anamnese, fotos, LGPD, destino `TELEFONE` sem acesso, modelos de fábrica) — commit `dc7e7b0f`; `AnamnesePorLinkIntegrationTest`
- [x] 4. App Frente 2 (`/aluno/entrar` com OTP, fallback de senha, criar senha e excluir conta por código, `CartaoAcesso` com WhatsApp e contingência) — commit `1f7f43f3` e `182f1840`; e2e `login-otp-aluno`, `conta-do-aluno`, `acesso-aluno`
- [x] 5. App Frente 1 e Frente 3a (planos públicos/ocultos, "Outro" opcional, folha "Aprovar aluno") — commit `1f7f43f3`; e2e `aprovar-aluno`, `interessados-*`
- [x] 6. App Frente 3b e Frente 4 (página pública `/anamnese#codigo=`, "Copiar link"/WhatsApp, modelos prontos, configuração unificada da Inscrição) — commit `1f7f43f3`; e2e `anamnese-link-publico`, `questionarios-editor`
- [x] 7. Revisão independente (achados P1 a P7 tratados; P3 e P6 viraram pendência), `AGENTS.md`, Ajuda e guias em PDF regenerados, baterias: `mvn clean verify` ✅ (acima), `typecheck` ✅, `lint` 0 erros (10 avisos antigos), `jest` 708 suítes e 17.597 testes ✅, e2e (ver "Resultado do e2e" abaixo) — commits `1f7f43f3`, `182f1840`, `d5f2f247`

### Resultado do e2e (Playwright, `CI=1`, porta própria)
- Rodada completa antes dos merges (`1f7f43f3`): 4.922 passaram, 1.114 puladas, 28 falharam. 12 eram specs desatualizadas pelo contrato novo (corrigidas e verdes); 3 intermitentes (`aluno-layout-inicio:201`, `filtros-nas-listas:92`, `folha-da-pasta:191`) passaram isoladas; 4 são a pendência antiga `tela-larga.spec.ts:663` (dieta, já nas Pendências soltas); 2 eram `carga-como-dica.spec.ts:81`.
- `carga-como-dica`: a primeira explicação (data fixa de 19/10) estava errada, o relógio do spec já era fixo. A causa real é o formato novo do "Por dia" do aluno, que veio da frente aluno-limpeza na `main` ("WS 1 × 8 · 60 kg"). Spec ajustado; passa em 390 e 1280.
- `PagamentosIntegrationTest.retomarComAAbertaNaoGeraCobrancaNoMesmoPeriodoDaAberta` falhou no `mvn verify` por bug do próprio teste, que não é desta frente: com o início no dia 31 (hoje, 05/12, o início cai em 31/10) ele comparava com `aberta + 1 mês` (30/12), mas a regra prende ao último dia a partir da âncora (31/12). Corrigido para `inicio + 2 meses`.
- Depois dos merges: 197 testes das specs desta frente e das vizinhas de entrada e interessados passaram.
- **Rodada completa na árvore final (`d5f2f247` + docs): 4.964 passaram, 1.114 puladas, 5 falharam.** 4 são o `tela-larga.spec.ts:663` antigo (dieta 1920, 2560 e 3440 px). 1 é `editor-mobilidade.spec.ts:814` (prévia "Como o aluno vê" do modelo de mobilidade, 1920 px): falha também isolada, com `strict mode violation` (o texto das orientações aparece 3 vezes); esta frente não toca em mobilidade nem na prévia, e não foi conferida na `main` (fica em Pendências soltas).

### Capturas (fora do repositório)
`C:/Users/gusta/Documents/capturas-onboarding-otp-05-12/` (`claro/` e `escuro/`, 390 e 1280): login por código, Aprovar aluno, página pública `/anamnese`, ficha com link, editor de questionário.

---

## Fora do escopo
- Login social (Google / Apple) e Passkeys WebAuthn/nativas: o OTP de 6 dígitos por e-mail resolve a entrada sem senha em web, Android e iOS sem depender de SDKs externos.
- OTP para membros da Equipe (`TREINADOR`): equipe permanece com senha + MFA conforme decidido pelo Gustavo (D3).
- Cobrança/checkout público antes de existir aluno (`cobranca_aluno.aluno_id` continua `NOT NULL`; a cobrança nasce junto da aprovação em 1 passo).

## O que ficou para trás
Espelhado em "Pendências soltas" do `docs/planos/README.md`:
- ~~Importação por planilha não provisiona o acesso por e-mail (P3; D16 manda só criar, editar ou aprovar).~~ Fechada em 07/12 (seção "Ajuste de 07/12: importação libera o acesso (P3)" abaixo).
- ~~Pedido de código por e-mail responde um pouco mais devagar quando o e-mail existe (P6, diferença de tempo mensurável).~~ Fechada pela D19 (05/12): o pedido passou a dizer se o e-mail tem acesso.
- Teste de integração do Financeiro desligado (503) na aprovação; ficha rápida detectada por `plano_comercial`; fotos de link de anamnese nunca enviado ficam sem limpeza; `AlunoService.semAcesso()` sem uso (código morto).
- Envio real do código por e-mail (Resend) não verificado: só com o provedor de teste.
- Polimento de tela F2/F3 em aberto.
- Merge, deploy, OTA e APK: sessão Handoff, com o ok do Gustavo.

## Ajuste de 05/12: avisar na hora (D19)
Branch `entrada-e-acesso-ajustes` (worktree `consultoria-app-entrada-acesso`, base `origin/main` 106d3354), sem commit nem push.
- [x] API: `OtpAlunoService.solicitarEntrada`, `OtpEmailSemAcessoException`, `LimiteTentativas` (`otpPedidoDeEntrada`, `otpSemAcessoBloqueado`, `otpSemAcesso`, `otpErrosDoDiaNoPedido`), `application.yml` e `application-test.yml`; testes nas três classes da D19.
- [ ] App: ler `codigo`/`mensagem` do 404, 429 (com `Retry-After`) e 503 na entrada do aluno (outra unidade; `app/src/api/tipos.ts` e `e2e/otp-falso.ts` ainda dizem "sempre 202").
- [ ] `mvn verify` completo, revisão e commit pela sessão principal.

## Pendências da revisão independente de 05/12 (D19; origem: revisor, próximo responsável: Gustavo)
- IPv6: o teto `otp-sem-acesso-ip` (e o `otp-ip`) usa o endereço inteiro; quem tem um bloco /64 troca de endereço à vontade. Usar o prefixo /64 na chave.
- Cloudflare: a regra de borda de 20 POST em 10 s por IP cobre login, esqueci-senha, redefinir-senha e cadastro, mas não `/api/auth/otp/solicitar` nem `/verificar`. Incluir (conferir antes a regra viva).
- CGNAT: 20 e-mails errados no mesmo IP público travam o pedido de código de todos daquele IP por até 24 h (a janela está fixa no código; só o teto é configurável). O aluno sem senha não tem saída pela senha. Decidir janela e teto.
- Cota de e-mail alheio: a cota de 5 pedidos por hora é por e-mail (balde compartilhado com "criar senha" e "excluir conta"); de qualquer IP dá para esgotá-la, e 5 por hora num só e-mail somam 120 por dia contra os 100 do plano grátis do Resend. Teto diário total de envios de OTP, no molde do `cadastroDoDiaCabe`.
- Testes a acrescentar: anonimizado no caso do 404; 202 não conta no teto; `LogsSemDadosDoClienteIntegrationTest` para `/auth/otp/solicitar`; `ipUnico()` no lugar dos IPs fixos de `VerificacaoHumanaIntegrationTest`.
- Corrigida na própria D19: a corrida do teto (conferência só lê; agora a contagem atômica de `otpSemAcesso` também responde 429 ao passar do teto).

## Ajuste de 07/12: importação libera o acesso (P3)
Branch `fix/importacao-provisiona-acesso` (worktree `importacao-acesso`, base `origin/main` 97c49850), sem commit nem push.
- [x] API: a importação de uma aba (`GravadorDaImportacao`, destino `alunos`) chama `AcessoAutomaticoDoAluno.liberarPeloEmail` para cada aluno **novo**, depois do flush das linhas, da situação e da conferência do limite, na mesma transação da confirmação: mesmas regras do `POST /alunos` (ativo, e-mail válido e livre, quem importa com `ALUNO_CONVITE`; telefone vai ao usuário; `ALUNO_ACESSO_LIBERADO` por aluno, resumo fixo). Nenhum e-mail sai na importação. Quem já existia não ganha conta (D16).
- [x] E-mail de outra conta: a linha é gravada (conta em `novos`, não em `comErro`) e vem em `avisos` (`{linha, campo: "email", motivo}`, texto fixo `GravadorDaImportacao.EMAIL_DE_OUTRA_CONTA`, movido para `AcessoAutomaticoDoAluno` em 07/12, sem o e-mail) no `Detalhe` da confirmação. O histórico não guarda os avisos (`GET /importacoes/{id}` devolve `avisos: []`; guardar pediria coluna nova, V142, não feita). A prévia não antecipa o aviso.
- [x] ~~Fora daqui: a planilha completa (`GravacaoDaPlanilha`) continua criando aluno sem acesso, porque o desfazer dela recusa aluno `COM_ACESSO`.~~ Decidida pelo Gustavo e feita em 07/12 (seção "Ajuste de 07/12: planilha completa libera o acesso" abaixo).
- [x] App: `DetalheDeImportacao.avisos`, cartão "Alunos salvos sem acesso ao app" no resultado (`TelaImportacao`), Ajuda "Importar planilhas › O que dá para trazer"; e2e `importacao.spec.ts` com o aviso.
- [x] Testes: `ImportacaoComAcessoIntegrationTest` (e-mail novo entra com código e a importação não manda e-mail; e-mail em uso com aviso na linha, inclusive de outra consultoria; limite por treinador; membro sem `ALUNO_CONVITE`), visto falhar antes (3 de 4); `ImportacaoIntegrationTest.telefoneDeAlunoSemAcessoFicaNoCadastroEPassaAoUsuarioNoAcesso` reescrito para a regra nova (o caminho da V048 segue com a linha de e-mail em uso).

## Ajuste de 07/12: planilha completa libera o acesso
Decisão do Gustavo (07/12). Branch `fix/planilha-completa-acesso` (worktree `planilha-acesso`, base `fix/importacao-provisiona-acesso` a9246ca5), sem commit nem push.
- [x] API: a confirmação da planilha completa (`GravacaoDaPlanilha`) libera o acesso de cada aluno **novo** pela mesma regra da importação de uma aba e do `POST /alunos` (`AcessoAutomaticoDoAluno.liberarNaImportacao`, que embrulha `liberarPeloEmail`), depois do último flush, na mesma transação, sem mandar e-mail; `ALUNO_ACESSO_LIBERADO` por aluno. Quem já existia não ganha conta (D16). E-mail de outra conta grava o aluno sem acesso e volta em `Confirmacao.avisos` (`{linha, "email", motivo}`, a linha da aba de alunos; texto fixo `AcessoAutomaticoDoAluno.EMAIL_DE_OUTRA_CONTA`, que a importação de uma aba também usa); só na resposta, o histórico não guarda.
- [x] Desfazer (`DesfazerDaPlanilha`): o aluno com a conta que a **própria importação** criou e que **nunca foi usada** sai junto com o `Usuario`, numa transação (trava aluno e usuário, confere de novo, solta a ligação circular aluno ↔ usuário e apaga os dois), sob o `IMPORTACAO_DESFEITA` de sempre. Critério, sem migration (na dúvida, fica `COM_ACESSO`):
  - criada pela importação: `usuario.criado_em = aluno.criado_em` (o `now()` do banco é o mesmo em toda a transação da confirmação; conta liberada depois, pela ficha, convite ou senha provisória, tem outro instante);
  - nunca usada: `ultimo_login_em` nulo (senha, código e convite gravam antes de abrir a sessão; renovar e reabrir exigem sessão anterior), sem senha, `credenciais_versao` 0, ativa, aluno sem acesso desativado e **nenhum código pedido em aberto** em `codigo_login_email` (pediu o código e não usou = tentou: fica). Código vencido ou esgotado já apagado não deixa rastro (esse aluno nunca entrou);
  - o cadastro conta como intocado com `versao` 1 quando há a conta (ligar o usuário regrava o aluno uma vez na confirmação) e 0 sem ela.
  Aluno que já entrou, pediu o código ou teve o acesso liberado depois continua recusado com `COM_ACESSO` na linha; o app passou a dizer "acesso ao app usado ou liberado depois".
- [x] App: `ConfirmacaoDaPlanilha.avisos` e o cartão "Alunos salvos sem acesso ao app" no resultado do assistente; Ajuda "Planilha completa: o que entra e como desfazer" (guias em PDF gerados de novo); e2e `importacao-planilha-completa.spec.ts` com o aviso e o texto novo do `COM_ACESSO`.
- [x] Testes: `PlanilhaCompletaComAcessoIntegrationTest` (libera o acesso sem e-mail, `versao` 1; e-mail em uso vira aviso; desfazer logo depois apaga aluno e usuário; depois do primeiro login recusa aquele aluno com `COM_ACESSO`; código pedido e não usado recusa; conta liberada depois pela ficha recusa; outra consultoria não vê nem apaga), visto falhar antes (5 de 7).
- Lacuna: corrida rara entre o código já usado e a sessão ainda não aberta (o `OtpAlunoService` apaga o código e só depois grava o login): o desfazer nesse instante apagaria a conta e o login falharia; o aluno pediria o código de novo e não acharia a conta.
- Permissão (Gustavo, 07/12: "aceito a sua recomendação"): apagar a conta de acesso é mexer no acesso do aluno, então o desfazer só leva o aluno com conta junto se quem desfaz tem `ALUNO_CONVITE`; sem ela o aluno fica com o motivo `SEM_PERMISSAO` e nada é apagado. Aluno sem conta continua só com `ALUNO_ALTERAR`. Testes: `semAlunoConviteOAlunoComContaFicaESemContaSai` e `comAlunoConviteOMembroApagaAlunoEConta` em `PlanilhaCompletaComAcessoIntegrationTest`.
