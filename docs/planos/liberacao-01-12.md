# Liberação para o cliente de 01/12

Situação (28/11): levas 1, 2, 3 e 4 em produção na `main` (leva 1: c9d16c8e; leva 2: `e60bab1a`, run 46125418439; leva 3: `4c1bd3df`, run 46144549956; leva 4: `fba417c0`, run 46154698609; todos com `publicar` verde). Chaves da leva 2 ligadas por padrão (D7 a D9, seção (b)) e V117 de preenchimento já publicadas, **e já valendo em produção**: o `consultoria.env` não fixa várias delas, então o padrão `true` chegou com a leva 2 (correção de 28/11 à noite; estado real lido na VPS no bloco "Estado real" da seção (b)). Falta o resto do P5 (decisões e segredos que faltam, do Gustavo). O lote "Telas largas + cores das tags" (V119) está em produção (`e520736e`, run 46174541030, `publicar` verde) · Onde: `main` · Atualizado: 28/11/2026

## Objetivo
Um cliente real usa o app completo a partir de 01/12. Tudo o que foi feito nesta sessão vai para produção com as
funcionalidades habilitadas. Meta: em produção até 29/11, com folga para o Gustavo testar em 30/11.

## Decisões
| # | Decisão | Valor | Quem decidiu |
| --- | --- | --- | --- |
| D1 | Liberar tudo, com as chaves ligadas por padrão | ligar | Gustavo (pedido 28) |
| D2 | Exceção: `CENTRAL_ASAAS_HABILITADO` (cobra dinheiro de verdade) só liga quando tudo estiver pronto | desligado até o checklist fechar | Gustavo (pedido 28) |
| D3 | LGPD só o mínimo agora: apagar os fatos das regras de atenção ao anonimizar ou excluir aluno; o resto (exportação etc.) até 15/12 | mínimo agora, resto até 15/12 | Gustavo (pedido 28) |
| D4 | Revisão de advogado e de LGPD não bloqueia a entrega | não bloqueia | Gustavo (pedido 12) |
| D5 | Se alguma chave só puder ser mudada na VPS, a entrega registra arquivo, linha e comando de recarga | registrar | Gustavo (pedido 28) |
| D6 | ~~Chave `TREINOS_CARDIO_INTERVALADO_HABILITADO` (timer do cardio/HIIT) fica desligada até o APK com o timer estar nas lojas~~ · **revogada em 30/11:** o APK novo foi testado nos aparelhos e a chave passou a **ligada por padrão** (sem exceção; yml, compose e `.env.example`) | ligada | Gustavo (30/11) |
| D7 | Regra fixa: **tudo liberado em produção**. Toda chave de funcionalidade nasce `true` (inclusive plano aplicado, IA enviar dados e Pagar no iOS/Android; o cadastro aberto ficou com a D8); nada espera revisão jurídica ou LGPD. A chave que depende de segredo fica `false` no padrão só se, ligada sem ele, a API recusasse a subida (ou fingisse funcionar); o que falta está na seção (b). Substitui o que divergir da D1; a D2 (`CENTRAL_ASAAS_HABILITADO`) conflita com esta regra e é do repositório da Central: decisão do Gustavo | ligar tudo; exceção só a D6 | Gustavo (28/11) |
| D8 | Cadastro aberto **com o Turnstile ligado**: o padrão de `TREINOS_CADASTRO_ABERTO` volta a `false` (yml, compose e `.env.example`), para uma variável esquecida não abrir o cadastro sem proteção; `TREINOS_CADASTRO_ABERTO=true` só vai ao `consultoria.env` depois de o Turnstile estar ligado e testado (P5, passo 7) | aberto, só depois do Turnstile; padrão `false` | Gustavo (29/11) |
| D9 | "Pagar" no celular e IA da importação ficam ligados, cientes dos riscos (revisão das lojas; texto do arquivo com dados pessoais ao provedor). Ao submeter o app à App Store, o "Pagar" fica **desligado no iOS** (`TREINOS_PAGAMENTOS_PAGAR_NO_IOS=false` no ambiente que a revisão da Apple acessa) e só volta a `true` com a resposta da Apple | ligados; iOS desligado na revisão | Gustavo (29/11) |
| D10 | Ninguém perde função ao ligar o plano aplicado: a V117 dá MOBILIDADE, PDF e EQUIPE a toda linha existente de `direitos_locais` (só acrescenta; consultoria sem linha continua sem linha) | migration de preenchimento | Gustavo (29/11) |
| D11 | Aviso de privacidade (§5) corrigido: a importação assistida envia à Anthropic o texto lido do arquivo e, quando escaneado ou imagem, o arquivo inteiro, só para ler o conteúdo e não para propaganda. `Termos.VERSAO` **não** sobe agora (não pedir novo aceite antes de 01/12); a versão sobe junto com a revisão do advogado | texto corrigido, versão congelada | Gustavo (28/11) |
| D12 | Limite do plano abaixo do uso: nunca desativa aluno; só bloqueia o que é novo (cadastro, reativação, importação, convite de equipe), com aviso (409 `LIMITE_DO_PLANO` e "Acima do limite" na Minha conta). O `alunos_ativos = 1` do plano PAGO no seed da Central parece erro de seed: **valor não alterado** (decisão de negócio do Gustavo e do sócio); ninguém move o Saraiva de plano até isso estar resolvido | só bloquear novos; seed intocado | Gustavo (28/11) |

## Inventário

### (a) Migrations V102 em diante
Produção: V102 a V110 (deploy verde `fb57efa9` em 27/11 15:48 UTC, informado no pedido; não conferido aqui).
`origin/main` (leva 1, c9d16c8e): V111 a V114 (renumeradas no merge, 27/11).
Leva 2 (em produção desde 28/11, `e60bab1a`): V115 (Java, sem arquivo SQL: origem da receita, `receita.origem`), V116 (SQL, texto de "Outro" na inscrição) e V117 (SQL, funcionalidades das consultorias existentes). Leva 4 (em produção desde 28/11, `fba417c0`): V118 (JPG e PNG na importação assistida; era a V117 provisória, renumerada no merge). Lote telas largas (em produção desde 28/11, `e520736e`): V119 (paleta de 10 cores das tags). Cadastro com confirmação de e-mail (em produção desde 28/11): V120 (`cadastro_pendente`). Lote de 30/11 (em produção desde 30/11, `bc39c824`): V121 (cor livre das tags em `#RRGGBB`). Próximo número livre: V122.

| Versão | Estado | O que faz |
| --- | --- | --- |
| V102 | produção | `inscricao.instagram` (varchar 30, nula), usuário normalizado, copiado ao aluno no aceite |
| V103 | produção | Redes sociais novas: `aluno` (youtube, facebook, linkedin, telegram) e `consultoria` (facebook, linkedin, telegram), link https |
| V104 | produção | `inscricao.aceita_sem_cobranca` (cortesia da ficha rápida) e CHECK `ck_aluno_acesso_desativado` com os motivos MANUAL e ATRASO |
| V105 | produção | Contrato digital: `contrato_modelo`, `contrato_aluno`, `contrato_arquivo` e `consultoria.contrato_prazo_dias` |
| V106 | produção | Liberação agendada do plano: `versao_liberada` e `liberar_em` |
| V107 | produção | Documentos PDF: `tema_pdf` e `opcoes_pdf` |
| V108 | produção | WhatsApp: uma linha por fato (`ocorrencia`) |
| V109 | produção | Contrato: responsável por link e guarda (`grupo_id`, `assinante_declarou_responsavel`, `apagado_em`) |
| V110 | produção | Overtraining Pay (Asaas): `subconta_asaas`, `cliente_asaas_aluno`, `forma_de_recebimento.overtraining_pay`, colunas de split e de cobrança Asaas |
| V111 | leva 1, em `origin/main` | Plano na inscrição: `questionario.mostrar_preco_dos_planos` e `inscricao.plano_comercial_id` (FK composta, `ON DELETE SET NULL`) |
| V112 | leva 1 (antes V190) | Regras de atenção: `regra_de_atencao`, `atualizacao_atencao`, `usuario.push_atencao` e o tipo `ATUALIZACAO_ATENCAO` em `push_envio` |
| V113 | leva 1 (antes V199) | Cardio na biblioteca: `exercicio.tipo_de_cardio`, `cardio_mede_distancia` e `cardio_mede_ritmo` |
| V114 | leva 1 (antes V191) | Exceção por aluno das regras de atenção: `regra_de_atencao_aluno` |
| V115 | produção (leva 2, Java) | `receita.origem` (`PADRAO` ou `CONSULTORIA`), backfill pelas listas padrão; testada em `OrigemDaReceitaIntegrationTest` |
| V116 | produção (leva 2) | `inscricao.plano_outro_texto` (varchar 120, nula): texto próprio do "Outro" do plano; testada em `PlanoOutroNaInscricaoIntegrationTest` |
| V117 | produção (leva 2) | Preenchimento (D10): toda linha de `direitos_locais` ganha MOBILIDADE, PDF e EQUIPE que faltarem (caixa ignorada, como o `PlanoDaConsultoria`); não remove nada, não cria linha, não muda limites, versão nem `confirmado_em`; idempotente; testada em `ConsultoriasExistentesGanhamFuncionalidadesIntegrationTest` |

Contagens de migrations (`FlywayMigrationIntegrationTest` e `PapeisBancoIntegrationTest`): 116 com a V117 (leva 2), 117 com a V118 (leva 4) e 118 com a V119 (lote telas largas, em produção desde 28/11, `e520736e`), 119 com a V120 (cadastro com confirmação) e 120 com a V121 (cor livre das tags, `bc39c824`).

### (b) Chaves `TREINOS_*` (`api/src/main/resources/application.yml`, `docker-compose.yml`, `.env.example`)
Atualizado em 28/11 (D7), sobre a `leva-2` (HEAD d57b1ca5 + mudanças locais sem commit). Fonte: leitura do `application.yml`, dos
`*Properties` que validam a subida (`TurnstileProperties`, `FotosProperties`, `WhatsAppProperties`, `InfinitePayProperties`,
`KiwifyProperties`, `AsaasProperties`, `ChavesDeIntegracao`) e do compose de produção (`central-api-back/deploy/apps/consultoria/docker-compose.yml`,
só leitura: usa `env_file: consultoria.env` e não fixa nenhuma `TREINOS_*` em `environment:`, então o padrão do yml chega à produção).
Teste que trava os padrões e prova a subida sem nenhum segredo: `ChavesPadraoDaProducaoIntegrationTest`.

**Em produção vale o `/opt/ecossistema/consultoria.env`.** O padrão do yml só vale com a variável **ausente**: uma linha
`TREINOS_X=false` desliga, e uma linha **vazia** (`TREINOS_X=`, como no `.env.example` da Central) também não pega o padrão.
Por isso o P5 grava `=true` explícito em cada chave ligada (só para ficar visível: com a linha ausente o padrão já vale `true`).

**Estado real em produção (lido em 28/11, ~18:57 UTC, somente leitura, API `e520736efb33` no ar desde 18:36 UTC; `consultoria.env` alterado pela última vez em 27/11 12:43; só nomes e `true`/`false`, nenhum valor de segredo).** Corrige a leitura anterior de que "chave ligada por padrão liga no próximo deploy": a leva 2 (`e60bab1a`) já está em produção, com mais três deploys depois, e o compose (`central-api-back/deploy/apps/consultoria/docker-compose.yml`, conferido na VPS) só tem `env_file`, sem nenhuma `TREINOS_*` em `environment:`.
- Fixadas `true` no env: `PAGAMENTOS`, `CONTRATOS`, `RETORNO`, `UNIDADE_CARGA`, `MIGRACAO_ASSISTIDA`, `VITRINE`, `PAGAMENTOS_PAGAR_NO_ANDROID`, `IA_ENVIAR_DADOS_AO_PROVEDOR` e também `EMAIL`, `FOTOS`, `TURNSTILE`, `PAGAMENTOS_INFINITEPAY` e `INTEGRACAO_ATIVA`. As variáveis de segredo dessas cinco existem (conferido só pelo nome) e a API subiu saudável, o que a validação de subida já exige; valor e validade não conferidos.
- Ausentes (valem o padrão do yml, `true`): `CICLO`, `PUSH`, `LOJA`, `MARKETPLACE`, `REGRAS_ATENCAO`, `CEP`, `PLANO_APLICAR`, `PAGAMENTOS_PAGAR_NO_IOS`, `IA_ENVIAR_ARQUIVO_AO_PROVEDOR`. Ausentes e `false` por padrão: `CADASTRO_ABERTO`, `INTEGRACAO_BLOQUEIO_ATIVO`, `WHATSAPP`, `PAGAMENTOS_KIWIFY`, `PAGAMENTOS_ASAAS`.
- IA: `TREINOS_IA_PROVEDOR=claude` e `TREINOS_IA_CLAUDE_API_KEY` preenchida (a do Gemini, não). Com o envio de dados `true` e o envio do arquivo valendo `true`, a leitura com IA e o envio do PDF sem texto e das imagens ao Claude **já estão ligados em produção**.
- `direitos_locais`: 1 linha (a do Saraiva), plano GRATUITO, `ATIVA`, acesso liberado, `EQUIPE`/`MOBILIDADE`/`PDF`, `limites` vazio (= sem limite), versão 1, confirmada pela sincronização da Central às 18:37 UTC. Alunos ativos 149, treinadores ativos 3, convites válidos 0. Nenhuma consultoria no limite; nenhuma linha sem as três funcionalidades. O plano PAGO do catálogo da Central (`V1__configuracao_comercial.sql`) limita `alunos_ativos` a 1 mais os adicionais: se o Saraiva for movido para ele, os 149 estouram na próxima sincronização.
- Cópias do env na VPS: existe `consultoria.env.bak-20261109`; a regra da Central manda apagar com `shred -u` assim que a mudança é confirmada.

A tabela abaixo descreve o **padrão do yml**; onde o estado real é outro, está no bloco acima.

| Chave | Estado em produção (padrão do yml) | O que falta (se faltar) |
| --- | --- | --- |
| `TREINOS_PAGAMENTOS_HABILITADO` | ligada | — |
| `TREINOS_CONTRATOS_HABILITADO` | ligada | — |
| `TREINOS_RETORNO_HABILITADO` | ligada | — |
| `TREINOS_PUSH_HABILITADO` | ligada | opcional: `TREINOS_PUSH_EXPO_TOKEN` (só se o projeto do Expo exigir "enhanced security"; vazio envia sem Authorization) |
| `TREINOS_CICLO_HABILITADO` | ligada | — |
| `TREINOS_UNIDADE_CARGA_HABILITADA` | ligada | — |
| `TREINOS_MIGRACAO_ASSISTIDA_HABILITADA` | ligada | — |
| `TREINOS_VITRINE_HABILITADA`, `TREINOS_LOJA_HABILITADA`, `TREINOS_MARKETPLACE_HABILITADO` | ligadas | — |
| `TREINOS_REGRAS_ATENCAO_HABILITADO` | ligada | — |
| `TREINOS_CEP_HABILITADO` | ligada | — |
| `TREINOS_CADASTRO_ABERTO` | **desligada no padrão (D8); aberta e fechada de novo em 28/11/2026, aguarda a confirmação de e-mail**: liga pelo `consultoria.env` (`TREINOS_CADASTRO_ABERTO=true`) só depois do Turnstile ligado e testado | `TREINOS_TURNSTILE_SITE_KEY`, `TREINOS_TURNSTILE_SEGREDO`, CSP liberando `challenges.cloudflare.com`, `TREINOS_TURNSTILE_HABILITADO=true`; só então `TREINOS_CADASTRO_ABERTO=true`. Atenção: aberto, qualquer pessoa cria consultoria, descobre se um e-mail já tem conta e pode ocupar o e-mail de quem vai contratar pela Central |
| `TREINOS_PLANO_APLICAR` | **ligada (nova)** | a V117 dá MOBILIDADE, PDF e EQUIPE a toda linha existente (D10); os limites (`alunos_ativos`, `membros_equipe`) passam a barrar o que é novo. Atenção: uma sincronização da Central com versão maior regrava a lista; o produto na Central precisa trazer as três |
| `TREINOS_PAGAMENTOS_PAGAR_NO_IOS` / `_ANDROID` | **ligadas, cientes (D9)** | o "Pagar" aparece no app do celular (cobrança do aluno e Assinatura do treinador). Ao submeter à App Store: `TREINOS_PAGAMENTOS_PAGAR_NO_IOS=false` no ambiente que a revisão acessa, e `true` de novo só com a resposta da Apple |
| `TREINOS_IA_ENVIAR_DADOS_AO_PROVEDOR` | **ligada, ciente (D9)** | sem efeito enquanto `TREINOS_IA_PROVEDOR=regras` (padrão do yml; **em produção o env já tem `claude` e a chave, então tem efeito**). Para a IA funcionar: `TREINOS_IA_PROVEDOR=gemini` + `TREINOS_IA_GEMINI_API_KEY`, ou `=claude` + `TREINOS_IA_CLAUDE_API_KEY`. Atenção: ligada, o texto extraído do arquivo (nome, peso, dieta, CPF, e-mail, telefone e CEP) vai ao provedor |
| `TREINOS_IA_ENVIAR_ARQUIVO_AO_PROVEDOR` | **ligada (leva 4, em produção)** | só vale com `ENVIAR_DADOS_AO_PROVEDOR=true`, `PROVEDOR=claude` e a chave do Claude (`ConfiguracaoIaImportacao.arquivoVaiAoProvedor`): PDF com página sem texto e prints JPG/PNG vão inteiros ao Claude (até 5 MB). Em produção as três condições já são verdadeiras |
| `TREINOS_EMAIL_HABILITADO` | desligada | `TREINOS_EMAIL_PROVEDOR=resend`, `TREINOS_EMAIL_REMETENTE` (`Nome <endereço>` de domínio verificado no Resend), `TREINOS_EMAIL_RESEND_API_KEY` (chave "Sending access" do domínio); depois `=true`. Não liga por padrão: com o provedor `log` a API sobe, mas "esqueci a senha" e convites não chegam e a tela diria que enviou |
| `TREINOS_TURNSTILE_HABILITADO` | desligada (ligada sem segredo, a API não sobe) | `TREINOS_TURNSTILE_SITE_KEY`, `TREINOS_TURNSTILE_SEGREDO` (opcional `TREINOS_TURNSTILE_HOSTNAME`) e a CSP do site liberando `challenges.cloudflare.com`; depois `=true` |
| `TREINOS_WHATSAPP_HABILITADO` | desligada (não sobe sem segredo) | `TREINOS_WHATSAPP_CHAVES`, `TREINOS_WHATSAPP_CHAVE_ATIVA`, `TREINOS_WHATSAPP_META_APP_SECRET`, `TREINOS_WHATSAPP_META_VERIFY_TOKEN` (e o app da Meta com o webhook); depois `=true` |
| `TREINOS_FOTOS_HABILITADO` | desligada (não sobe sem segredo) | `TREINOS_FOTOS_ENDPOINT`, `TREINOS_FOTOS_BUCKET`, `TREINOS_FOTOS_CHAVE`, `TREINOS_FOTOS_SEGREDO` (bucket R2 privado); depois `=true` |
| `TREINOS_PAGAMENTOS_INFINITEPAY_HABILITADO` | desligada (não sobe sem segredo) | `TREINOS_PAGAMENTOS_CHAVES`, `TREINOS_PAGAMENTOS_CHAVE_ATIVA`, `TREINOS_PAGAMENTOS_URL_PUBLICA` (https); depois `=true` |
| `TREINOS_PAGAMENTOS_KIWIFY_HABILITADO` | desligada (não sobe sem segredo) | as mesmas três da InfinitePay; depois `=true` (a credencial de cada treinador é cadastrada na tela) |
| `TREINOS_PAGAMENTOS_ASAAS_HABILITADO` | desligada (não sobe sem segredo) | as três acima + `TREINOS_PAGAMENTOS_ASAAS_API_KEY_MATRIZ`; para cobrar de verdade também `TREINOS_PAGAMENTOS_ASAAS_URL_BASE` de produção, `_WALLET_MATRIZ` e `_WALLET_SOCIO` (checklist (d)); depois `=true` |
| `TREINOS_INTEGRACAO_ATIVA` | desligada (não sobe sem segredo) | `TREINOS_INTEGRACAO_CHAVES_ENTRADA`, `_CHAVE_SAIDA_ID`, `_CHAVE_SAIDA_SEGREDO`, `_CENTRAL_URL` (gerados pelo `ligar-integracao.sh` da Central); depois `=true` |
| `TREINOS_INTEGRACAO_BLOQUEIO_ATIVO` | desligada (não é funcionalidade) | ligar só com `TREINOS_INTEGRACAO_ATIVA=true` sincronizando: sem ela, consultoria com linha em `direitos_locais` confirmada há mais de 72 h perde o login |
| `TREINOS_CARDIO_INTERVALADO_HABILITADO` | ligada desde 30/11 (D6 revogada; deixou de ser exceção) | nada; na VPS, gravar `=true` no `consultoria.env` e `recriar.sh consultoria api` é opcional (o padrão do código já vale) |
| Jobs (`*_AGENDADA`, `*_AGENDADOS`, `*_CONCILIACAO_ATIVA`, `TREINOS_PUSH_ENVIO_AGENDADO`, `TREINOS_WHATSAPP_ENVIO_AGENDADO`) | ligados | — (só os testes desligam) |

MFA não tem chave: sem `TREINOS_MFA_CHAVES` e `TREINOS_MFA_CHAVE_ATIVA` o login funciona e ativar o MFA responde 503.

### (c) Chaves da Central (`CENTRAL_*`)
Linhas do Asaas e do provedor relidas em 28/11 na `main` da Central (`718194f`, squash do PR #43); as outras, não relidas. Lugar em produção: `/opt/ecossistema/central.env` (CENTRAL_*) e `/opt/ecossistema/consultoria.env` (TREINOS_*), conforme
`central-api-back/deploy/README.md` (repo `C:\Users\gusta\Documents\central-unificada`, leitura). Valores de segredo não constam aqui.

| Nome | Padrão no yml | Observação |
| --- | --- | --- |
| `CENTRAL_PAGAMENTO_PROVEDOR` | ASAAS (yml) | `.env.example` e `deploy/README.md` também ASAAS (divergência resolvida no PR #43) |
| `CENTRAL_INFINITEPAY_HABILITADO`, `_HANDLE`, `_API_KEY`, `_WEBHOOK_TOKEN`, `_URL_PUBLICA` | false e vazios | no `.env.example`; o README pede gravar por `gravar-segredo.sh` |
| `CENTRAL_ASAAS_HABILITADO` | false | segue `false` no código (ligado e incompleto, a Central não sobe); liga-se na VPS, no `central.env`, por último. Bloco Asaas no `.env.example` e no `deploy/README.md` |
| `CENTRAL_ASAAS_URL_BASE` | `https://api-sandbox.asaas.com/v3` | sandbox como padrão |
| `CENTRAL_ASAAS_API_KEY`, `CENTRAL_ASAAS_WEBHOOK_TOKEN`, `CENTRAL_ASAAS_URL_PUBLICA` | vazios | produção ainda não configurada |
| `CENTRAL_ASAAS_SOCIO_WALLET_ID` | vazio | falta |
| `CENTRAL_ASAAS_SOCIO_PERCENTUAL` | 35.00 | split |
| `CENTRAL_ASAAS_VARREDURA_ENABLED` | true | |
| `CENTRAL_ASAAS_CANCELAMENTO_ENABLED` | false | só liga após o sandbox confirmar que o DELETE recusa cobrança recebida |

### (d) Checklist do Asaas
PRONTO: **não**. O roteiro e o checklist completo estão em `docs/planos/overtraining-pay-asaas/overtraining-pay-asaas.md` (e `ligacao-passo-a-passo.md`).
Falta, do lado da Central:
1. Chave de API de produção e URL base de produção (hoje o padrão é o sandbox).
2. `CENTRAL_ASAAS_SOCIO_WALLET_ID`.
3. Webhook token e URL pública, e a configuração do webhook no painel do Asaas.
4. Homologação com cobrança de R$ 5,00, com o resultado registrado.
5. Decidir o fluxo de cartão e a política de split (`ABATER_MENSALIDADE` responde 409 na Central).
6. ~~Divergência do default de `CENTRAL_PAGAMENTO_PROVEDOR`~~ resolvida (ASAAS no yml, no `.env.example` e no README, PR #43).

Checklist do dono para ligar na VPS: `central-api-back/docs/ligar-asaas-na-vps.md` (PR #43, squash `718194f`): a ordem das variáveis, todas gravadas pelo `gravar-segredo.sh` entre aspas simples (preserva o `$` da chave), com `CENTRAL_ASAAS_HABILITADO=true` por último.

Falta, do lado da consultoria (Overtraining Pay): `TREINOS_PAGAMENTOS_ASAAS_API_KEY_MATRIZ`, `TREINOS_PAGAMENTOS_ASAAS_WALLET_MATRIZ`, `TREINOS_PAGAMENTOS_ASAAS_WALLET_SOCIO`, `TREINOS_PAGAMENTOS_ASAAS_URL_BASE` (sandbox primeiro) e a URL pública https. Sem valor de segredo no repositório.

## Passos
- [x] P1. Frentes de tela da leva 1 integradas (editor de treino e dieta, Início do aluno, Personalizar, Marca, Auditoria, Inscrição, App do aluno no PC, Água, cardio/HIIT P1, P3 e P4a); o que ficou para a leva 2 está no README, Pendências soltas — commit/run: c9d16c8e (publicado).
- [x] P2. Leva 1: merge da pasta principal, da rodada de 28/11 (só a onda 1) e das regras de atenção; V190, V199 e V191 renumeradas para V112, V113 e V114 — commit/run: c9d16c8e.
- [x] P3. Leva 1: verificação antes do push (tsc, lint, jest, `mvn verify`, e2e) — registrada como verde pelo pedido de publicação; conferência por execução não refeita nesta atualização — commit/run: c9d16c8e.
- [x] P4. Leva 1: PR, CI verde, push fast-forward na `main` — commit/run: c9d16c8e (CI verde informado no pedido; deploy não conferido aqui).
- [x] P4b. Leva 2 (`leva-2`, 6 commits): verificação em série (`npm run typecheck`, `lint`, `jest`, `mvn verify` e os e2e das áreas tocadas), CI verde, push — commit/run: `e60bab1a`, run 46125418439 (`publicar` verde).
- [x] P4c. Leva 3 (telas e correções de 27 a 29/11, correções da e2e completa e textos novos de Ajuda), push na `main` — commit/run: `4c1bd3df`, run 46144549956 (`publicar` verde).
- [x] P4d. Leva 4 (importação assistida com PDF e imagem, trava de "Gravar" e origem do nome; V118), push na `main` — commit/run: `fba417c0` (inclui `f18ff1d7`, `bf0ff3ec` e `3cfdddb6`), run 46154698609 (`publicar` verde).
- [x] P4e. Lote "Telas largas + cores das tags" (V119; [telas-largas-e-cores-das-tags.md](telas-largas-e-cores-das-tags.md)): e2e completa e `mvn verify`, depois o push — commit/run: `e520736e`, run 46174541030 (`publicar` verde; imagem `e520736efb33` em produção)
- [ ] P5. Chaves na VPS (procedimento abaixo, executado pelo Gustavo; sem valor de segredo no repo). Parte já estava feita antes: e-mail, MFA, Turnstile, fotos, pagamentos, InfinitePay, integração com a Central e IA já estão no env (28/11, só leitura); falta ver/decidir (passos 1 a 4), WhatsApp, Kiwify, Asaas, cadastro aberto e a decisão da IA. **Pré-condições para `TREINOS_CADASTRO_ABERTO=true` (teste grátis no cadastro, PR #316; lista completa em Pendências soltas do README dos planos):** aceite real de termos na confirmação do cadastro, alerta `treinos_alerta_operacao_total` no `alertas.yml` da Central, reenvio pelo operador de pedido `FALHOU`, limpeza de `central_saida`, slug local sem sufixo × slug da Central com sufixo (e o T5b), e a v0 nunca confirmada cair na tolerância de 72 h com `TREINOS_INTEGRACAO_BLOQUEIO_ATIVO=true` — commit/run: —
- [x] P6. LGPD mínima: apagar os fatos das regras de atenção ao anonimizar ou excluir aluno (código da leva 1, publicado em c9d16c8e); a exportação e o resto ficam com prazo 15/12 no README dos planos — commit/run: c9d16c8e.

### P5: procedimento para o Gustavo na VPS (não executado pela sessão)
Só instruções; nenhum valor de segredo aqui. **Correção de 28/11 (noite):** a versão anterior dizia que, "assim que a `leva-2` for publicada, toda chave ligada por padrão que não estiver no `consultoria.env` liga sozinha" e que os passos de chave vinham "antes do deploy". A leva 2 (`e60bab1a`) já está em produção, com mais três deploys, e a VPS não foi tocada: o que não está fixado no env **já vale `true`** (estado real no bloco da seção (b)). Os passos 1 e 2 só olham; o 4 só fixa e decide. A ordem abaixo é a do `RELATORIO.md` de 28/11, seção 4. Cada passo diz como saber que deu certo e o que fazer se não deu.

1. **Ver o que está ligado agora** (só leitura; mostra só `true`/`false`, e `<omitido>` para qualquer outro valor):
   ```
   grep -nE '^TREINOS_[A-Z_]*(HABILITAD[OA]|ABERTO|APLICAR|INTEGRACAO_ATIVA|BLOQUEIO_ATIVO|PAGAR_NO_IOS|PAGAR_NO_ANDROID|ENVIAR_[A-Z_]*AO_PROVEDOR)=' /opt/ecossistema/consultoria.env \
     | sed -E 's/^([0-9]+:[A-Z_]+)=(true|false)$/\1=\2/; t; s/^([0-9]+:[A-Z_]+)=.*/\1=<omitido>/'
   grep -E '^TREINOS_IA_PROVEDOR=(regras|gemini|claude)$' /opt/ecossistema/consultoria.env
   ```
   Deu certo: as chaves do bloco "Estado real", nenhuma vazia. Se não: linha `<omitido>` numa chave de funcionalidade (vazia não pega o padrão) é corrigida no passo 4; chave `false` inesperada se decide antes de seguir. Nunca abra nem copie linha de segredo.
2. **`direitos_locais` e limites** (só leitura, banco `consultoria`, Postgres da VPS, projeto `banco`; só números):
   ```
   select consultoria_id, funcionalidades, limites from direitos_locais where not (funcionalidades @> array['MOBILIDADE','PDF','EQUIPE']);
   select (select count(*) from aluno a where a.consultoria_id=d.consultoria_id and a.ativo) as alunos_ativos,
          (select count(*) from usuario u where u.consultoria_id=d.consultoria_id and u.papel='TREINADOR' and u.ativo)
        + (select count(*) from usuario_convite c where c.consultoria_id=d.consultoria_id and c.usado_em is null and c.expira_em>now()) as membros_e_convites,
          d.limites->>'alunos_ativos' as limite_alunos, d.limites->>'membros_equipe' as limite_membros
     from direitos_locais d;
   ```
   Deu certo: a primeira volta com **0 linhas**; na segunda, limite vazio (sem limite) ou maior que o usado (a regra barra quando usado ≥ limite; a importação confere `>` no fim). Se não: linha sem uma das três ou limite ≤ usado barra cadastro e importação (409 `LIMITE_DO_PLANO` ou 403 `FUNCIONALIDADE_FORA_DO_PLANO`); saída rápida `gravar_chave TREINOS_PLANO_APLICAR false` (passo 4) e recarregar (passo 8); a correta é ajustar o plano na Central. Acima do limite a sincronização nunca desativa aluno (só grava os direitos); o plano só bloqueia o que é novo (D12).
3. **Cópia do env:** `cp -p /opt/ecossistema/consultoria.env /opt/ecossistema/consultoria.env.antes-2911`. Deu certo: `ls -l` mostra a cópia com o mesmo tamanho e `-rw-------`. Se não: pare. **Quem apaga é o Gustavo**, com `shred -u` (regra da Central), depois que o deploy com as chaves novas estiver saudável: esta cópia e a `consultoria.env.bak-20261109` que já existe. A sessão não apaga nenhuma.
4. **Gravar as chaves** (só o que for decisão; vale depois do passo 8). A primeira linha garante a quebra de linha no fim do arquivo:
   ```
   F=/opt/ecossistema/consultoria.env
   [ -n "$(tail -c1 "$F")" ] && echo >> "$F"
   gravar_chave() { if grep -q "^$1=" "$F"; then sed -i "s/^$1=.*/$1=$2/" "$F"; else echo "$1=$2" >> "$F"; fi; }
   # (b) opcional: fixar o que hoje vale pelo padrão (não muda nada, só deixa a linha visível)
   for k in TREINOS_CICLO_HABILITADO TREINOS_PUSH_HABILITADO TREINOS_LOJA_HABILITADA TREINOS_MARKETPLACE_HABILITADO \
            TREINOS_REGRAS_ATENCAO_HABILITADO TREINOS_CEP_HABILITADO TREINOS_PLANO_APLICAR \
            TREINOS_IA_ENVIAR_ARQUIVO_AO_PROVEDOR; do gravar_chave "$k" true; done
   # (c) explícitos
   gravar_chave TREINOS_CADASTRO_ABERTO false               # D8: true só no passo 7
   gravar_chave TREINOS_CARDIO_INTERVALADO_HABILITADO true # D6 revogada em 30/11
   # (a) só se o app estiver em revisão na App Store (hoje vale true pelo padrão):
   # gravar_chave TREINOS_PAGAMENTOS_PAGAR_NO_IOS false
   ```
   **Nunca** gravar `false` em `EMAIL`, `TURNSTILE`, `FOTOS`, `INFINITEPAY` ou `INTEGRACAO_ATIVA` por "não ter segredo": eles já estão `true` com os segredos no env, e `false` desliga funcionalidade que funciona (a versão anterior deste passo mandava mantê-las `false`). Deu certo: repetir o passo 1 mostra as linhas novas com o valor certo. Se não: `cp -p` da cópia de volta.
5. **Segredos, um por vez, sem eco** (`ssh -t`): `bash /opt/ecossistema/central-api-back/deploy/gravar-segredo.sh /opt/ecossistema/consultoria.env <NOME>` e só então a chave da funcionalidade. **Já existem:** e-mail, MFA, Turnstile, fotos, `TREINOS_PAGAMENTOS_CHAVES`/`_CHAVE_ATIVA`/`_URL_PUBLICA`, InfinitePay, integração com a Central e Claude: não regravar, só testar. **Faltam:** WhatsApp (`TREINOS_WHATSAPP_CHAVES`, `_CHAVE_ATIVA`, `_META_APP_SECRET`, `_META_VERIFY_TOKEN` e o app da Meta), Kiwify (a flag; a credencial é cadastrada na tela) e as do Asaas da consultoria (passo 6). Chave AES (MFA, pagamentos, WhatsApp): `openssl rand -base64 32`, gravada como `k1:<valor>`, `_CHAVE_ATIVA` = `k1`. Deu certo: depois do passo 8 a API volta saudável e o recurso funciona (e-mail chega, foto sobe, teste de R$ 1 da InfinitePay). Se não: o log diz o NOME da variável que falta; volte a cópia e recarregue.
6. **Asaas:** Central em `central-api-back/docs/ligar-asaas-na-vps.md` (pré-voo `bash $B/testes/segredos.test.sh`, chave de produção, Split, token do webhook com `openssl rand -hex 32`, walletId do sócio, `CENTRAL_ASAAS_HABILITADO=true` por último, homologação de R$ 5,00) e, na consultoria, `TREINOS_PAGAMENTOS_ASAAS_API_KEY_MATRIZ`, `_WALLET_MATRIZ`, `_WALLET_SOCIO`, `_URL_BASE` (sandbox primeiro) e a URL pública https; só com o checklist (d) fechado. Deu certo: pré-voo passa, Central saudável, cobrança de R$ 5,00 conciliada. Se não: `CENTRAL_ASAAS_HABILITADO=false` no `central.env` e recriar a Central (ligado e incompleto ela não sobe).
7. **Turnstile e cadastro aberto (D8).** Decisão já tomada: aberto, com o Turnstile ligado; e o Turnstile **já está ligado** no env. Confirmar, nesta ordem: (a) CSP: `curl -sI https://overtraining.app/treinador/entrar | grep -i content-security-policy` lista `https://challenges.cloudflare.com` em `script-src` e `frame-src` (lido em 28/11: nos dois; `connect-src` é só `'self'`; proxy em `central-api-back/deploy/proxy`); (b) navegador anônimo, F12 › Console, em `/treinador/entrar`: o desafio aparece e não há "Refused to ... Content Security Policy" citando `challenges.cloudflare.com` (se citar `connect-src`, liberar esse domínio também ali); (c) login com o desafio resolvido: `POST /api/auth/login` 200 com `turnstileToken` no corpo (sem resolver: `VERIFICACAO_HUMANA`; Cloudflare fora: 503 `VERIFICACAO_INDISPONIVEL`); (d) "esqueci a senha" em `/esqueci-senha`: 202 e o e-mail chega. Só então o **Gustavo** liga: `gravar_chave TREINOS_CADASTRO_ABERTO true`, recarregar e testar "Criar conta de treinador" com o desafio; `GET /publico/configuracao` traz `cadastroAberto=true`. Se não deu: `TREINOS_CADASTRO_ABERTO=false` primeiro; se o login travar, `TREINOS_TURNSTILE_HABILITADO=false` (saída de emergência) e recarregar. **Estado em 28/11/2026:** o cadastro foi aberto e **fechado de novo na mesma noite pela variável** (`TREINOS_CADASTRO_ABERTO=false`, API recriada), porque a adoção por e-mail do provisionamento deixava tomar a consultoria de quem contrata depois (cadastro sem confirmar o e-mail); nenhuma conta foi criada no período. A confirmação de e-mail do cadastro (`confirmacao-de-email-no-cadastro.md`) já está na `main` e em produção (V120); falta só ligar a variável depois do Turnstile testado. **O proxy tinha uma segunda trava** (`@cadastroFechado` em `extras/consultoria.caddy`, `respond 404` em `/auth/cadastro-treinador`): removida em 28/11 na cópia viva da VPS (cópia `.bak-20261128-cadastro` ao lado) e no `consultoria.caddy.modelo` da Central (branch `proxy-cadastro-aberto`, commit `d9c09c6`, sem push); a cópia viva fica no `.gitignore` da Central, então um `diff` com o modelo antigo a fecharia de novo. Com o cadastro novo, abrir exige também `plataforma.auth.email.habilitado` com provedor de verdade (senão 503 `CADASTRO_INDISPONIVEL`).
8. **Recarregar a API** depois de qualquer gravação dos passos 4 a 7: `bash /opt/ecossistema/central-api-back/deploy/recriar.sh consultoria api`. Deu certo: contêiner `healthy` no `docker ps`, sem nome de variável faltando no log; conferir `GET /eu` logado (flags no estado esperado) e registrar aqui a data e o que mudou (nomes, sem valor). Se não: o log diz o nome; volte a cópia do passo 3 e recrie de novo.
9. **IA da importação (decisão).** Já está ligada (`provedor=claude`, chave, envio de dados e envio do arquivo). Para parar tudo sem apagar a chave: `gravar_chave TREINOS_IA_ENVIAR_DADOS_AO_PROVEDOR false` e recarregar (é o portão que fecha o texto e o arquivo; `RoteadorInterpretadorIa.escolher`). Deu certo: a leitura nova cai nas regras ("sem IA" no modo por arquivo). A chamada real ao Claude com o esquema atual ainda não foi feita (passo 1.8 de `importacao-revisao-28-11.md`). O aviso de privacidade (`termos/aviso-de-privacidade.md`) já diz, na seção 5 (corrigida em 28/11, D7 e D11), que o texto lido e, no arquivo escaneado ou imagem, o arquivo inteiro vão ao provedor de IA (Anthropic), sem o nome do arquivo e sem uso para propaganda; **a versão dos Termos (`Termos.VERSAO`, 2026-10-26) não subiu**, por decisão do Gustavo (sobe com a revisão do advogado: quem já aceitou não vê o trecho novo). Teste: `AvisoDePrivacidadeDaIaTest` (texto da seção 5, nota do advogado fora do texto do aluno e versão inalterada; ao subir a versão, mude o teste junto).

## Fora do escopo
- Ligar `CENTRAL_ASAAS_HABILITADO` antes do checklist (d) estar fechado.
- ~~Ligar `TREINOS_CARDIO_INTERVALADO_HABILITADO` antes do APK com o timer nas lojas~~ · feito por padrão em 30/11 (APK novo testado).
- Exportação LGPD e demais itens de LGPD: prazo 15/12.

## O que ficou para trás
- ~~Leva 2: verificação final, push e PR (P4b)~~ feito em 28/11 (commit `e60bab1a`, run 46125418439); levas 3 e 4 também (P4c e P4d). Nada aqui está como aprovado sem execução.
- Chaves na VPS (P5): parte já estava no env (e-mail, MFA, Turnstile, fotos, pagamentos, InfinitePay, integração, IA). Faltam ver e decidir (passos 1 a 4 e 9), WhatsApp, Kiwify, Asaas e o cadastro aberto; o Gustavo recarrega a API depois de cada gravação.
- O `.env.example` de `central-api-back/deploy/apps/consultoria/` traz as chaves vazias: atualizar lá (outro repositório) para os padrões novos.
- `CENTRAL_*` (repositório da Central) não foi alterado nesta rodada: D2 × D7 a decidir pelo Gustavo.
- Asaas: `CENTRAL_ASAAS_HABILITADO` segue desligado e o checklist (d) **não está pronto**.
- Leva 2, itens abertos: onda 2 da rodada de 28/11 (branch `onda2-rodada`, não publicada), cardio P2, P4b e P5, ordem D16 do APK, `ui/EscolhaSuspensa` na série aberta. Texto de "Outro" na inscrição completa: campo próprio pronto (V116); decisão pendente do Gustavo sobre obrigatório (hoje, `app/src/app/inscricao/[codigo].tsx` ~431) × opcional (pedido).
- Pendência de implementação: `GET`/`PUT /eu/preferencias-de-push` sem 503 com a chave desligada (`regras-de-atencao.md`).
