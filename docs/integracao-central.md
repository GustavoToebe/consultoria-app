# Integração com a Central

Estado em 13/10/2026. O lado do Saraiva (Treinos) do contrato `central/central-api-back/docs/contrato-integracao-v1.md`
está **implementado e testado**, desligado por padrão. Falta só o lado da Central: cadastrar o produto, trocar as chaves e
apontar a URL (seção 5). Sem `TREINOS_INTEGRACAO_ATIVA=true` nada fala com a Central e a Minha conta continua com os
dados de demonstração.

## 1. O que existe (`api/.../integracao/`)

| Peça | O que faz |
|---|---|
| `HmacAssinatura` | Assinatura HMAC-SHA256 do contrato 2.3 (`MÉTODO\nCAMINHO(+query)\nTIMESTAMP\nNONCE\nSHA256(corpo)`). Testada com os dois vetores da 2.5. Biblioteca própria e pequena: o `servirea-comum` exige token do GitHub Packages no build do Docker. |
| `ChavesDeIntegracao` | Lê as chaves uma vez, na subida; configuração errada derruba a API com mensagem clara. Segredo Base64 de no mínimo 32 bytes, no máximo duas chaves de entrada (troca sem parada). Chave com **três campos** (`id:segredo:PRODUTO`) é recusada: no Saraiva o escopo é da Central. |
| `IntegracaoSecurityConfig` / `IntegracaoFiltro` | Cadeia própria para `/integracao/**`: sem JWT, sem cookie, sem CSRF, sem sessão. Confere chave, janela de ±300 s, formato, corpo (máx. 1 MiB) e assinatura; só então grava o nonce (tabela `integracao_nonce`, única por chave+nonce). Erros: `401` com `CHAVE_DESCONHECIDA`, `TIMESTAMP_FORA_DA_JANELA`, `ASSINATURA_INVALIDA`, `NONCE_INVALIDO`, `NONCE_REPETIDO`; `503 INTEGRACAO_NAO_CONFIGURADA` se desligada. A autoridade `PERM_INTEGRACAO` só existe para quem passou pelo HMAC; nenhum usuário a tem. |
| `IntegracaoController` | `GET /integracao/v1/saude`, `GET /recursos`, `POST /instancias` (provisionamento), `GET /instancias/{tenantId}`, `GET /instancias/{tenantId}/consumo` (seção 5.2 deste documento), `PUT /instancias/{tenantId}/direitos`, `POST /instancias/{tenantId}/convite-administrador` (contrato v1, seção 5.6, obrigatória para todo aplicativo) e `POST /instancias/{tenantId}/suporte` (seção 5.3 deste documento). |
| `ProvisionamentoService` | Provisionamento idempotente (seção 3). |
| `DireitosService` | Webhook e sincronização: só versão **maior** altera o snapshot; reenvio idempotente da mesma versão renova `confirmado_em`; versão inferior é ignorada sem alterar o banco. |
| `SincronizacaoDireitosService` | `GET /integracao/v1/produtos/{produto}/direitos` na subida (em outra thread), a cada 8 h e a cada 30 min enquanto a última rodada falhou. Nunca lança. |
| `CentralClient` / `FonteDaContaCentral` | Chamadas assinadas à Central (timeout de 5 s para conectar e 10 s para responder). Minha conta vem de `.../instancias/{idExterno}/minha-conta`; `idExterno` é o id da consultoria. `404` vira `CONTA_NAO_ENCONTRADA`; rede, 5xx, 401/403 ou corpo ilegível viram `502 CENTRAL_INDISPONIVEL`. `previa` passa a `false` e o aviso "Prévia" some sozinho. "Pagar" (`POST /minha-conta/cobrancas/{id}/pagar`, `CONTA_LER`) pede à Central o link do checkout (contrato 6.4, `POST .../instancias/{idExterno}/cobrancas/{cobrancaId}/link-de-pagamento`, corpo vazio e assinado) e só aceita `https` (sem usuário nem porta) de uma lista fechada de hosts, comparada exatamente: `www.mercadopago.com(.br)` e, desde 28/10/2026, os da InfinitePay `checkout.infinitepay.com.br` e `checkout.infinitepay.io` (os mesmos que a Central aceita, porque o provedor é escolhido lá; `FonteDaContaCentral.HOSTS_DE_CHECKOUT`, teste `FonteDaContaCentralTest`); Central `404` → 404, `409` → `COBRANCA_NAO_ABERTA`, `503` → `PAGAMENTO_INDISPONIVEL`, o resto → `502 CENTRAL_INDISPONIVEL`. Na prévia (fonte local) é sempre `503 PAGAMENTO_INDISPONIVEL`. A baixa é só da Central (conciliação), nunca do retorno do navegador. |
| `AcessoPorDireitos` | Regra de acesso (seção 4) e corte do teste encerrado (seção 4.1). |
| `TesteGratisNoCadastro` / `EntregadorDeTesteGratis` / `AlertaDeOperacao` | Teste grátis do cadastro de treinador: direitos v0 e pedido `TESTE_REGISTRAR` na mesma transação, entrega à Central com repetição e alerta de operação (seção 4.3). Migration `V157__saida_para_a_central.sql` (`central_saida`). |
| Migration `V026__integracao_central.sql` | `integracao_nonce`, `integracao_operacao` e `usuario_convite.criado_por` aceitando nulo (convite emitido pelo sistema). |

`FonteDaContaLocal` só existe com a integração desligada; `SeedContaDemoRunner` não semeia com ela ligada (senão gravaria
dado fictício ao lado do real).

## 2. Variáveis de ambiente

Só em variável de ambiente; segredos nunca no git. Os nomes estão em `.env.example` e em `docker-compose.yml`.

| Variável | Conteúdo |
|---|---|
| `TREINOS_INTEGRACAO_ATIVA` | `true` liga tudo. Ligada, a API **não sobe** com chave ou URL incompleta. |
| `TREINOS_INTEGRACAO_CHAVES_ENTRADA` | `id:segredoBase64[,id:segredoBase64]`: com que a Central assina para o Saraiva. |
| `TREINOS_INTEGRACAO_CHAVE_SAIDA_ID` / `_SEGREDO` | Com que o Saraiva assina para a Central. |
| `TREINOS_INTEGRACAO_CENTRAL_URL` | Base da Central (`https://...`), sem `/integracao`. Se houver prefixo (ex.: `/api`), ele entra aqui. |
| `TREINOS_INTEGRACAO_PRODUTO` | Código do produto na Central. Padrão `TREINOS`. |
| `TREINOS_INTEGRACAO_TOLERANCIA_HORAS` | Padrão 72. |
| `TREINOS_INTEGRACAO_BLOQUEIO_ATIVO` | Padrão `false` (seção 4). O corte do teste encerrado (seção 4.1) não depende dela. |

Gerar um segredo: `openssl rand -base64 48`.

## 3. Provisionamento (decisões do Gustavo, 13/10/2026)

- **Adoção pelo e-mail do administrador.** Se o e-mail já é de um administrador ativo de uma consultoria, a contratação
  adota essa consultoria (`administrador.situacao = VINCULADO`) e o `tenantId` devolvido é o id dela. Senão cria
  consultoria nova com o `slug` e o nome do pedido (`CONVIDADO`). Risco conhecido: **e-mail digitado errado na Central
  adota a consultoria errada**. Por isso uma consultoria já ligada a uma contratação recusa outra
  (`409 CONSULTORIA_JA_VINCULADA`). E-mail de aluno ou de usuário inativo: `422 ADMINISTRADOR_INVALIDO`. Slug já usado:
  `422 SLUG_EM_USO`. **O e-mail de quem existe em `usuario` é sempre um e-mail provado** (28/11): o cadastro público de
  treinador só cria a conta depois de o link enviado ao e-mail ser aberto (`cadastro_pendente`, V120), então a adoção não
  deixa ninguém tomar a consultoria de quem contrata depois. Contratar antes de confirmar cria a consultoria normalmente
  (convite do sistema); o pedido pendente, ao ser confirmado, não cria nada e orienta a usar o convite
  (`409 CADASTRO_CONVITE_DA_CONTRATACAO`). **Só o fundador é adotado** (29/11, `docs/planos/adocao-so-do-fundador.md`): fundador é o `TREINADOR` mais antigo da consultoria (`criado_em`, depois `id`); administrador que entrou por convite de equipe recebe `422 ADMINISTRADOR_INVALIDO` (depois do `409 CONSULTORIA_JA_VINCULADA`, que continua valendo primeiro), porque o convite de equipe não prova o e-mail. O contrato v1 e a versão não mudaram.
- **Primeiro acesso por link, também por e-mail.** Consultoria nova ganha um convite de administrador
  (válido 7 dias) que o app **também envia por e-mail** ao administrador (módulo `auth`, texto fixo só com o link, depois do
  commit do provisionamento), quando `TREINOS_EMAIL_HABILITADO` está ligado; o mesmo vale para o convite reemitido. Só a
  chamada que cria a consultoria envia: repetição idempotente e adoção (`VINCULADO`) não mandam nada. Falha do provedor não
  desfaz o provisionamento (só a classe do erro vai para o log) e a resposta para a Central não muda. O link (`{APP_URL}/convite-equipe#código`) vem **uma única vez**, na primeira resposta, em
  `administrador.convite` (campo aditivo; a Central ignora o que não conhece). Não é gravado em repouso e não volta numa
  repetição idempotente. Para ver de novo: `POST /integracao/v1/instancias/{tenantId}/convite-administrador` (contrato v1,
  seção 5.6, obrigatória para todo aplicativo): invalida o anterior e devolve um novo, enquanto o administrador não aceitou.
  `409 ADMINISTRADOR_JA_ATIVO` depois disso. Com o e-mail desligado, o link continua sendo entregue por quem opera a Central.
- **Idempotência.** `Idempotency-Key` igual ao `contratacaoId`; mesma chave com o mesmo corpo devolve `200` +
  `Idempotency-Replayed: true`; com outro corpo, `409`. Duas chamadas simultâneas: a perdedora refaz e cai no replay.
- A consultoria da demonstração local (com linha em `direitos_locais` vinda do seed antigo) responde
  `409 CONSULTORIA_JA_VINCULADA` se a Central tentar adotá-la com outra contratação: apague o banco de demonstração ou a
  linha de `direitos_locais` antes.

## 4. Bloqueio de acesso (opcional, desligado)

`liberado = acessoLiberado E (agora − confirmadoEm) ≤ tolerância`. Com `TREINOS_INTEGRACAO_BLOQUEIO_ATIVO=true`:

- login, renovação de sessão e aceite de convite recusam com `403 ACESSO_BLOQUEADO` e uma mensagem em português
  ("O acesso desta consultoria está suspenso..." ou "Não foi possível confirmar o plano...");
- a cada requisição autenticada a sessão deixa de valer na hora (`401`), então suspender na Central derruba quem já estava
  dentro.
- Consultoria **sem** linha em `direitos_locais` (não governada pela Central) nunca é bloqueada.
- A Central fora do ar não derruba o app: o acesso só cai quando passam 72 h sem confirmação. A confirmação vem do webhook
  ou da sincronização (8 h).
- Antes de ligar em produção: conferir que a sincronização funciona (log "Sincronização de direitos: N item(ns)...") e que
  `confirmado_em` está recente nas consultorias reais.
- No app: quem já está dentro leva `401`, o refresh volta `401/403` e a sessão é encerrada (`api/cliente.ts`, sem laço de renovação); na tela de entrar a mensagem do `403` aparece como erro do login. **Ainda não foi testado no navegador com o bloqueio ligado**: fazer isso (suspender uma consultoria de teste na Central e ver login e sessão aberta) antes de ligar em produção.
- `GET /integracao/v1/instancias/{tenantId}` informa `acessoEfetivo` mesmo com o bloqueio desligado, para a Central conciliar.

## 4.1. Teste encerrado (sempre ligado, 14/12/2026)

Teste de 7 dias dos treinadores: termina no dia 8 (para os três clientes em teste desde 14/12, bloqueio em 21/12/2026). A Central
publica `situacao = TRIAL` com `vigenteAte` (último dia válido, inclusive) e, ao bloquear, `situacao = BLOQUEADA` com
`motivoBloqueio = TESTE_ENCERRADO`. O app bloqueia **sozinho**, sem depender de a Central responder:

- **Regra** (`AcessoPorDireitos.avaliar`, antes da chave global): `TRIAL` **do plano `TESTE`** com `vigenteAte` anterior a hoje
  **em Brasília** (`America/Sao_Paulo`), ou `BLOQUEADA` com `motivoBloqueio = TESTE_ENCERRADO`. `TRIAL` de outro plano (criado pelo
  operador) não expira sozinho, mesmo vencido (contrato 6.7.1): fica liberado até a Central bloqueá-lo. Quem pediu a assinatura e não
  pagou já está num plano pago em `TRIAL`: o corte dele vem da Central (`BLOQUEADA` + `TESTE_ENCERRADO`, por webhook ou sincronização). Vale com `TREINOS_INTEGRACAO_BLOQUEIO_ATIVO=false`
  (a chave não muda nem precisa ser ligada), sem a tolerância de 72 h e sem olhar o `confirmadoEm`. `TRIAL` sem `vigenteAte` ou no
  último dia libera. O resto da seção 4 continua só com a chave. Com isso a linha de `direitos_locais` é lida a cada requisição
  autenticada (uma consulta pela chave primária), mesmo com a chave desligada; `acessoEfetivo` também enxerga o corte.
- **Uma decisão só** (`AcessoPorDireitos.decidir(Usuario)`): usada pelo login, pela renovação e pelo aceite de convite
  (`AuthService.liberarAcesso`) e por toda requisição (`JwtAuthenticationFilter`).
- **Quem fica fora:** equipe e alunos. A sessão aberta cai na hora (`401`); login e refresh dão `403 ACESSO_BLOQUEADO`.
  Mensagens: equipe "O período de teste desta consultoria terminou. Fale com o administrador da consultoria."; aluno "O acesso do
  seu treinador está suspenso. Fale com ele." (o aluno recebe esse texto em **todo** bloqueio da consultoria, sem falar de cobrança).
- **Exceção do Administrador:** treinador ativo, não técnico, com perfil ativo que tem `CONTA_LER` (acesso total ou a permissão; nos
  perfis padrão, só o Administrador; `IntegracaoRepositorio.podeVerConta`, JDBC porque o login roda sem consultoria no contexto),
  bloqueado **só** por `TESTE_ENCERRADO`, entra (login, refresh, logout) e usa uma lista fechada: `GET /eu`, `POST /auth/refresh`,
  `POST /auth/logout`, `GET /termos` e `POST /termos/aceite` (o administrador aceita os termos pendentes) e tudo sob `/minha-conta`
  e `/minha-conta/**` (as rotas de assinatura que vierem também ficam ali). Qualquer
  outra rota dá `403 ACESSO_BLOQUEADO` (`security/AcessoSoAssinaturaInterceptor`, primeiro da fila de interceptores; o filtro marca a
  sessão com a autoridade interna `SO_ASSINATURA`, nunca vinda do token). As permissões do perfil continuam valendo dentro da lista.
  A sessão de suporte da Central não muda (contrato 5.4: instância bloqueada aceita suporte).
- **Contrato do estado de bloqueio** (para o app mostrar a tela de bloqueio):
  - `GET /eu` do Administrador nesse estado traz `"bloqueio": {"motivo": "TESTE_ENCERRADO"}`; fora dele o campo não vem.
  - Os `403 ACESSO_BLOQUEADO` do teste encerrado (rota fora da lista, login e refresh de equipe e aluno) trazem o código em
    `fieldErrors[0].field = "TESTE_ENCERRADO"` (o corpo de erro da biblioteca não tem campo extra; mesmo padrão do
    `LIMITE_DO_PLANO`), com a mensagem também em `fieldErrors[0].message`. Os demais `403 ACESSO_BLOQUEADO` (chave global) seguem
    sem `fieldErrors`.
- **Linha local de teste sem contratação** (V156, número provisório): `direitos_locais.contratacao_id` é anulável, para gravar o
  `TRIAL` aqui antes de a Central contratar. O provisionamento (adoção do fundador) e o `PUT .../direitos` (e a sincronização)
  **assumem** a linha: sem `409 CONSULTORIA_JA_VINCULADA`/`IDEMPOTENCY_KEY_CONFLITO` e gravando a da Central qualquer que seja a
  versão local (`ContaLocalRepositorio.aplicarSeMaisNova`). Depois de assumida, vale a regra de sempre (outra contratação = 409).
  A adoção é **atômica**: o próprio `UPDATE` do upsert só grava se a linha está sem contratação ou é a mesma contratação, então duas
  contratações disputando a linha (ou uma versão maior de outra contratação) não se sobrepõem. Depois do upsert o provisionamento relê a
  linha e responde `409 CONSULTORIA_JA_VINCULADA` se o vínculo não for o da contratação recebida; o webhook e a sincronização só renovam o
  `confirmado_em` se a linha ficou vinculada à contratação do pedido.
- Testes: `AcessoPorDireitosTest` (corte em 21/12/2026, último dia pelo dia de Brasília, chave desligada sem efeito fora do teste, TRIAL de
  outro plano liberado), `TesteEncerradoIntegrationTest` (chave desligada: Administrador só na lista e nos termos, equipe e aluno recusados,
  coluna anulável) e `IntegracaoCentralIntegrationTest` (`linhaLocalDeTesteSemContratacaoEAssumidaPeloPutEPelaAdocao`,
  `sincronizacaoAdotaALinhaSemContratacaoEDepoisSoAMesmaContratacaoGrava`).

## 4.2. Assinatura pelo app (contrato 6.7, 14/12/2026)

O Administrador escolhe o plano e assina no fim do teste; o pagamento segue pelas rotas de cobrança que já existem
(`POST /minha-conta/cobrancas/{id}/asaas/pix`, `/pagar`, `GET .../situacao`). Tudo sob `/minha-conta`, então vale no teste
encerrado (seção 4.1) e a escrita fica barrada na sessão de suporte (seção 5.3; o `GET /minha-conta/planos` é leitura e passa,
como o `GET /minha-conta`). Sem a integração (fonte local) as duas respondem `503 PAGAMENTO_INDISPONIVEL`.

**Entrada no app** (`conta/ContaController`, `ContaService`, DTOs em `conta/AssinaturaDto`; ambas `CONTA_LER`, a mesma regra do
"Pagar" e do Pix; não há regra de fundador: qualquer membro com `CONTA_LER`, nos perfis padrão só o Administrador, assina):

- `GET /minha-conta/planos` → `200 [{codigo, nome, baseMensal, baseAnual|null, valorPorAluno, limiteAlunos|null,
  limiteEquipe|null, funcionalidades[]}]`, a lista da Central como veio (valores `BigDecimal`, sem arredondar; nenhum preço no
  código). Central fora, 5xx, 401/403 ou corpo ilegível → `502 CENTRAL_INDISPONIVEL`.
- `POST /minha-conta/assinatura` com o cabeçalho `Idempotency-Key` (o cliente gera; ASCII visível, 1 a 100 caracteres; a mesma
  em toda repetição do mesmo pedido; ausente ou fora do formato → `400 IDEMPOTENCY_KEY_INVALIDA`, sem chamar a Central) e corpo
  `{planoCodigo, periodicidade, documento?, aceiteTermos}` (`aceiteTermos` tem de ser `true`, senão `400 DADOS_INVALIDOS`).
  Responde `200 {cobrancaId, valor, vencimento, descricao}` tanto para a assinatura nova (Central `201`) quanto para a repetição
  (Central `200`, mesma resposta). A instância é a consultoria da sessão, nunca do corpo. Auditoria `ASSINATURA_SOLICITADA`
  (entidade `CONTA`, resumo fixo "Pediu a assinatura de um plano pelo app.") depois de cada resposta de sucesso da Central.
- Erros: os de regra da Central voltam com o **mesmo** status e código e uma mensagem própria do app (nunca a da Central):
  `422 PLANO_NAO_ASSINAVEL`, `ANUAL_INDISPONIVEL`, `PERIODICIDADE_INDISPONIVEL`, `DOCUMENTO_OBRIGATORIO` ("Informe o CPF ou CNPJ."),
  `DOCUMENTO_INVALIDO`, `DOCUMENTO_DIVERGENTE`; `409 IDEMPOTENCY_KEY_CONFLITO`, `ASSINATURA_PENDENTE` ("Você já tem uma assinatura
  aguardando pagamento."), `CONTRATACAO_NAO_EM_TESTE`, `TROCA_IMEDIATA_PENDENTE`, `PERIODO_JA_COBRADO`, `DOCUMENTO_EM_USO` (textos em
  `FonteDaContaCentral.MENSAGENS_DA_ASSINATURA`). Central `400` → `400 DADOS_INVALIDOS`; `404` → `404 CONTA_NAO_ENCONTRADA`; `503` →
  `503 PAGAMENTO_INDISPONIVEL`; rede, 5xx, 401/403, código fora da lista ou corpo ilegível → `502 CENTRAL_INDISPONIVEL`.
- O documento (CPF/CNPJ) só vai no corpo para a Central: nunca em log (só status e código), auditoria, mensagem de erro nem
  `toString` dos DTOs.

**Saída para a Central** (`FonteDaContaCentral.planos`/`assinar`, `CentralClient.postJson(caminho, corpo, idempotencyKey)`):

- `GET /integracao/v1/produtos/{produto}/planos`, corpo vazio, assinado.
- `POST /integracao/v1/produtos/{produto}/instancias/{idExterno}/assinatura` (`idExterno` = id da consultoria da sessão), corpo
  `{planoCodigo, periodicidade, documento (só se informado), termosVersao}` com `termosVersao = Termos.VERSAO` (a versão vigente
  dos termos do app) e a `Idempotency-Key` do cliente repassada sem mudança. A chave não entra no HMAC (contrato 2.3); horário e
  nonce saem novos a cada envio, também na repetição.

`GET /minha-conta` já traz o que a tela precisa: `contratacao.situacaoComercial` (`TRIAL`, `BLOQUEADA`...), `vigenteAte` (último
dia do teste) e `planoNome`, preenchidos pela Central; o motivo do bloqueio está em `GET /eu` (`bloqueio.motivo`). Nada mudou no DTO.
**Quem assina:** só o administrador (perfil de acesso total, `PermissoesDoUsuario.administrador`). `GET /minha-conta/planos` e o resto de
`/minha-conta/**` seguem por `CONTA_LER`, mas `POST /minha-conta/assinatura` responde `403 PERMISSAO_NEGADA` com texto próprio do app (nunca
o da Central) a quem tem só `CONTA_LER`; o app já só oferece o botão a quem tem `acessoTotal` (`dominio/assinatura.acessoAoAssinar`). A
`Idempotency-Key` entra no CORS (`SecurityConfig`, `allowedHeaders`) para o app web enviá-la. No app, a chave da tentativa é mantida quando
o resultado é incerto (sem resposta, 502/503 ou outro 5xx) e trocada nas respostas 4xx.
Testes: `AssinaturaPeloAppIntegrationTest` (Central de mentira com HMAC; inclui o perfil só com `CONTA_LER`) e `SuporteDaCentralIntegrationTest` (escrita barrada).

## 4.3. Teste grátis no cadastro (contrato 6.8, 15/12/2026)

O cadastro de treinador (confirmação do e-mail, `CadastroTreinadorService.confirmar`) abre o teste de 7 dias **pelo próprio app**: não há
contratação pelo operador nem `POST /instancias`. Só age com `TREINOS_INTEGRACAO_ATIVA=true` (sem Central ninguém adotaria a linha nem
venderia o plano, e o corte do teste trancaria o administrador); com ela desligada o cadastro é o de antes. O cadastro em produção segue
fechado por `TREINOS_CADASTRO_ABERTO=false`: nada disto foi ligado.

- **Dados de cobrança no pedido (6.8 estendido, V158):** `POST /auth/cadastro-treinador` leva também `whatsapp`, `tipoPessoa` (`PF`|`PJ`),
  `documento`, `nomeCobranca` (obrigatório desde 15/12: nome completo em PF, razão social em PJ; o `nome`, "Seu nome", segue como contato principal), `cep`, `logradouro`, `numero`,
  `complemento` (opcional), `bairro`, `cidade` e `uf`, com os tamanhos da Central. Campo obrigatório ausente ou fora do formato (WhatsApp e
  CEP pelo `Formatos`, UF entre as 27, CPF ou CNPJ, numérico ou alfanumérico, com dígito verificador e conforme o tipo: "Para pessoa
  física, informe o CPF." e o contrário) = `400 DADOS_INVALIDOS` com a mensagem fixa no `fieldErrors[].field` do campo, sem o valor e sem
  gravar nada (`CobrancaDoCadastroValida`); formato não revela conta, então o 202 de sempre continua igual para e-mail novo e existente. Os
  dados vão normalizados (WhatsApp `(45) 99999-8888`, documento só com letras e dígitos em maiúsculas, CEP `85800-000`, UF maiúscula) em
  `cadastro_pendente.dados_cobranca` (JSON, apagado com o pedido na confirmação ou pela limpeza) e, na confirmação, para o corpo do 6.8;
  pedido gravado antes da V158 (coluna nula) vai sem eles. Nunca em log nem em `toString`.
- **CEP do cadastro sem login:** `POST /publico/cadastro-treinador/cep {cep}` → `{logradouro, bairro, cidade, uf}` (`CepDoCadastroController`,
  o mesmo `CepService`, cache e erros da busca logada: 400 `CEP_INVALIDO`, 404 `CEP_NAO_ENCONTRADO`, 503 `CEP_INDISPONIVEL`), limite por
  IP `LimiteTentativas.cepConsulta` (429 com `Retry-After`) e 404 com o cadastro fechado.

- **Na mesma transação da consultoria** (`integracao/TesteGratisNoCadastro`, V157): (1) `direitos_locais` v0 (`TRIAL`, plano `TESTE`,
  `vigente_ate` = dia de São Paulo do cadastro + 6, `contratacao_id` nulo, `alunos_ativos` 10 e `membros_equipe` 10, as três
  funcionalidades) e (2) uma linha `TESTE_REGISTRAR` em `central_saida` com o corpo do 6.8 congelado (`idExterno` = id da consultoria,
  `adminNome`, `adminEmail`, `nomeInstancia`, `slugInstancia`, `cadastradoEm`, `termosVersao`, `termosAceitosEm` e os dados de cobrança acima, o
  `complemento` só quando veio) e nada além. Se um dos dois
  falha, a conta não nasce. O teste local vale com a Central fora do ar e vence sozinho no dia 8 (seção 4.1).
- **Limite de 10 alunos**: já é o mecanismo de direitos (`PlanoDaConsultoria`, `TREINOS_PLANO_APLICAR`, padrão ligado): o 11º aluno ativo dá
  `409 LIMITE_DO_PLANO` ("Seu plano permite até 10 alunos ativos."); a versão 1 da Central traz o mesmo limite e o substitui.
- **Entrega** (`EntregadorDeTesteGratis`, a cada 15 s, só com a integração ligada; `TREINOS_INTEGRACAO_SAIDA_AGENDADA=false` só em teste):
  reserva até 10 pedidos vencidos de uma vez (`for update skip locked`, reserva de 5 min, mais que uma rodada: no blue-green duas APIs rodam o entregador; todo desfecho só vale para pedido ainda `PENDENTE`, então a resposta tardia de quem perdeu a reserva não desfaz um pedido já encerrado nem repete o alerta) e faz o
  `POST /integracao/v1/produtos/{produto}/testes` fora de transação, assinado, com `Idempotency-Key` = id da consultoria, igual em toda
  repetição (horário e nonce novos).

  | Resposta | O que o app faz |
  |---|---|
  | `201` / `200` | Adota o `contratacaoId` na linha local, atômico e só se ela ainda não tem vínculo (`ContaLocalRepositorio.adotarContratacaoDoTeste`; o PUT e a sincronização que chegaram antes já adotaram: vale a mesma contratação, outra = falha terminal `CONTRATACAO_DIVERGENTE` com alerta). Com `testeJaUsado`, grava junto o `vigenteAte` de ontem que a Central informou e marca `direitos_locais.teste_ja_usado` (V158; também quando o vínculo já tinha chegado pelo PUT): o `TRIAL` do plano `TESTE` já está vencido, o administrador cai na tela de assinatura (seção 4.1) e o `GET /eu` traz `bloqueio: {motivo: "TESTE_ENCERRADO", testeJaUsado: true}` para o app mostrar "Você já usou seu teste grátis" (no fim normal do teste, `testeJaUsado: false`). Marca `ENTREGUE` e apaga o corpo. 2xx sem `contratacaoId` válido: não adota e repete (`RESPOSTA_INVALIDA`). |
  | 5xx, `503 TESTE_INDISPONIVEL`, `401`, 408, 429, timeout, rede | Repete com a mesma chave e o mesmo corpo, esperando 1, 5, 15 e depois 60 min; na 172ª tentativa (pouco mais de 7 dias; a Central aceita `cadastradoEm` antigo) é falha terminal `ENTREGA_ESGOTADA`. Falha nossa (banco, JSON) também conta a tentativa e respeita o teto. |
  | `422 SLUG_EM_USO` | Repete já com o `slugInstancia` trocado por `<slug>-2`, `-3`, `-4` e `-5` (sempre a partir do slug original; decisão da Coordenação, 14/12/2026). Só o slug enviado à Central muda: o endereço local da consultoria não. Passado do `-5`, falha terminal. |
  | os demais 4xx (`IDEMPOTENCY_KEY_CONFLITO`, `CONSULTORIA_JA_VINCULADA`, `PRODUTO_SEM_TESTE`, `TERMOS_ACEITOS_EM_INVALIDO`, `CADASTRO_FORA_DA_JANELA`, `DADOS_INVALIDOS`, 403, 404) | Falha terminal na hora, sem repetir. |

- **Falha terminal** = linha `FALHOU` com o código curto em `ultimo_codigo` (nunca texto da Central; o corpo, que leva nome e e-mail, é apagado) e
  **alerta de operação** (`AlertaDeOperacao`): log ERROR `ALERTA_OPERACAO tipo= codigo= consultoria=` (só o id da consultoria), contador
  `treinos_alerta_operacao_total{tipo,codigo}` e um 5xx no relatório de erros da Central (tela "Logs" dela). Consultar:
  `select consultoria_id, ultimo_codigo from central_saida where situacao = 'FALHOU'`. A consultoria **continua existindo** aqui, com o teste
  local valendo até o dia 8 e sem vínculo: no contrato a consultoria nunca fica órfã em silêncio, e quem opera corrige o vínculo ou a Central
  cria a contratação à mão. **Conflito em aberto com o 6.8 no caso `SLUG_EM_USO` esgotado:** o contrato manda não criar nada pela metade e mostrar "Tente com outro
  nome da consultoria", mas o registro é assíncrono (a pessoa já está dentro): hoje fica só o alerta; a decisão é da Coordenação
  (`docs/planos/assinatura-e-teste-encerrado-app.md`, T5b).
- **Termos**: o cadastro de hoje não tem passo de aceite (o aceite dos termos é depois do login). `termosVersao` é `Termos.VERSAO` e
  `termosAceitosEm` é o instante do cadastro (um só ponto para trocar: `TesteGratisNoCadastro.termosAceitosEm`). **Decisão aberta antes de
  abrir o cadastro em produção**: pôr o aceite no cadastro ou informar a Central de que o campo é o do cadastro.
- Testes: `TesteGratisNoCadastroIntegrationTest` (Central de mentira com HMAC: v0 e pedido, atomicidade, 201, 200 de repetição, 503 e 401
  com a mesma chave e nonce novo, `testeJaUsado`, adoção anterior pelo PUT, `SLUG_EM_USO` com sufixo e esgotado, 4xx terminais, tentativas
  esgotadas, reserva vencida que volta à fila, resposta tardia que não regrava pedido encerrado, falha nossa contada, limite de 10 alunos, corpo
  estendido em PF e PJ, pedido antigo sem os dados, `testeJaUsado` no `/eu`), a asserção "sem integração, sem linha" em `CadastroComConfirmacaoIntegrationTest`,
  `CadastroComDadosDeCobrancaIntegrationTest` (campos ausentes, documento, formatos, opcionais, apagados na confirmação), `CepDoCadastroIntegrationTest`
  (sem login, só os quatro campos, erros, limite por IP) e o fechado em `CadastroFechadoIntegrationTest`.

## 5. Como ligar (lado da Central e deste app)

1. **Central: cadastrar o produto** `TREINOS` com `url_base_integracao` = URL que a Central alcança. Na VPS é a **interna**,
   pela rede Docker `plataforma`: `http://consultoria-api:8080` (sem `/api`, sem passar pelo Caddy; a Central não valida a URL).
   Fora da VPS, a pública (ex.: `https://treinos.exemplo.com.br/api`). A Central assina só o caminho que vem **depois**
   dessa base, e o Caddy tira o `/api`: os dois lados enxergam `/integracao/v1/...`.
2. **Chave de entrada (Central → Saraiva).** A Central usa **uma chave de saída global**, a mesma para todos os produtos.
   Então `TREINOS_INTEGRACAO_CHAVES_ENTRADA` do Saraiva tem de ser `id:segredo` **idêntico** ao que o Servirea já usa para
   validar a Central (peça ao operador da Central o par; não crie um novo, senão a Central não consegue assinar).
3. **Chave de saída (Saraiva → Central).** Gerar `id` + segredo novos e cadastrar na Central como chave de entrada
   do produto no formato `id:segredoBase64:TREINOS`. O terceiro campo é obrigatório: a Central não sobe com uma entrada
   de dois campos, e o produto vem sempre da configuração dela, nunca do pedido.
   **Na VPS não se faz nada à mão** (2 e 3): `deploy/apps/consultoria/ligar-integracao.sh`, do `central-api-back`, copia a
   chave da Central para o `consultoria.env`, gera a chave `treinos`, grava `treinos:<segredo>:TREINOS` no `central.env`
   e liga `TREINOS_INTEGRACAO_ATIVA=true`, sem que ninguém veja ou digite as chaves (`deploy/README.md`, seção 12).
4. A Central precisa **alcançar** a API do Saraiva (HTTPS público ou rede privada) e o Saraiva precisa alcançar a Central
   (na VPS: `http://central-api:8081`, sem prefixo, pela rede `plataforma`).
5. Definir as variáveis da seção 2 e `TREINOS_INTEGRACAO_ATIVA=true`. Recriar a API (`deploy/recriar.sh`). No log aparece
   "Sincronização de direitos: ...".
6. Testar: `GET /integracao/v1/saude` assinado; provisionar uma contratação de teste na Central e abrir o link do convite.
7. Códigos de `limites` e `funcionalidades` a cadastrar no produto na Central: `GET /integracao/v1/recursos` os lista
   (a tela "Recursos do app" da Central importa de `GET /produtos/{id}/recursos-do-app`). Lista final:

   | Tipo | Código | O que bloqueia no app |
   |---|---|---|
   | limite | `alunos_ativos` | cadastrar aluno, reativar aluno |
   | limite | `membros_equipe` | convidar membro, reativar membro (conta membros ativos + convites pendentes) |
   | funcionalidade | `MOBILIDADE` | planos de mobilidade e modelos do tipo mobilidade |
   | funcionalidade | `EQUIPE` | convidar e gerenciar membros além do administrador, criar e duplicar perfil |
   | funcionalidade | `PDF` | só some o botão no app (o PDF é gerado no aparelho; não há rota para barrar) |

   `CHECKIN` saiu do catálogo: o app não tem tela nem rota de check-in, e todo código que fica precisa corresponder a algo
   que o app consiga barrar. Os limites e as funcionalidades só passam a valer com a chave `TREINOS_PLANO_APLICAR=true`
   (seção 5.1); até lá `aplicado=false` e o consumo só informa.

## 5.1. Aplicação do plano (`TREINOS_PLANO_APLICAR`)

Desligada por padrão. Ligada, a API lê `direitos_locais` **do banco a cada operação** (nunca do token) e bloqueia só o que é
novo; nada é apagado nem desativado quando o plano cai.

- Sem linha em `direitos_locais` (integração desligada, local, demonstração): nada é barrado.
- Limite ausente: sem limite (nunca zero). `alunos_ativos` e `membros_equipe` bloqueiam quando `usado >= limite`, com a
  consultoria travada na contagem (duas criações ao mesmo tempo não passam do limite).
- Acima do limite: `409 LIMITE_DO_PLANO`, recurso em `fieldErrors[0].field` (`alunos_ativos` ou `membros_equipe`) e mensagem
  sem nome nem dado de pessoa.
- Funcionalidade desligada: `403 FUNCIONALIDADE_FORA_DO_PLANO`, código em `fieldErrors[0].field`. Vale para escrita (POST/PUT/
  PATCH) das rotas de mobilidade e de convite e perfil de equipe; leitura e exclusão nunca são barradas. Lista com maiúsculas
  ou minúsculas é aceita (`mobilidade` = `MOBILIDADE`). A lista é lida como "intersecção com o catálogo": código desconhecido não libera nada.
- Replicar pasta e aplicar pacote **pulam** a mobilidade quando a funcionalidade está fora do plano (não dão 403).
- `GET /eu` devolve `funcionalidadesDoPlano` (todas, se a chave está desligada ou não há linha); o app esconde botões, abas e a busca
  global com isso, e mostra "Disponível em outro plano". Quem tem `CONTA_LER` vê o atalho para "Minha conta" nos avisos de 409/403.
  A API continua sendo quem barra.
- Importação de alunos em lote não existe; o lote só desativa. Convites criados pelo provisionamento da Central contam em `membros_equipe`.
- Testes: `PlanoAplicadoIntegrationTest` (chave ligada) e `PlanoDesligadoIntegrationTest`.

## 5.2. Consumo da instância (`GET /integracao/v1/instancias/{tenantId}/consumo`)

Tela "Consumo da instância" da Central (`central-api-back/docs/consumo-instancias.md`; mesmo formato do Servirea). Mesma
autenticação das outras rotas (HMAC, nonce e `PERM_INTEGRACAO`), sem parâmetros além do `tenantId` (id da consultoria). Só
contagens, nada de dado pessoal; não altera nada. Uma leitura só (`REPEATABLE_READ`), com a consultoria do caminho no
`TenantContext` antes de abrir a sessão; as contagens nativas filtram `consultoria_id` explicitamente.

```json
{
  "versaoContrato": 1,
  "tenantId": "<id da consultoria>",
  "contratacaoId": "<contratacao_id de direitos_locais>",
  "consumo": {
    "planoNome": "Plano Fictício", "versaoDireitos": 3,
    "direitosConfirmadosEm": "2026-12-04T12:00:00Z", "consultadoEm": "2026-12-04T12:05:00Z",
    "itens": [
      {"codigo": "alunos_ativos", "nome": "Alunos ativos", "usado": 2, "reservado": 0, "limite": 5, "disponivel": 3,
       "estado": "DISPONIVEL", "unidade": "unidade", "pendentes": 0, "competencia": null},
      {"codigo": "membros_equipe", "nome": "Membros da equipe", "usado": 1, "reservado": 0, "limite": 1, "disponivel": 0,
       "estado": "ATINGIDO", "unidade": "unidade", "pendentes": 0, "competencia": null},
      {"codigo": "armazenamento_mb", "nome": "Fotos de atualização e anamnese (parcial)", "usado": 4000, "reservado": 0,
       "limite": null, "disponivel": null, "estado": "SEM_LIMITE_CONFIGURADO", "unidade": "bytes", "pendentes": 0,
       "competencia": null}
    ]
  },
  "funcionalidades": ["PDF", "MOBILIDADE"]
}
```

> **Armazenamento é parcial (★ 04/12/2026):** `armazenamento_mb` soma só as fotos de atualização e de anamnese ligadas e não removidas. Não entram vídeos/mídia de treino concluído (`sessao_midia`), foto de perfil, uploads ainda sem pergunta nem fotos removidas na fila de limpeza. Por isso o nome diz "(parcial)" e o item não serve para medição nem faturamento. Completar a soma é decisão do Gustavo.

- Exemplo completo (o mesmo que a Central usa no teste dela): `api/src/test/resources/integracao/consumo-exemplo.json`.
- `usado`, `reservado` e `pendentes` são sempre números (`reservado` e `pendentes` são 0: não há reserva nem foto sem
  tamanho); `limite` e `disponivel` podem ser nulos (limite ausente = `SEM_LIMITE_CONFIGURADO`, nunca zero).
  `disponivel = max(0, limite - usado)`; `estado` pela regra do Servirea (`conta/EstadoDoConsumo`: `EXCEDIDO`, `ATINGIDO`,
  `ATENCAO` a partir de 80% arredondado para cima, `DISPONIVEL`). `competencia` é nula (nenhum item é mensal).
- `alunos_ativos` e `membros_equipe`: as mesmas contagens do `GET /instancias/{tenantId}` (`IntegracaoRepositorio`) contra os
  limites de `direitos_locais`.
- `armazenamento_mb` (código que a Central já usa; valor em **bytes**, a tela converte para MB): soma do `tamanho` das fotos de
  atualização e de anamnese ligadas a uma resposta e não removidas (`atualizacao_foto`, todas gravam o tamanho desde a V007).
  Sem limite no plano: o app não barra armazenamento. Não entram a mídia do treino concluído (`sessao_midia`) nem as imagens
  guardadas no banco (perfil, mural, vitrine, exercício).
- `funcionalidades`: as de `direitos_locais` em maiúsculas, só as do catálogo (`RecursosDoApp`), sem repetição.
- Erros: `404 INSTANCIA_NAO_ENCONTRADA` (consultoria desconhecida ou sem linha em `direitos_locais`); os `401` do filtro HMAC;
  `503 INTEGRACAO_NAO_CONFIGURADA` com a integração desligada.
- Testes: `IntegracaoCentralIntegrationTest` (`consumo*`: JSON igual ao exemplo, outra consultoria não vaza, 404 e 401).

## 5.3. Suporte e relatório de erros (10/12/2026)

Plano: `docs/planos/suporte-e-erros-10-12.md`.

**Código de suporte** (contrato v1, 5.4): `POST /integracao/v1/instancias/{tenantId}/suporte`, mesma autenticação das outras rotas
(HMAC, nonce, `PERM_INTEGRACAO`). Corpo `{operador:{id,nome,email},motivo}` (nome até 120, e-mail válido até 254, motivo até 500;
fora disso `400 DADOS_INVALIDOS`). Resposta `201 {codigo,urlAcesso,expiraEm}` com `Cache-Control: no-store`; `urlAcesso` =
`${APP_URL}/suporte#codigo=...` (fragmento: o código não vai ao servidor nem ao Referer). Consultoria desconhecida ou sem
`direitos_locais`: `404 INSTANCIA_NAO_ENCONTRADA`. Instância bloqueada aceita suporte.
- Tabela `suporte_codigo` (V149): só o SHA-256 do código, operador (nome, e-mail, id), motivo, `expira_em` (2 min), `usado_em`
  (uso único, consumido num `UPDATE ... RETURNING`) e `encerrado_em`. Retenção junto com a da auditoria (`Auditoria.limparAntigos`,
  03:20): sai o código nunca trocado depois de vencer e a sessão de mais de um ano que nenhum evento cita mais.
- Troca pública `POST /auth/suporte/trocar {codigo}` (limite por IP `treinos.limites.suporte-ip`, padrão 20 na janela de 10 min do `LimiteTentativas`; inválido, usado ou
  vencido = o mesmo 404): devolve o `LoginResponse` com o JWT de suporte da biblioteca `plataforma` (`emitirSuporte`): 30 min,
  **sem refresh nem cookie**; operador e motivo não vão ao token (claims fixos `central`/`ver suporte_codigo`). A sessão vale enquanto `usado_em + 30 min` não passou e `encerrado_em` é nulo (conferido a cada
  requisição). `POST /auth/suporte/sair` encerra.
- **Acesso do dono** (decisão de 10/12: "Precisa alterar também"; contrato: o app audita entrada e ações com o operador e o
  motivo): a primeira troca cria, uma vez só por consultoria, o usuário técnico **"Suporte da Central"** (`usuario.tecnico`, V149;
  índice parcial `ux_usuario_tecnico`: busca e, se não houver, `insert ... on conflict do nothing`), `TREINADOR` com o perfil
  Administrador, sem senha (o CHECK `ck_usuario_tecnico` impede), e-mail `suporte+<uuid novo>@central.invalid` (não colide). O sujeito do JWT continua o id da sessão
  (`suporte_codigo.id`); o filtro resolve no banco, a cada requisição, a sessão e o usuário técnico: o principal tem `usuarioId` =
  técnico, `suporteId` = sessão e as permissões do perfil Administrador (as do dono; as chaves de funcionalidade valem como para
  ele). Escrita que o suporte não faz dá 403 na cadeia de segurança (`SessaoDeSuporte.barrada`, regra `anyRequest` do
  `SecurityConfig`; caminho casado como o Spring MVC, decodificado, pelo `PathPatternRequestMatcher`): `/auth/**` (menos o
  `/auth/suporte/sair`), `/eu/**`, `/termos/**`, `/minha-conta/**` (fatura da Central), `/usuarios/**` e `/perfis/**` (convite, membro,
  perfil: senão o operador criaria um Administrador permanente para si) em `CONTA_E_EQUIPE`; e, até o Gustavo decidir, a lista
  `SENSIVEIS`: formas de recebimento, Overtraining Pay, recebimento online, Kiwify, conexão do WhatsApp, `PUT /alunos/{id}/acesso`,
  `PUT /alunos/{id}/acesso/email`, `POST /alunos/{id}/convite`, `POST /alunos/lote/convites` e `POST /alunos/lote/acesso/liberar`. O
  acesso automático pelo e-mail (`AcessoAutomaticoDoAluno.liberarPeloEmail`) também não roda em suporte: cadastro, edição do e-mail e
  importações salvam o aluno sem acesso, sem erro. Nunca vê
  outra consultoria (o `TenantContext` vem do código). O `GET /eu` traz o usuário técnico como "Suporte — operador", o perfil
  Administrador e `suporte {operadorNome, expiraEm}`.
- O usuário técnico não aparece nem conta: equipe, responsáveis, pessoas da auditoria, contagem do perfil, administradores ativos,
  limite de membros (`PlanoDaConsultoria.membrosDaEquipe` e a conciliação `IntegracaoRepositorio.membrosDaEquipe`), números, push,
  importação e fundador do provisionamento o deixam de fora (`UsuarioRepository` com `tecnico = false`); `buscarTodosPorEmail`
  também (login, código por e-mail, redefinição, escolha de conta); o token comum nunca o autentica e a equipe dá 404 ao alterá-lo.
  Responsável nunca é o técnico: os validadores de aluno, agenda, interessado, filtro de membros e o push do financeiro o recusam,
  e aluno criado em suporte (cadastro ou planilha completa) vai ao primeiro treinador ativo (`UsuarioRepository.responsavelDosNovos`). "Criado por"/"publicado por" das ações em suporte
  mostram "Suporte da Central".
- Auditoria: `SUPORTE_INICIADO`, `SUPORTE_ENCERRADO` e **toda ação** feita na sessão saem com `usuario_id` = técnico e
  `auditoria.suporte_id` (`AuditoriaGravacao` lê a sessão do contexto de segurança; índice parcial `ix_auditoria_suporte`); a lista
  mostra "Suporte — operador (e-mail)" e, na entrada, o motivo (lido da `suporte_codigo`, nunca no log). Além disso, toda escrita da
  sessão que chega ao MVC grava `SUPORTE_ESCRITA` ("POST /alunos/{id} → 200": método, rota pelo modelo e status; sem corpo, query
  nem ids) em transação própria depois da resposta (`AuditoriaDaEscritaDoSuporte`); a recusada na cadeia de segurança não grava.
- App web: `/suporte#codigo=` troca o código uma vez, limpa o endereço e abre o treinador com a faixa "Modo suporte — operador";
  "Sair do suporte" chama o `/auth/suporte/sair`. Nada da sessão fica no aparelho; recarregar a página encerra.

**Relatório de erros** (contrato v1, 6.2): `RelatorioDeErros` (só com `TREINOS_INTEGRACAO_ATIVA=true`) junta as respostas **5xx**
(nunca 4xx) capturadas por `CapturaDeErrosDeServidor` (interceptor do Spring MVC) numa fila de no máximo 1000; a cada 60 s envia
lotes de 100 por `POST /integracao/v1/produtos/{produto}/erros`, assinado pelo `CentralClient`. Vai só id, hora, consultoria,
usuário (id), método, rota pelo **modelo** (`/alunos/{id}`), status, o código da `ApiException` (sem a mensagem, que pode repetir
texto de provedor) ou só o tipo da exceção inesperada, e o `requestId`: nada de corpo, query, e-mail ou texto livre. Fila cheia descarta; falha no envio só registra WARN e
descarta o lote (não volta para a fila nem vira erro novo). Erro dentro dos filtros de segurança (antes do MVC) não é capturado.

## 5.4. Comunicados da Central (contrato 6.9, 21/12/2026)

O operador escreve, agenda e arquiva comunicados no painel da Central; o app **busca**, a Central não publica e este app não tem rota de entrada. Plano: `docs/planos/central-de-notificacoes-21-12.md` (N2).

- **Quem busca:** `notificacoes/ComunicadosDaCentral`, um job da API (o aparelho nunca fala com a Central) que chama `GET /integracao/v1/produtos/{produto}/comunicados` pelo mesmo `CentralClient` e assinador HMAC das outras chamadas app → Central (sem segredo novo). Só existe com `TREINOS_INTEGRACAO_ATIVA=true` (sem a integração não há Central e o sino fica só com os avisos do sistema). A cada `treinos.comunicados.intervalo-ms` (variável `TREINOS_COMUNICADOS_INTERVALO_MS`, padrão 600000 = 10 min; atraso inicial `..._ATRASO_INICIAL_MS`, 30 s).
- **O retrato:** a resposta é o que está vivo na Central (não arquivado nem expirado, inclusive os agendados, no máximo 50). A API faz upsert em `comunicado` (V191, tabela global) pelo `id` da Central, numa transação, e marca `encerrado_em` no que sumiu do retrato. Falha de rede, 401, 403, 404, 5xx ou resposta fora do contrato (sem a lista `comunicados`, mais de 50 itens) **mantém o que está guardado** e tenta no próximo ciclo; lista vazia é um retrato válido e encerra tudo.
- **Revalidação:** o app não confia na Central. Item com `corpo` com HTML (`<` seguido de letra, `/` ou `!`) ou com link ou imagem que não comece com `https://` (em linha ou por referência), `destino` fora de `^/([A-Za-z0-9_-]+(/[A-Za-z0-9_-]+)*)?(\?[A-Za-z0-9_=&.-]*)?# Integração com a Central

Estado em 13/10/2026. O lado do Saraiva (Treinos) do contrato `central/central-api-back/docs/contrato-integracao-v1.md`
está **implementado e testado**, desligado por padrão. Falta só o lado da Central: cadastrar o produto, trocar as chaves e
apontar a URL (seção 5). Sem `TREINOS_INTEGRACAO_ATIVA=true` nada fala com a Central e a Minha conta continua com os
dados de demonstração.

## 1. O que existe (`api/.../integracao/`)

| Peça | O que faz |
|---|---|
| `HmacAssinatura` | Assinatura HMAC-SHA256 do contrato 2.3 (`MÉTODO\nCAMINHO(+query)\nTIMESTAMP\nNONCE\nSHA256(corpo)`). Testada com os dois vetores da 2.5. Biblioteca própria e pequena: o `servirea-comum` exige token do GitHub Packages no build do Docker. |
| `ChavesDeIntegracao` | Lê as chaves uma vez, na subida; configuração errada derruba a API com mensagem clara. Segredo Base64 de no mínimo 32 bytes, no máximo duas chaves de entrada (troca sem parada). Chave com **três campos** (`id:segredo:PRODUTO`) é recusada: no Saraiva o escopo é da Central. |
| `IntegracaoSecurityConfig` / `IntegracaoFiltro` | Cadeia própria para `/integracao/**`: sem JWT, sem cookie, sem CSRF, sem sessão. Confere chave, janela de ±300 s, formato, corpo (máx. 1 MiB) e assinatura; só então grava o nonce (tabela `integracao_nonce`, única por chave+nonce). Erros: `401` com `CHAVE_DESCONHECIDA`, `TIMESTAMP_FORA_DA_JANELA`, `ASSINATURA_INVALIDA`, `NONCE_INVALIDO`, `NONCE_REPETIDO`; `503 INTEGRACAO_NAO_CONFIGURADA` se desligada. A autoridade `PERM_INTEGRACAO` só existe para quem passou pelo HMAC; nenhum usuário a tem. |
| `IntegracaoController` | `GET /integracao/v1/saude`, `GET /recursos`, `POST /instancias` (provisionamento), `GET /instancias/{tenantId}`, `GET /instancias/{tenantId}/consumo` (seção 5.2 deste documento), `PUT /instancias/{tenantId}/direitos`, `POST /instancias/{tenantId}/convite-administrador` (contrato v1, seção 5.6, obrigatória para todo aplicativo) e `POST /instancias/{tenantId}/suporte` (seção 5.3 deste documento). |
| `ProvisionamentoService` | Provisionamento idempotente (seção 3). |
| `DireitosService` | Webhook e sincronização: só versão **maior** altera o snapshot; reenvio idempotente da mesma versão renova `confirmado_em`; versão inferior é ignorada sem alterar o banco. |
| `SincronizacaoDireitosService` | `GET /integracao/v1/produtos/{produto}/direitos` na subida (em outra thread), a cada 8 h e a cada 30 min enquanto a última rodada falhou. Nunca lança. |
| `CentralClient` / `FonteDaContaCentral` | Chamadas assinadas à Central (timeout de 5 s para conectar e 10 s para responder). Minha conta vem de `.../instancias/{idExterno}/minha-conta`; `idExterno` é o id da consultoria. `404` vira `CONTA_NAO_ENCONTRADA`; rede, 5xx, 401/403 ou corpo ilegível viram `502 CENTRAL_INDISPONIVEL`. `previa` passa a `false` e o aviso "Prévia" some sozinho. "Pagar" (`POST /minha-conta/cobrancas/{id}/pagar`, `CONTA_LER`) pede à Central o link do checkout (contrato 6.4, `POST .../instancias/{idExterno}/cobrancas/{cobrancaId}/link-de-pagamento`, corpo vazio e assinado) e só aceita `https` (sem usuário nem porta) de uma lista fechada de hosts, comparada exatamente: `www.mercadopago.com(.br)` e, desde 28/10/2026, os da InfinitePay `checkout.infinitepay.com.br` e `checkout.infinitepay.io` (os mesmos que a Central aceita, porque o provedor é escolhido lá; `FonteDaContaCentral.HOSTS_DE_CHECKOUT`, teste `FonteDaContaCentralTest`); Central `404` → 404, `409` → `COBRANCA_NAO_ABERTA`, `503` → `PAGAMENTO_INDISPONIVEL`, o resto → `502 CENTRAL_INDISPONIVEL`. Na prévia (fonte local) é sempre `503 PAGAMENTO_INDISPONIVEL`. A baixa é só da Central (conciliação), nunca do retorno do navegador. |
| `AcessoPorDireitos` | Regra de acesso (seção 4) e corte do teste encerrado (seção 4.1). |
| `TesteGratisNoCadastro` / `EntregadorDeTesteGratis` / `AlertaDeOperacao` | Teste grátis do cadastro de treinador: direitos v0 e pedido `TESTE_REGISTRAR` na mesma transação, entrega à Central com repetição e alerta de operação (seção 4.3). Migration `V157__saida_para_a_central.sql` (`central_saida`). |
| Migration `V026__integracao_central.sql` | `integracao_nonce`, `integracao_operacao` e `usuario_convite.criado_por` aceitando nulo (convite emitido pelo sistema). |

`FonteDaContaLocal` só existe com a integração desligada; `SeedContaDemoRunner` não semeia com ela ligada (senão gravaria
dado fictício ao lado do real).

## 2. Variáveis de ambiente

Só em variável de ambiente; segredos nunca no git. Os nomes estão em `.env.example` e em `docker-compose.yml`.

| Variável | Conteúdo |
|---|---|
| `TREINOS_INTEGRACAO_ATIVA` | `true` liga tudo. Ligada, a API **não sobe** com chave ou URL incompleta. |
| `TREINOS_INTEGRACAO_CHAVES_ENTRADA` | `id:segredoBase64[,id:segredoBase64]`: com que a Central assina para o Saraiva. |
| `TREINOS_INTEGRACAO_CHAVE_SAIDA_ID` / `_SEGREDO` | Com que o Saraiva assina para a Central. |
| `TREINOS_INTEGRACAO_CENTRAL_URL` | Base da Central (`https://...`), sem `/integracao`. Se houver prefixo (ex.: `/api`), ele entra aqui. |
| `TREINOS_INTEGRACAO_PRODUTO` | Código do produto na Central. Padrão `TREINOS`. |
| `TREINOS_INTEGRACAO_TOLERANCIA_HORAS` | Padrão 72. |
| `TREINOS_INTEGRACAO_BLOQUEIO_ATIVO` | Padrão `false` (seção 4). O corte do teste encerrado (seção 4.1) não depende dela. |

Gerar um segredo: `openssl rand -base64 48`.

## 3. Provisionamento (decisões do Gustavo, 13/10/2026)

- **Adoção pelo e-mail do administrador.** Se o e-mail já é de um administrador ativo de uma consultoria, a contratação
  adota essa consultoria (`administrador.situacao = VINCULADO`) e o `tenantId` devolvido é o id dela. Senão cria
  consultoria nova com o `slug` e o nome do pedido (`CONVIDADO`). Risco conhecido: **e-mail digitado errado na Central
  adota a consultoria errada**. Por isso uma consultoria já ligada a uma contratação recusa outra
  (`409 CONSULTORIA_JA_VINCULADA`). E-mail de aluno ou de usuário inativo: `422 ADMINISTRADOR_INVALIDO`. Slug já usado:
  `422 SLUG_EM_USO`. **O e-mail de quem existe em `usuario` é sempre um e-mail provado** (28/11): o cadastro público de
  treinador só cria a conta depois de o link enviado ao e-mail ser aberto (`cadastro_pendente`, V120), então a adoção não
  deixa ninguém tomar a consultoria de quem contrata depois. Contratar antes de confirmar cria a consultoria normalmente
  (convite do sistema); o pedido pendente, ao ser confirmado, não cria nada e orienta a usar o convite
  (`409 CADASTRO_CONVITE_DA_CONTRATACAO`). **Só o fundador é adotado** (29/11, `docs/planos/adocao-so-do-fundador.md`): fundador é o `TREINADOR` mais antigo da consultoria (`criado_em`, depois `id`); administrador que entrou por convite de equipe recebe `422 ADMINISTRADOR_INVALIDO` (depois do `409 CONSULTORIA_JA_VINCULADA`, que continua valendo primeiro), porque o convite de equipe não prova o e-mail. O contrato v1 e a versão não mudaram.
- **Primeiro acesso por link, também por e-mail.** Consultoria nova ganha um convite de administrador
  (válido 7 dias) que o app **também envia por e-mail** ao administrador (módulo `auth`, texto fixo só com o link, depois do
  commit do provisionamento), quando `TREINOS_EMAIL_HABILITADO` está ligado; o mesmo vale para o convite reemitido. Só a
  chamada que cria a consultoria envia: repetição idempotente e adoção (`VINCULADO`) não mandam nada. Falha do provedor não
  desfaz o provisionamento (só a classe do erro vai para o log) e a resposta para a Central não muda. O link (`{APP_URL}/convite-equipe#código`) vem **uma única vez**, na primeira resposta, em
  `administrador.convite` (campo aditivo; a Central ignora o que não conhece). Não é gravado em repouso e não volta numa
  repetição idempotente. Para ver de novo: `POST /integracao/v1/instancias/{tenantId}/convite-administrador` (contrato v1,
  seção 5.6, obrigatória para todo aplicativo): invalida o anterior e devolve um novo, enquanto o administrador não aceitou.
  `409 ADMINISTRADOR_JA_ATIVO` depois disso. Com o e-mail desligado, o link continua sendo entregue por quem opera a Central.
- **Idempotência.** `Idempotency-Key` igual ao `contratacaoId`; mesma chave com o mesmo corpo devolve `200` +
  `Idempotency-Replayed: true`; com outro corpo, `409`. Duas chamadas simultâneas: a perdedora refaz e cai no replay.
- A consultoria da demonstração local (com linha em `direitos_locais` vinda do seed antigo) responde
  `409 CONSULTORIA_JA_VINCULADA` se a Central tentar adotá-la com outra contratação: apague o banco de demonstração ou a
  linha de `direitos_locais` antes.

## 4. Bloqueio de acesso (opcional, desligado)

`liberado = acessoLiberado E (agora − confirmadoEm) ≤ tolerância`. Com `TREINOS_INTEGRACAO_BLOQUEIO_ATIVO=true`:

- login, renovação de sessão e aceite de convite recusam com `403 ACESSO_BLOQUEADO` e uma mensagem em português
  ("O acesso desta consultoria está suspenso..." ou "Não foi possível confirmar o plano...");
- a cada requisição autenticada a sessão deixa de valer na hora (`401`), então suspender na Central derruba quem já estava
  dentro.
- Consultoria **sem** linha em `direitos_locais` (não governada pela Central) nunca é bloqueada.
- A Central fora do ar não derruba o app: o acesso só cai quando passam 72 h sem confirmação. A confirmação vem do webhook
  ou da sincronização (8 h).
- Antes de ligar em produção: conferir que a sincronização funciona (log "Sincronização de direitos: N item(ns)...") e que
  `confirmado_em` está recente nas consultorias reais.
- No app: quem já está dentro leva `401`, o refresh volta `401/403` e a sessão é encerrada (`api/cliente.ts`, sem laço de renovação); na tela de entrar a mensagem do `403` aparece como erro do login. **Ainda não foi testado no navegador com o bloqueio ligado**: fazer isso (suspender uma consultoria de teste na Central e ver login e sessão aberta) antes de ligar em produção.
- `GET /integracao/v1/instancias/{tenantId}` informa `acessoEfetivo` mesmo com o bloqueio desligado, para a Central conciliar.

## 4.1. Teste encerrado (sempre ligado, 14/12/2026)

Teste de 7 dias dos treinadores: termina no dia 8 (para os três clientes em teste desde 14/12, bloqueio em 21/12/2026). A Central
publica `situacao = TRIAL` com `vigenteAte` (último dia válido, inclusive) e, ao bloquear, `situacao = BLOQUEADA` com
`motivoBloqueio = TESTE_ENCERRADO`. O app bloqueia **sozinho**, sem depender de a Central responder:

- **Regra** (`AcessoPorDireitos.avaliar`, antes da chave global): `TRIAL` **do plano `TESTE`** com `vigenteAte` anterior a hoje
  **em Brasília** (`America/Sao_Paulo`), ou `BLOQUEADA` com `motivoBloqueio = TESTE_ENCERRADO`. `TRIAL` de outro plano (criado pelo
  operador) não expira sozinho, mesmo vencido (contrato 6.7.1): fica liberado até a Central bloqueá-lo. Quem pediu a assinatura e não
  pagou já está num plano pago em `TRIAL`: o corte dele vem da Central (`BLOQUEADA` + `TESTE_ENCERRADO`, por webhook ou sincronização). Vale com `TREINOS_INTEGRACAO_BLOQUEIO_ATIVO=false`
  (a chave não muda nem precisa ser ligada), sem a tolerância de 72 h e sem olhar o `confirmadoEm`. `TRIAL` sem `vigenteAte` ou no
  último dia libera. O resto da seção 4 continua só com a chave. Com isso a linha de `direitos_locais` é lida a cada requisição
  autenticada (uma consulta pela chave primária), mesmo com a chave desligada; `acessoEfetivo` também enxerga o corte.
- **Uma decisão só** (`AcessoPorDireitos.decidir(Usuario)`): usada pelo login, pela renovação e pelo aceite de convite
  (`AuthService.liberarAcesso`) e por toda requisição (`JwtAuthenticationFilter`).
- **Quem fica fora:** equipe e alunos. A sessão aberta cai na hora (`401`); login e refresh dão `403 ACESSO_BLOQUEADO`.
  Mensagens: equipe "O período de teste desta consultoria terminou. Fale com o administrador da consultoria."; aluno "O acesso do
  seu treinador está suspenso. Fale com ele." (o aluno recebe esse texto em **todo** bloqueio da consultoria, sem falar de cobrança).
- **Exceção do Administrador:** treinador ativo, não técnico, com perfil ativo que tem `CONTA_LER` (acesso total ou a permissão; nos
  perfis padrão, só o Administrador; `IntegracaoRepositorio.podeVerConta`, JDBC porque o login roda sem consultoria no contexto),
  bloqueado **só** por `TESTE_ENCERRADO`, entra (login, refresh, logout) e usa uma lista fechada: `GET /eu`, `POST /auth/refresh`,
  `POST /auth/logout`, `GET /termos` e `POST /termos/aceite` (o administrador aceita os termos pendentes) e tudo sob `/minha-conta`
  e `/minha-conta/**` (as rotas de assinatura que vierem também ficam ali). Qualquer
  outra rota dá `403 ACESSO_BLOQUEADO` (`security/AcessoSoAssinaturaInterceptor`, primeiro da fila de interceptores; o filtro marca a
  sessão com a autoridade interna `SO_ASSINATURA`, nunca vinda do token). As permissões do perfil continuam valendo dentro da lista.
  A sessão de suporte da Central não muda (contrato 5.4: instância bloqueada aceita suporte).
- **Contrato do estado de bloqueio** (para o app mostrar a tela de bloqueio):
  - `GET /eu` do Administrador nesse estado traz `"bloqueio": {"motivo": "TESTE_ENCERRADO"}`; fora dele o campo não vem.
  - Os `403 ACESSO_BLOQUEADO` do teste encerrado (rota fora da lista, login e refresh de equipe e aluno) trazem o código em
    `fieldErrors[0].field = "TESTE_ENCERRADO"` (o corpo de erro da biblioteca não tem campo extra; mesmo padrão do
    `LIMITE_DO_PLANO`), com a mensagem também em `fieldErrors[0].message`. Os demais `403 ACESSO_BLOQUEADO` (chave global) seguem
    sem `fieldErrors`.
- **Linha local de teste sem contratação** (V156, número provisório): `direitos_locais.contratacao_id` é anulável, para gravar o
  `TRIAL` aqui antes de a Central contratar. O provisionamento (adoção do fundador) e o `PUT .../direitos` (e a sincronização)
  **assumem** a linha: sem `409 CONSULTORIA_JA_VINCULADA`/`IDEMPOTENCY_KEY_CONFLITO` e gravando a da Central qualquer que seja a
  versão local (`ContaLocalRepositorio.aplicarSeMaisNova`). Depois de assumida, vale a regra de sempre (outra contratação = 409).
  A adoção é **atômica**: o próprio `UPDATE` do upsert só grava se a linha está sem contratação ou é a mesma contratação, então duas
  contratações disputando a linha (ou uma versão maior de outra contratação) não se sobrepõem. Depois do upsert o provisionamento relê a
  linha e responde `409 CONSULTORIA_JA_VINCULADA` se o vínculo não for o da contratação recebida; o webhook e a sincronização só renovam o
  `confirmado_em` se a linha ficou vinculada à contratação do pedido.
- Testes: `AcessoPorDireitosTest` (corte em 21/12/2026, último dia pelo dia de Brasília, chave desligada sem efeito fora do teste, TRIAL de
  outro plano liberado), `TesteEncerradoIntegrationTest` (chave desligada: Administrador só na lista e nos termos, equipe e aluno recusados,
  coluna anulável) e `IntegracaoCentralIntegrationTest` (`linhaLocalDeTesteSemContratacaoEAssumidaPeloPutEPelaAdocao`,
  `sincronizacaoAdotaALinhaSemContratacaoEDepoisSoAMesmaContratacaoGrava`).

## 4.2. Assinatura pelo app (contrato 6.7, 14/12/2026)

O Administrador escolhe o plano e assina no fim do teste; o pagamento segue pelas rotas de cobrança que já existem
(`POST /minha-conta/cobrancas/{id}/asaas/pix`, `/pagar`, `GET .../situacao`). Tudo sob `/minha-conta`, então vale no teste
encerrado (seção 4.1) e a escrita fica barrada na sessão de suporte (seção 5.3; o `GET /minha-conta/planos` é leitura e passa,
como o `GET /minha-conta`). Sem a integração (fonte local) as duas respondem `503 PAGAMENTO_INDISPONIVEL`.

**Entrada no app** (`conta/ContaController`, `ContaService`, DTOs em `conta/AssinaturaDto`; ambas `CONTA_LER`, a mesma regra do
"Pagar" e do Pix; não há regra de fundador: qualquer membro com `CONTA_LER`, nos perfis padrão só o Administrador, assina):

- `GET /minha-conta/planos` → `200 [{codigo, nome, baseMensal, baseAnual|null, valorPorAluno, limiteAlunos|null,
  limiteEquipe|null, funcionalidades[]}]`, a lista da Central como veio (valores `BigDecimal`, sem arredondar; nenhum preço no
  código). Central fora, 5xx, 401/403 ou corpo ilegível → `502 CENTRAL_INDISPONIVEL`.
- `POST /minha-conta/assinatura` com o cabeçalho `Idempotency-Key` (o cliente gera; ASCII visível, 1 a 100 caracteres; a mesma
  em toda repetição do mesmo pedido; ausente ou fora do formato → `400 IDEMPOTENCY_KEY_INVALIDA`, sem chamar a Central) e corpo
  `{planoCodigo, periodicidade, documento?, aceiteTermos}` (`aceiteTermos` tem de ser `true`, senão `400 DADOS_INVALIDOS`).
  Responde `200 {cobrancaId, valor, vencimento, descricao}` tanto para a assinatura nova (Central `201`) quanto para a repetição
  (Central `200`, mesma resposta). A instância é a consultoria da sessão, nunca do corpo. Auditoria `ASSINATURA_SOLICITADA`
  (entidade `CONTA`, resumo fixo "Pediu a assinatura de um plano pelo app.") depois de cada resposta de sucesso da Central.
- Erros: os de regra da Central voltam com o **mesmo** status e código e uma mensagem própria do app (nunca a da Central):
  `422 PLANO_NAO_ASSINAVEL`, `ANUAL_INDISPONIVEL`, `PERIODICIDADE_INDISPONIVEL`, `DOCUMENTO_OBRIGATORIO` ("Informe o CPF ou CNPJ."),
  `DOCUMENTO_INVALIDO`, `DOCUMENTO_DIVERGENTE`; `409 IDEMPOTENCY_KEY_CONFLITO`, `ASSINATURA_PENDENTE` ("Você já tem uma assinatura
  aguardando pagamento."), `CONTRATACAO_NAO_EM_TESTE`, `TROCA_IMEDIATA_PENDENTE`, `PERIODO_JA_COBRADO`, `DOCUMENTO_EM_USO` (textos em
  `FonteDaContaCentral.MENSAGENS_DA_ASSINATURA`). Central `400` → `400 DADOS_INVALIDOS`; `404` → `404 CONTA_NAO_ENCONTRADA`; `503` →
  `503 PAGAMENTO_INDISPONIVEL`; rede, 5xx, 401/403, código fora da lista ou corpo ilegível → `502 CENTRAL_INDISPONIVEL`.
- O documento (CPF/CNPJ) só vai no corpo para a Central: nunca em log (só status e código), auditoria, mensagem de erro nem
  `toString` dos DTOs.

**Saída para a Central** (`FonteDaContaCentral.planos`/`assinar`, `CentralClient.postJson(caminho, corpo, idempotencyKey)`):

- `GET /integracao/v1/produtos/{produto}/planos`, corpo vazio, assinado.
- `POST /integracao/v1/produtos/{produto}/instancias/{idExterno}/assinatura` (`idExterno` = id da consultoria da sessão), corpo
  `{planoCodigo, periodicidade, documento (só se informado), termosVersao}` com `termosVersao = Termos.VERSAO` (a versão vigente
  dos termos do app) e a `Idempotency-Key` do cliente repassada sem mudança. A chave não entra no HMAC (contrato 2.3); horário e
  nonce saem novos a cada envio, também na repetição.

`GET /minha-conta` já traz o que a tela precisa: `contratacao.situacaoComercial` (`TRIAL`, `BLOQUEADA`...), `vigenteAte` (último
dia do teste) e `planoNome`, preenchidos pela Central; o motivo do bloqueio está em `GET /eu` (`bloqueio.motivo`). Nada mudou no DTO.
**Quem assina:** só o administrador (perfil de acesso total, `PermissoesDoUsuario.administrador`). `GET /minha-conta/planos` e o resto de
`/minha-conta/**` seguem por `CONTA_LER`, mas `POST /minha-conta/assinatura` responde `403 PERMISSAO_NEGADA` com texto próprio do app (nunca
o da Central) a quem tem só `CONTA_LER`; o app já só oferece o botão a quem tem `acessoTotal` (`dominio/assinatura.acessoAoAssinar`). A
`Idempotency-Key` entra no CORS (`SecurityConfig`, `allowedHeaders`) para o app web enviá-la. No app, a chave da tentativa é mantida quando
o resultado é incerto (sem resposta, 502/503 ou outro 5xx) e trocada nas respostas 4xx.
Testes: `AssinaturaPeloAppIntegrationTest` (Central de mentira com HMAC; inclui o perfil só com `CONTA_LER`) e `SuporteDaCentralIntegrationTest` (escrita barrada).

## 4.3. Teste grátis no cadastro (contrato 6.8, 15/12/2026)

O cadastro de treinador (confirmação do e-mail, `CadastroTreinadorService.confirmar`) abre o teste de 7 dias **pelo próprio app**: não há
contratação pelo operador nem `POST /instancias`. Só age com `TREINOS_INTEGRACAO_ATIVA=true` (sem Central ninguém adotaria a linha nem
venderia o plano, e o corte do teste trancaria o administrador); com ela desligada o cadastro é o de antes. O cadastro em produção segue
fechado por `TREINOS_CADASTRO_ABERTO=false`: nada disto foi ligado.

- **Dados de cobrança no pedido (6.8 estendido, V158):** `POST /auth/cadastro-treinador` leva também `whatsapp`, `tipoPessoa` (`PF`|`PJ`),
  `documento`, `nomeCobranca` (obrigatório desde 15/12: nome completo em PF, razão social em PJ; o `nome`, "Seu nome", segue como contato principal), `cep`, `logradouro`, `numero`,
  `complemento` (opcional), `bairro`, `cidade` e `uf`, com os tamanhos da Central. Campo obrigatório ausente ou fora do formato (WhatsApp e
  CEP pelo `Formatos`, UF entre as 27, CPF ou CNPJ, numérico ou alfanumérico, com dígito verificador e conforme o tipo: "Para pessoa
  física, informe o CPF." e o contrário) = `400 DADOS_INVALIDOS` com a mensagem fixa no `fieldErrors[].field` do campo, sem o valor e sem
  gravar nada (`CobrancaDoCadastroValida`); formato não revela conta, então o 202 de sempre continua igual para e-mail novo e existente. Os
  dados vão normalizados (WhatsApp `(45) 99999-8888`, documento só com letras e dígitos em maiúsculas, CEP `85800-000`, UF maiúscula) em
  `cadastro_pendente.dados_cobranca` (JSON, apagado com o pedido na confirmação ou pela limpeza) e, na confirmação, para o corpo do 6.8;
  pedido gravado antes da V158 (coluna nula) vai sem eles. Nunca em log nem em `toString`.
- **CEP do cadastro sem login:** `POST /publico/cadastro-treinador/cep {cep}` → `{logradouro, bairro, cidade, uf}` (`CepDoCadastroController`,
  o mesmo `CepService`, cache e erros da busca logada: 400 `CEP_INVALIDO`, 404 `CEP_NAO_ENCONTRADO`, 503 `CEP_INDISPONIVEL`), limite por
  IP `LimiteTentativas.cepConsulta` (429 com `Retry-After`) e 404 com o cadastro fechado.

- **Na mesma transação da consultoria** (`integracao/TesteGratisNoCadastro`, V157): (1) `direitos_locais` v0 (`TRIAL`, plano `TESTE`,
  `vigente_ate` = dia de São Paulo do cadastro + 6, `contratacao_id` nulo, `alunos_ativos` 10 e `membros_equipe` 10, as três
  funcionalidades) e (2) uma linha `TESTE_REGISTRAR` em `central_saida` com o corpo do 6.8 congelado (`idExterno` = id da consultoria,
  `adminNome`, `adminEmail`, `nomeInstancia`, `slugInstancia`, `cadastradoEm`, `termosVersao`, `termosAceitosEm` e os dados de cobrança acima, o
  `complemento` só quando veio) e nada além. Se um dos dois
  falha, a conta não nasce. O teste local vale com a Central fora do ar e vence sozinho no dia 8 (seção 4.1).
- **Limite de 10 alunos**: já é o mecanismo de direitos (`PlanoDaConsultoria`, `TREINOS_PLANO_APLICAR`, padrão ligado): o 11º aluno ativo dá
  `409 LIMITE_DO_PLANO` ("Seu plano permite até 10 alunos ativos."); a versão 1 da Central traz o mesmo limite e o substitui.
- **Entrega** (`EntregadorDeTesteGratis`, a cada 15 s, só com a integração ligada; `TREINOS_INTEGRACAO_SAIDA_AGENDADA=false` só em teste):
  reserva até 10 pedidos vencidos de uma vez (`for update skip locked`, reserva de 5 min, mais que uma rodada: no blue-green duas APIs rodam o entregador; todo desfecho só vale para pedido ainda `PENDENTE`, então a resposta tardia de quem perdeu a reserva não desfaz um pedido já encerrado nem repete o alerta) e faz o
  `POST /integracao/v1/produtos/{produto}/testes` fora de transação, assinado, com `Idempotency-Key` = id da consultoria, igual em toda
  repetição (horário e nonce novos).

  | Resposta | O que o app faz |
  |---|---|
  | `201` / `200` | Adota o `contratacaoId` na linha local, atômico e só se ela ainda não tem vínculo (`ContaLocalRepositorio.adotarContratacaoDoTeste`; o PUT e a sincronização que chegaram antes já adotaram: vale a mesma contratação, outra = falha terminal `CONTRATACAO_DIVERGENTE` com alerta). Com `testeJaUsado`, grava junto o `vigenteAte` de ontem que a Central informou e marca `direitos_locais.teste_ja_usado` (V158; também quando o vínculo já tinha chegado pelo PUT): o `TRIAL` do plano `TESTE` já está vencido, o administrador cai na tela de assinatura (seção 4.1) e o `GET /eu` traz `bloqueio: {motivo: "TESTE_ENCERRADO", testeJaUsado: true}` para o app mostrar "Você já usou seu teste grátis" (no fim normal do teste, `testeJaUsado: false`). Marca `ENTREGUE` e apaga o corpo. 2xx sem `contratacaoId` válido: não adota e repete (`RESPOSTA_INVALIDA`). |
  | 5xx, `503 TESTE_INDISPONIVEL`, `401`, 408, 429, timeout, rede | Repete com a mesma chave e o mesmo corpo, esperando 1, 5, 15 e depois 60 min; na 172ª tentativa (pouco mais de 7 dias; a Central aceita `cadastradoEm` antigo) é falha terminal `ENTREGA_ESGOTADA`. Falha nossa (banco, JSON) também conta a tentativa e respeita o teto. |
  | `422 SLUG_EM_USO` | Repete já com o `slugInstancia` trocado por `<slug>-2`, `-3`, `-4` e `-5` (sempre a partir do slug original; decisão da Coordenação, 14/12/2026). Só o slug enviado à Central muda: o endereço local da consultoria não. Passado do `-5`, falha terminal. |
  | os demais 4xx (`IDEMPOTENCY_KEY_CONFLITO`, `CONSULTORIA_JA_VINCULADA`, `PRODUTO_SEM_TESTE`, `TERMOS_ACEITOS_EM_INVALIDO`, `CADASTRO_FORA_DA_JANELA`, `DADOS_INVALIDOS`, 403, 404) | Falha terminal na hora, sem repetir. |

- **Falha terminal** = linha `FALHOU` com o código curto em `ultimo_codigo` (nunca texto da Central; o corpo, que leva nome e e-mail, é apagado) e
  **alerta de operação** (`AlertaDeOperacao`): log ERROR `ALERTA_OPERACAO tipo= codigo= consultoria=` (só o id da consultoria), contador
  `treinos_alerta_operacao_total{tipo,codigo}` e um 5xx no relatório de erros da Central (tela "Logs" dela). Consultar:
  `select consultoria_id, ultimo_codigo from central_saida where situacao = 'FALHOU'`. A consultoria **continua existindo** aqui, com o teste
  local valendo até o dia 8 e sem vínculo: no contrato a consultoria nunca fica órfã em silêncio, e quem opera corrige o vínculo ou a Central
  cria a contratação à mão. **Conflito em aberto com o 6.8 no caso `SLUG_EM_USO` esgotado:** o contrato manda não criar nada pela metade e mostrar "Tente com outro
  nome da consultoria", mas o registro é assíncrono (a pessoa já está dentro): hoje fica só o alerta; a decisão é da Coordenação
  (`docs/planos/assinatura-e-teste-encerrado-app.md`, T5b).
- **Termos**: o cadastro de hoje não tem passo de aceite (o aceite dos termos é depois do login). `termosVersao` é `Termos.VERSAO` e
  `termosAceitosEm` é o instante do cadastro (um só ponto para trocar: `TesteGratisNoCadastro.termosAceitosEm`). **Decisão aberta antes de
  abrir o cadastro em produção**: pôr o aceite no cadastro ou informar a Central de que o campo é o do cadastro.
- Testes: `TesteGratisNoCadastroIntegrationTest` (Central de mentira com HMAC: v0 e pedido, atomicidade, 201, 200 de repetição, 503 e 401
  com a mesma chave e nonce novo, `testeJaUsado`, adoção anterior pelo PUT, `SLUG_EM_USO` com sufixo e esgotado, 4xx terminais, tentativas
  esgotadas, reserva vencida que volta à fila, resposta tardia que não regrava pedido encerrado, falha nossa contada, limite de 10 alunos, corpo
  estendido em PF e PJ, pedido antigo sem os dados, `testeJaUsado` no `/eu`), a asserção "sem integração, sem linha" em `CadastroComConfirmacaoIntegrationTest`,
  `CadastroComDadosDeCobrancaIntegrationTest` (campos ausentes, documento, formatos, opcionais, apagados na confirmação), `CepDoCadastroIntegrationTest`
  (sem login, só os quatro campos, erros, limite por IP) e o fechado em `CadastroFechadoIntegrationTest`.

## 5. Como ligar (lado da Central e deste app)

1. **Central: cadastrar o produto** `TREINOS` com `url_base_integracao` = URL que a Central alcança. Na VPS é a **interna**,
   pela rede Docker `plataforma`: `http://consultoria-api:8080` (sem `/api`, sem passar pelo Caddy; a Central não valida a URL).
   Fora da VPS, a pública (ex.: `https://treinos.exemplo.com.br/api`). A Central assina só o caminho que vem **depois**
   dessa base, e o Caddy tira o `/api`: os dois lados enxergam `/integracao/v1/...`.
2. **Chave de entrada (Central → Saraiva).** A Central usa **uma chave de saída global**, a mesma para todos os produtos.
   Então `TREINOS_INTEGRACAO_CHAVES_ENTRADA` do Saraiva tem de ser `id:segredo` **idêntico** ao que o Servirea já usa para
   validar a Central (peça ao operador da Central o par; não crie um novo, senão a Central não consegue assinar).
3. **Chave de saída (Saraiva → Central).** Gerar `id` + segredo novos e cadastrar na Central como chave de entrada
   do produto no formato `id:segredoBase64:TREINOS`. O terceiro campo é obrigatório: a Central não sobe com uma entrada
   de dois campos, e o produto vem sempre da configuração dela, nunca do pedido.
   **Na VPS não se faz nada à mão** (2 e 3): `deploy/apps/consultoria/ligar-integracao.sh`, do `central-api-back`, copia a
   chave da Central para o `consultoria.env`, gera a chave `treinos`, grava `treinos:<segredo>:TREINOS` no `central.env`
   e liga `TREINOS_INTEGRACAO_ATIVA=true`, sem que ninguém veja ou digite as chaves (`deploy/README.md`, seção 12).
4. A Central precisa **alcançar** a API do Saraiva (HTTPS público ou rede privada) e o Saraiva precisa alcançar a Central
   (na VPS: `http://central-api:8081`, sem prefixo, pela rede `plataforma`).
5. Definir as variáveis da seção 2 e `TREINOS_INTEGRACAO_ATIVA=true`. Recriar a API (`deploy/recriar.sh`). No log aparece
   "Sincronização de direitos: ...".
6. Testar: `GET /integracao/v1/saude` assinado; provisionar uma contratação de teste na Central e abrir o link do convite.
7. Códigos de `limites` e `funcionalidades` a cadastrar no produto na Central: `GET /integracao/v1/recursos` os lista
   (a tela "Recursos do app" da Central importa de `GET /produtos/{id}/recursos-do-app`). Lista final:

   | Tipo | Código | O que bloqueia no app |
   |---|---|---|
   | limite | `alunos_ativos` | cadastrar aluno, reativar aluno |
   | limite | `membros_equipe` | convidar membro, reativar membro (conta membros ativos + convites pendentes) |
   | funcionalidade | `MOBILIDADE` | planos de mobilidade e modelos do tipo mobilidade |
   | funcionalidade | `EQUIPE` | convidar e gerenciar membros além do administrador, criar e duplicar perfil |
   | funcionalidade | `PDF` | só some o botão no app (o PDF é gerado no aparelho; não há rota para barrar) |

   `CHECKIN` saiu do catálogo: o app não tem tela nem rota de check-in, e todo código que fica precisa corresponder a algo
   que o app consiga barrar. Os limites e as funcionalidades só passam a valer com a chave `TREINOS_PLANO_APLICAR=true`
   (seção 5.1); até lá `aplicado=false` e o consumo só informa.

## 5.1. Aplicação do plano (`TREINOS_PLANO_APLICAR`)

Desligada por padrão. Ligada, a API lê `direitos_locais` **do banco a cada operação** (nunca do token) e bloqueia só o que é
novo; nada é apagado nem desativado quando o plano cai.

- Sem linha em `direitos_locais` (integração desligada, local, demonstração): nada é barrado.
- Limite ausente: sem limite (nunca zero). `alunos_ativos` e `membros_equipe` bloqueiam quando `usado >= limite`, com a
  consultoria travada na contagem (duas criações ao mesmo tempo não passam do limite).
- Acima do limite: `409 LIMITE_DO_PLANO`, recurso em `fieldErrors[0].field` (`alunos_ativos` ou `membros_equipe`) e mensagem
  sem nome nem dado de pessoa.
- Funcionalidade desligada: `403 FUNCIONALIDADE_FORA_DO_PLANO`, código em `fieldErrors[0].field`. Vale para escrita (POST/PUT/
  PATCH) das rotas de mobilidade e de convite e perfil de equipe; leitura e exclusão nunca são barradas. Lista com maiúsculas
  ou minúsculas é aceita (`mobilidade` = `MOBILIDADE`). A lista é lida como "intersecção com o catálogo": código desconhecido não libera nada.
- Replicar pasta e aplicar pacote **pulam** a mobilidade quando a funcionalidade está fora do plano (não dão 403).
- `GET /eu` devolve `funcionalidadesDoPlano` (todas, se a chave está desligada ou não há linha); o app esconde botões, abas e a busca
  global com isso, e mostra "Disponível em outro plano". Quem tem `CONTA_LER` vê o atalho para "Minha conta" nos avisos de 409/403.
  A API continua sendo quem barra.
- Importação de alunos em lote não existe; o lote só desativa. Convites criados pelo provisionamento da Central contam em `membros_equipe`.
- Testes: `PlanoAplicadoIntegrationTest` (chave ligada) e `PlanoDesligadoIntegrationTest`.

## 5.2. Consumo da instância (`GET /integracao/v1/instancias/{tenantId}/consumo`)

Tela "Consumo da instância" da Central (`central-api-back/docs/consumo-instancias.md`; mesmo formato do Servirea). Mesma
autenticação das outras rotas (HMAC, nonce e `PERM_INTEGRACAO`), sem parâmetros além do `tenantId` (id da consultoria). Só
contagens, nada de dado pessoal; não altera nada. Uma leitura só (`REPEATABLE_READ`), com a consultoria do caminho no
`TenantContext` antes de abrir a sessão; as contagens nativas filtram `consultoria_id` explicitamente.

```json
{
  "versaoContrato": 1,
  "tenantId": "<id da consultoria>",
  "contratacaoId": "<contratacao_id de direitos_locais>",
  "consumo": {
    "planoNome": "Plano Fictício", "versaoDireitos": 3,
    "direitosConfirmadosEm": "2026-12-04T12:00:00Z", "consultadoEm": "2026-12-04T12:05:00Z",
    "itens": [
      {"codigo": "alunos_ativos", "nome": "Alunos ativos", "usado": 2, "reservado": 0, "limite": 5, "disponivel": 3,
       "estado": "DISPONIVEL", "unidade": "unidade", "pendentes": 0, "competencia": null},
      {"codigo": "membros_equipe", "nome": "Membros da equipe", "usado": 1, "reservado": 0, "limite": 1, "disponivel": 0,
       "estado": "ATINGIDO", "unidade": "unidade", "pendentes": 0, "competencia": null},
      {"codigo": "armazenamento_mb", "nome": "Fotos de atualização e anamnese (parcial)", "usado": 4000, "reservado": 0,
       "limite": null, "disponivel": null, "estado": "SEM_LIMITE_CONFIGURADO", "unidade": "bytes", "pendentes": 0,
       "competencia": null}
    ]
  },
  "funcionalidades": ["PDF", "MOBILIDADE"]
}
```

> **Armazenamento é parcial (★ 04/12/2026):** `armazenamento_mb` soma só as fotos de atualização e de anamnese ligadas e não removidas. Não entram vídeos/mídia de treino concluído (`sessao_midia`), foto de perfil, uploads ainda sem pergunta nem fotos removidas na fila de limpeza. Por isso o nome diz "(parcial)" e o item não serve para medição nem faturamento. Completar a soma é decisão do Gustavo.

- Exemplo completo (o mesmo que a Central usa no teste dela): `api/src/test/resources/integracao/consumo-exemplo.json`.
- `usado`, `reservado` e `pendentes` são sempre números (`reservado` e `pendentes` são 0: não há reserva nem foto sem
  tamanho); `limite` e `disponivel` podem ser nulos (limite ausente = `SEM_LIMITE_CONFIGURADO`, nunca zero).
  `disponivel = max(0, limite - usado)`; `estado` pela regra do Servirea (`conta/EstadoDoConsumo`: `EXCEDIDO`, `ATINGIDO`,
  `ATENCAO` a partir de 80% arredondado para cima, `DISPONIVEL`). `competencia` é nula (nenhum item é mensal).
- `alunos_ativos` e `membros_equipe`: as mesmas contagens do `GET /instancias/{tenantId}` (`IntegracaoRepositorio`) contra os
  limites de `direitos_locais`.
- `armazenamento_mb` (código que a Central já usa; valor em **bytes**, a tela converte para MB): soma do `tamanho` das fotos de
  atualização e de anamnese ligadas a uma resposta e não removidas (`atualizacao_foto`, todas gravam o tamanho desde a V007).
  Sem limite no plano: o app não barra armazenamento. Não entram a mídia do treino concluído (`sessao_midia`) nem as imagens
  guardadas no banco (perfil, mural, vitrine, exercício).
- `funcionalidades`: as de `direitos_locais` em maiúsculas, só as do catálogo (`RecursosDoApp`), sem repetição.
- Erros: `404 INSTANCIA_NAO_ENCONTRADA` (consultoria desconhecida ou sem linha em `direitos_locais`); os `401` do filtro HMAC;
  `503 INTEGRACAO_NAO_CONFIGURADA` com a integração desligada.
- Testes: `IntegracaoCentralIntegrationTest` (`consumo*`: JSON igual ao exemplo, outra consultoria não vaza, 404 e 401).

## 5.3. Suporte e relatório de erros (10/12/2026)

Plano: `docs/planos/suporte-e-erros-10-12.md`.

**Código de suporte** (contrato v1, 5.4): `POST /integracao/v1/instancias/{tenantId}/suporte`, mesma autenticação das outras rotas
(HMAC, nonce, `PERM_INTEGRACAO`). Corpo `{operador:{id,nome,email},motivo}` (nome até 120, e-mail válido até 254, motivo até 500;
fora disso `400 DADOS_INVALIDOS`). Resposta `201 {codigo,urlAcesso,expiraEm}` com `Cache-Control: no-store`; `urlAcesso` =
`${APP_URL}/suporte#codigo=...` (fragmento: o código não vai ao servidor nem ao Referer). Consultoria desconhecida ou sem
`direitos_locais`: `404 INSTANCIA_NAO_ENCONTRADA`. Instância bloqueada aceita suporte.
- Tabela `suporte_codigo` (V149): só o SHA-256 do código, operador (nome, e-mail, id), motivo, `expira_em` (2 min), `usado_em`
  (uso único, consumido num `UPDATE ... RETURNING`) e `encerrado_em`. Retenção junto com a da auditoria (`Auditoria.limparAntigos`,
  03:20): sai o código nunca trocado depois de vencer e a sessão de mais de um ano que nenhum evento cita mais.
- Troca pública `POST /auth/suporte/trocar {codigo}` (limite por IP `treinos.limites.suporte-ip`, padrão 20 na janela de 10 min do `LimiteTentativas`; inválido, usado ou
  vencido = o mesmo 404): devolve o `LoginResponse` com o JWT de suporte da biblioteca `plataforma` (`emitirSuporte`): 30 min,
  **sem refresh nem cookie**; operador e motivo não vão ao token (claims fixos `central`/`ver suporte_codigo`). A sessão vale enquanto `usado_em + 30 min` não passou e `encerrado_em` é nulo (conferido a cada
  requisição). `POST /auth/suporte/sair` encerra.
- **Acesso do dono** (decisão de 10/12: "Precisa alterar também"; contrato: o app audita entrada e ações com o operador e o
  motivo): a primeira troca cria, uma vez só por consultoria, o usuário técnico **"Suporte da Central"** (`usuario.tecnico`, V149;
  índice parcial `ux_usuario_tecnico`: busca e, se não houver, `insert ... on conflict do nothing`), `TREINADOR` com o perfil
  Administrador, sem senha (o CHECK `ck_usuario_tecnico` impede), e-mail `suporte+<uuid novo>@central.invalid` (não colide). O sujeito do JWT continua o id da sessão
  (`suporte_codigo.id`); o filtro resolve no banco, a cada requisição, a sessão e o usuário técnico: o principal tem `usuarioId` =
  técnico, `suporteId` = sessão e as permissões do perfil Administrador (as do dono; as chaves de funcionalidade valem como para
  ele). Escrita que o suporte não faz dá 403 na cadeia de segurança (`SessaoDeSuporte.barrada`, regra `anyRequest` do
  `SecurityConfig`; caminho casado como o Spring MVC, decodificado, pelo `PathPatternRequestMatcher`): `/auth/**` (menos o
  `/auth/suporte/sair`), `/eu/**`, `/termos/**`, `/minha-conta/**` (fatura da Central), `/usuarios/**` e `/perfis/**` (convite, membro,
  perfil: senão o operador criaria um Administrador permanente para si) em `CONTA_E_EQUIPE`; e, até o Gustavo decidir, a lista
  `SENSIVEIS`: formas de recebimento, Overtraining Pay, recebimento online, Kiwify, conexão do WhatsApp, `PUT /alunos/{id}/acesso`,
  `PUT /alunos/{id}/acesso/email`, `POST /alunos/{id}/convite`, `POST /alunos/lote/convites` e `POST /alunos/lote/acesso/liberar`. O
  acesso automático pelo e-mail (`AcessoAutomaticoDoAluno.liberarPeloEmail`) também não roda em suporte: cadastro, edição do e-mail e
  importações salvam o aluno sem acesso, sem erro. Nunca vê
  outra consultoria (o `TenantContext` vem do código). O `GET /eu` traz o usuário técnico como "Suporte — operador", o perfil
  Administrador e `suporte {operadorNome, expiraEm}`.
- O usuário técnico não aparece nem conta: equipe, responsáveis, pessoas da auditoria, contagem do perfil, administradores ativos,
  limite de membros (`PlanoDaConsultoria.membrosDaEquipe` e a conciliação `IntegracaoRepositorio.membrosDaEquipe`), números, push,
  importação e fundador do provisionamento o deixam de fora (`UsuarioRepository` com `tecnico = false`); `buscarTodosPorEmail`
  também (login, código por e-mail, redefinição, escolha de conta); o token comum nunca o autentica e a equipe dá 404 ao alterá-lo.
  Responsável nunca é o técnico: os validadores de aluno, agenda, interessado, filtro de membros e o push do financeiro o recusam,
  e aluno criado em suporte (cadastro ou planilha completa) vai ao primeiro treinador ativo (`UsuarioRepository.responsavelDosNovos`). "Criado por"/"publicado por" das ações em suporte
  mostram "Suporte da Central".
- Auditoria: `SUPORTE_INICIADO`, `SUPORTE_ENCERRADO` e **toda ação** feita na sessão saem com `usuario_id` = técnico e
  `auditoria.suporte_id` (`AuditoriaGravacao` lê a sessão do contexto de segurança; índice parcial `ix_auditoria_suporte`); a lista
  mostra "Suporte — operador (e-mail)" e, na entrada, o motivo (lido da `suporte_codigo`, nunca no log). Além disso, toda escrita da
  sessão que chega ao MVC grava `SUPORTE_ESCRITA` ("POST /alunos/{id} → 200": método, rota pelo modelo e status; sem corpo, query
  nem ids) em transação própria depois da resposta (`AuditoriaDaEscritaDoSuporte`); a recusada na cadeia de segurança não grava.
- App web: `/suporte#codigo=` troca o código uma vez, limpa o endereço e abre o treinador com a faixa "Modo suporte — operador";
  "Sair do suporte" chama o `/auth/suporte/sair`. Nada da sessão fica no aparelho; recarregar a página encerra.

**Relatório de erros** (contrato v1, 6.2): `RelatorioDeErros` (só com `TREINOS_INTEGRACAO_ATIVA=true`) junta as respostas **5xx**
(nunca 4xx) capturadas por `CapturaDeErrosDeServidor` (interceptor do Spring MVC) numa fila de no máximo 1000; a cada 60 s envia
lotes de 100 por `POST /integracao/v1/produtos/{produto}/erros`, assinado pelo `CentralClient`. Vai só id, hora, consultoria,
usuário (id), método, rota pelo **modelo** (`/alunos/{id}`), status, o código da `ApiException` (sem a mensagem, que pode repetir
texto de provedor) ou só o tipo da exceção inesperada, e o `requestId`: nada de corpo, query, e-mail ou texto livre. Fila cheia descarta; falha no envio só registra WARN e
descarta o lote (não volta para a fila nem vira erro novo). Erro dentro dos filtros de segurança (antes do MVC) não é capturado.

, público fora de TREINADOR, ALUNO e TODOS, tamanho acima do contrato (120, 280, 8000) ou `expiraEm` não posterior a `publicarEm` é descartado inteiro. O texto nunca vai a log (só a contagem de descartados).
- **Quem vê:** na leitura, pelo relógio da API: vivo, `publicar_em` já passou, `expira_em` não passou e o público é o do usuário (ou TODOS). A leitura (`comunicado_leitura`) é por usuário e sobrevive entre uma busca e outra, porque o `id` é o da Central.
- **Retenção:** comunicado encerrado há mais de 90 dias sai (com as leituras), na rotina diária das 03:55.
- **Testes:** `ComunicadosDaCentralIntegrationTest` (Central de mentira), `ComunicadoDaCentralTest`, `NotificacoesIntegrationTest`.

## 6. Produção na VPS (Fase 6)

O consultoria-app roda em `https://overtraining.app` (API em `/api`) a partir de imagens do GHCR; o compose, o proxy
e o `atualizar.sh` estão em `central-api-back/deploy` (`apps/consultoria/`, `proxy/extras/consultoria.caddy.modelo`).

- Perfil `docker` (sem `demo`, sem `DEMO_SENHA`); `REFRESH_COOKIE_SECURE=true` e `REFRESH_COOKIE_PATH=/api/auth` fixos no compose;
  `APP_URL` e `CORS_ALLOWED_ORIGINS` = `https://overtraining.app` no `consultoria.env` da VPS.
- A integração fica desligada (`TREINOS_INTEGRACAO_ATIVA=false`) até o `ligar-integracao.sh` rodar na VPS (seção 5); ele a liga **antes**
  de o produto ser cadastrado na Central, porque com a flag desligada todo `/integracao/**` responde 503, inclusive à tela da Central.
  O bloqueio por direitos (`TREINOS_INTEGRACAO_BLOQUEIO_ATIVO`) continua desligado.
- `/api/integracao/*` passa pelo `/api` do proxy; o IP da Central não entra em lista nenhuma: a defesa é a assinatura.
- Cada push na `main` publica: o workflow só chama a VPS depois de `testar` e das duas imagens (Trivy) verdes.
- Backup do Postgres inclui `integracao_operacao` (histórico de idempotência). Fase 7: backup antes de qualquer aluno real.

## 7. Fora de escopo (não feito)

- Aplicar limites e funcionalidades está feito, mas **desligado** (seção 5.1): só vale com `TREINOS_PLANO_APLICAR=true`, depois de
  cadastrar os recursos acima no produto `TREINOS` da Central.

## 8. Testes

`HmacAssinaturaTest` (vetores do contrato), `ChavesDeIntegracaoTest`, `AcessoPorDireitosTest` e
`IntegracaoCentralIntegrationTest` (filtro, provisionamento, replay, adoção, direitos, consumo, bloqueio, sincronização e Minha conta
contra uma Central de mentira que confere a assinatura). `ArquiteturaTest` e `FlywayMigrationIntegrationTest` foram
atualizados (`IntegracaoRepositorio` com SQL nativo; 26 migrations).
