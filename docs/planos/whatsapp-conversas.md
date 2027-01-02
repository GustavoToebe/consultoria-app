# Mensagens: o WhatsApp do treinador dentro do app

Situação: Em andamento · Onde: worktree `consultoria-app-msg-t002-texto`, ramo `mensagens-t002` (telas de `mensagens-telas` sobre o lote 6) · Atualizado: 01/01/2027

## Objetivo
- O treinador conecta o próprio WhatsApp Business (coexistência oficial: o celular segue com o mesmo número) e conversa com o aluno e o
  interessado dentro do Overtraining, com as conversas antigas e a ficha do lado.
- Pronto quando os 7 PRs abaixo estiverem na `main`, com a chave ainda desligada. Ligar, cadastrar na Meta e mexer na VPS são do Gustavo.
- Fora: grupos, chamadas de voz, disparo em massa, resposta automática por IA e o Over lendo conversas.

## Decisões
- **D1 (chave própria):** `TREINOS_WHATSAPP_CONVERSAS_HABILITADO`, padrão `false`. Desligada: rotas 503
  `WHATSAPP_CONVERSAS_INDISPONIVEL`, `GET /eu` com `whatsappConversasHabilitado=false`, nenhum job, `account_update` ignorado e
  "Abrir WhatsApp" como hoje. Os avisos (`TREINOS_WHATSAPP_HABILITADO`) e as conversas funcionam um sem o outro.
- **D2 (pacote próprio):** `br.com.treinos.api.conversas`. Conexão separada da de avisos (os números podem ser diferentes), com chaves de
  cifra próprias (`TREINOS_WHATSAPP_CONVERSAS_CHAVES` e `_CHAVE_ATIVA`).
- **D3 (mesmo app da Meta):** o app tem uma URL de webhook só, então app secret, verify token e `/publico/whatsapp/meta` são os dos
  avisos. O webhook responde se **qualquer** das duas chaves estiver ligada; cada parte só processa com a sua.
- **D4 (token manual):** número de teste da Meta, só com `TREINOS_WHATSAPP_CONVERSAS_TOKEN_MANUAL=true` (padrão `false`) e só o perfil
  Administrador (ter `WHATSAPP_ALTERAR` não basta). Antes de gravar, o servidor confere na Meta que o número está na conta e assina o
  webhook da conta. O Embedded Signup é o PR 7.
- **D5 (desconectar):** apaga o token e para de aplicar eventos; as conversas ficam. Não chama `DELETE subscribed_apps` (a mesma conta
  pode servir os avisos).
- **D6 (`phone_number_id`):** único na plataforma entre conexões com token (índice parcial); desconectado, o número fica livre.
- **D7 (dono):** quem conectou. A conversa grava o `phone_number_id` e o dono, para trocar de número ou de administrador não entregar a
  conversa sem cadastro de um a outro.
- **D8 (contato):** a Meta pode omitir o telefone e identificar por `user_id` (BSUID). A conversa aceita um, outro ou os dois.
- **D9 (permissões, PR 2):** `WHATSAPP_CONVERSAS_VER` e `WHATSAPP_CONVERSAS_RESPONDER` (RESPONDER depende de VER; VER depende de
  `ALUNO_LER`; as duas sensíveis), só no catálogo, sem gatilho nos perfis padrão. Entram com as rotas, para não aparecerem no editor de
  perfis antes de existir o que liberar.
- **D10 (suporte):** escrita barrada em `/whatsapp/conversas/**`. As leituras de conversa do PR 2 precisam de checagem própria, porque a
  lista `SessaoDeSuporte.SENSIVEIS` só barra escrita.

- **D11 (interessado, PR 2):** conversa ligada a interessado (sempre pela confirmação do dono, D19) exige também `INSCRICAO_LER`; com
  "só os próprios alunos", aparece a de interessado ainda sem aluno. *A confirmar.*
- **D12 (suporte, PR 2):** sessão de suporte não lê nem escreve em `/whatsapp/conversas/**` (só o `GET` da conexão) e a exportação feita
  por ela omite as conversas.
- **D13 (dono desativado, resolvida em 01/01/2027, decisão do dono):** desativar o usuário dono apaga o token (motivo `DONO_DESATIVADO`);
  as conversas ficam. Trocar o perfil dele não desconecta. O Administrador que reconectar **o mesmo número** (`phone_number_id`) passa a
  ser o dono das conversas desse número cujo dono está desativado (inclusive as ligadas, que voltam a "sem cadastro" se o cadastro for
  apagado), auditado como `WHATSAPP_CONVERSAS_DONO_ALTERADO`. Com o dono ainda ativo vale a D7: nada passa. Vale no momento de conectar:
  se o número já estava conectado por outro quando o antigo dono foi desativado, é preciso conectar de novo.
- **D14 (webhook):** assinatura com formato válido antes de ler o corpo; teto de 3 MiB, o mesmo dos avisos (lote 6). O evento entra
  cifrado numa caixa (`whatsapp_conversas_evento`), a Meta recebe 200 na hora e o job apaga o evento depois de aplicar. O que falha é
  tentado de novo com espera que dobra até uma hora, e só vence em 7 dias.
- **D15 (envio):** resultado incerto (sem resposta, 5xx, processo caído) vira `CONFERIR` e só sai de novo por "Tentar de novo". Limite de
  taxa é tentado por até 5 minutos.
- **D16 (push):** só quando a conversa passa de zero para não lida; ao responsável do aluno, se ele vê aquela conversa, senão ao dono
  (se também a vê).
- **D17 (tela):** `lida`/`nao-lida` pedem só VER; `arquivada`, RESPONDER. Mensagem nova desarquiva. Ler não manda confirmação à Meta.
  Reação abre a janela de 24 horas, como qualquer mensagem recebida. *A confirmar.*

- **D18 (LGPD, PR 2):** a anonimização apaga também a conversa sem aluno com o telefone dele, mesmo ligada à inscrição de outra pessoa
  com o mesmo número (lado conservador). A exportação só leva a do próprio aluno (vínculo, a própria inscrição ou, sem vínculo, para o
  dono). A sem cadastro cujo telefone está na inscrição de outra pessoa não sai na exportação. Conversa retida leva
  `conversasDoWhatsApp` a `secoesOmitidas`, sem dizer de quem.
- **D19 (vínculo automático, decisão do dono de 30/12):** pelo telefone, **só aluno** é ligado sozinho, e só na conversa que está
  nascendo (inscrição aberta não conta). Inscrição aberta ou aceita é **sugestão**: a conversa continua sem cadastro, só do dono, até ele
  confirmar (`PUT /whatsapp/conversas/{id}/vinculo`); a aceita leva ao aluno. Com "só os próprios alunos", aluno de outro responsável não
  é sugerido. Número que já é de aluno (no cadastro ou na inscrição aceita) só sugere a inscrição que virou esse mesmo aluno; de mais de um aluno, não sugere nada. Aceite e
  aprovação levam para o aluno a conversa já ligada ao interessado. Desfazer é só do dono (T-005).
- **D23 (consultoria suspensa, decisão do dono de 30/12):** suspensa (`ContaLocalRepositorio.suspensaSql`) não grava conversa: o webhook
  responde 200 sem guardar o evento, e o que estava na caixa é apagado sem ser lido. O que chega durante a suspensão não é recuperado.
  `account_update` segue valendo. Edição e apagamento feitos pelo contato durante a suspensão também não são aplicados. A suspensão
  bloqueia o envio: enviar e reenviar dão 409 `WHATSAPP_CONSULTORIA_SUSPENSA`, o que estava na fila vira "Não enviada" (`SUSPENSA`) e
  `GET /whatsapp/conversas/situacao` responde `SUSPENSA`.
- **D24 (conta e aplicativo, pendências do PR 1):** `PARTNER_REMOVED` com `phone_number` derruba só a conexão daquele número (com ou sem
  o nono dígito); sem o número no evento ou na conexão, derruba todas as da conta, como antes. A conexão com token manda
  `appsecret_proof` (HMAC do token com o app secret) nas duas chamadas, para a Meta recusar token de outro aplicativo. *A confirmar com o
  número de teste.*
- **D25 (caixa e anonimização):** anonimizar tira dos eventos ainda não aplicados só o que é daquela pessoa (telefones e id de usuário);
  o que é de outra continua na caixa. Evento vencido continua sendo apagado mesmo com a chave desligada.
- **D26 (tela):** colunas lado a lado no computador; a lista fica entre 320 e 440 px, o balão para em 640 px, as mensagens e o campo
  ocupam a conversa inteira (regra "sem faixa vazia"; em 01/01 saiu o teto de 1040, que deixava faixa a partir de 1920), e
  "Sobre o aluno" (T-005) entra como terceira coluna a partir de 1280 px de área.

## O que a documentação da Meta diz (conferido em 29/12/2026)
- Coexistência exige ser **Provedor de Tecnologia** ou **Parceiro de Soluções**, com acesso avançado a `whatsapp_business_messaging` e
  `whatsapp_business_management` pela Análise do App. App WhatsApp Business 2.24.17 ou mais novo. Taxa fixa de 20 mensagens por segundo.
- Cadastro Incorporado: v2 e v3 ficaram obsoletas em 15/10/2026; vale a v4 (v5 em prévia pública). Coexistência:
  `featureType: whatsapp_business_app_onboarding` (na v5 já vem ligada); o retorno é `FINISH_WHATSAPP_BUSINESS_APP_ONBOARDING` com
  `waba_id`; troca do código em `GET /oauth/access_token`, depois `POST /{waba_id}/subscribed_apps`. Sem registrar o número.
- Campos de webhook: `messages`, `account_update`, `history`, `smb_app_state_sync`, `smb_message_echoes`. Carga de até **3 MB**,
  reentrega por até 7 dias, repetida e fora de ordem.
- Sincronização (PR 4): `POST /{phone_number_id}/smb_app_data` com `sync_type` `smb_app_state_sync` e depois `history`, **uma vez cada**,
  em até **24 horas** (senão desconectar e conectar de novo). Histórico de até 180 dias, fases 0 a 2, `chunk_order` e `progress` (100 =
  fim); recusa vem como erro 2593109; mídia chega como `media_placeholder` e só as dos últimos 14 dias vêm depois.
- Janela de 24 horas: só mensagem recebida **depois** da integração abre; o que sai pelo celular não abre nem estende.
- `account_update` de coexistência: `PARTNER_REMOVED` (`value.waba_info.waba_id`; `entry.id` é o parceiro; `disconnection_info.reason`,
  como `PRIMARY_INACTIVITY` após cerca de 14 dias sem o celular), `ACCOUNT_OFFBOARDED` e `ACCOUNT_RECONNECTED` (`entry.id` é a conta),
  `ACCOUNT_RESTRICTION`, `ACCOUNT_VIOLATION`, `DISABLED_UPDATE` e `ACCOUNT_DELETED`.
- O WhatsApp para Windows e para WearOS deixa de funcionar; mensagens temporárias, visualização única e listas de transmissão são
  desligadas no app.
- A conferir com o número de teste: `GET /{waba_id}/phone_numbers` com `display_phone_number`.
- ✓ Prazo da `v23.0` conferido em 02/01/2027 em `developers.facebook.com/docs/graph-api/changelog/versions`: vale até **08/10/2027**.
  Não mudou no código. Antes dessa data, trocar em `MetaCliente.VERSAO_DA_API` e `MetaDeMidia.VERSAO_DA_API`.

## Banco
- V632 e V633 (PR 2; eram V640/V641, V620/V621 e, antes, a V451; classificador: `compativel`) e V634 `whatsapp_midia` (T-003; era V642): `whatsapp_conversas_evento` (caixa do webhook) com a coluna
  `whatsapp_conversas_conexao.recebe_desde` (`NOT NULL DEFAULT now()`, desde quando a mensagem é aceita), e `whatsapp_conversas_envio`
  (fila de envio). Uma tabela nova com FK por arquivo.
- V441 `whatsapp_conversas_conexao`, V442 `whatsapp_conversa`, V443 `whatsapp_mensagem`: já na `main` (PR 1), **não renumerar nem editar**;
  só tabelas novas (classificador: `compativel`). Texto só em `texto_cifrado`; telefone e nome do contato em claro, como no cadastro do aluno (a busca e o
  casamento precisam deles).
- Mídia, histórico e contatos escondidos entram nos PRs que os usam. Índice novo nestas três tabelas,
  depois do merge, sai `quebra`.

## Contrato
`✓` = entregue no PR 1. Todas as rotas: sem a chave, 503; recurso de outra consultoria, 404; `Cache-Control: no-store`; texto, telefone e
nome nunca no endereço.

### Conexão (PR 1)
- ✓ `GET /whatsapp/conversas/conexao` (Administrador) → `{situacao, motivo, numeroExibicao, conectadaEm, desconectadaEm, versao,
  conexaoManual}`. `situacao`: `NAO_CONECTADA`, `CONECTANDO`, `TRAZENDO`, `CONECTADA`, `ATENCAO`, `DESCONECTADA`, `ERRO`.
- ✓ `PUT /whatsapp/conversas/conexao` `{phoneNumberId, wabaId, accessToken, versao}` → o mesmo corpo. 403
  `WHATSAPP_CONEXAO_MANUAL_DESLIGADA`; 422 `WHATSAPP_INVALIDO` ou `WHATSAPP_CONEXAO_RECUSADA` (a Meta não confirmou); 409
  `WHATSAPP_NUMERO_EM_USO` (sem dizer de quem) ou `CONFLITO_EDICAO`.
- ✓ `DELETE /whatsapp/conversas/conexao?versao=` → 204, também sem conexão.
- PR 7: `POST /whatsapp/conversas/conexao/inicio` (`state` de uso único, do mesmo usuário e consultoria, hash no banco) e
  `POST /whatsapp/conversas/conexao/cadastro` `{codigo, state, wabaId}`.

### Conversas (✓ PR 2; VER, salvo indicação)
- ✓ `GET /whatsapp/conversas?filtro=TODAS|NAO_LIDAS|ALUNOS|INTERESSADOS|SEM_CADASTRO&cursor=` → `{conversas, proximoCursor}` (30, sem as
  arquivadas) e `POST /whatsapp/conversas/buscar` `{termo}` (nome ou telefone; até 30, com as arquivadas). Item: `{id, nome, telefone,
  vinculo: ALUNO|INTERESSADO|SEM_CADASTRO, alunoId, inscricaoId, previa{tipo, texto, daConsultoria, apagada}, ultimaMensagemEm, naoLidas,
  arquivada, respostaLivreAte, sugestoes[{inscricaoId, nome, jaEhAluno}]}` (`sugestoes` só no `GET /{id}`, em conversa sem cadastro e
  com `INSCRICAO_LER`; na lista vem vazia).
- ✓ `GET /whatsapp/conversas/contadores` → `{naoLidas}` (conversas); `GET /whatsapp/conversas/situacao` → `{situacao, usoDoMes{enviadas,
  gratis: 1000, estimativa: true}}`.
- ✓ `GET /whatsapp/conversas/{id}`; `GET /whatsapp/conversas/{id}/mensagens?antes=` (50, `antes` = cursor da resposta) ou `?depois=`
  (instante `sincronizadoAte`; até 200 mudadas, o app junta pelo `id`) → `{mensagens, antes, sincronizadoAte}`. Mensagem: `{id,
  idDoAparelho, origem: CONTATO|APP|CELULAR|AVISO, tipo, situacao: RECEBIDA|ENVIANDO|ENVIADA|ENTREGUE|LIDA|NAO_ENVIADA|CONFERIR, motivo,
  texto, autorId, autorNome, respondeA, importada, enviadaEm, editadaEm, apagadaEm}`.
- ✓ RESPONDER: `POST /whatsapp/conversas/{id}/mensagens` `{idDoAparelho, texto (até 4096), respondeA}` → a mensagem `ENVIANDO`
  (idempotente por `idDoAparelho`; 409 `WHATSAPP_ENVIO_REPETIDO` se o id é de outra conversa, `WHATSAPP_DESCONECTADO`,
  `WHATSAPP_FORA_DA_JANELA`; 422 `WHATSAPP_SEM_TELEFONE`, `WHATSAPP_INVALIDO`) e `POST .../mensagens/{mensagemId}/reenviar`.
- ✓ `PUT /whatsapp/conversas/{id}/lida` e `/nao-lida` (204); RESPONDER: `/arquivada` `{arquivada}` (204).
- PR 3: `GET /whatsapp/conversas/{id}/mensagens/{mensagemId}/midia` → endereço curto do bucket, pedido no toque.
- ✓ RESPONDER e `INSCRICAO_LER`: `PUT /whatsapp/conversas/{id}/vinculo` `{inscricaoId}` → a conversa ligada. Só aceita o que está em
  `sugestoes` (o resto é 404) e não troca vínculo existente; audita `WHATSAPP_CONVERSA_VINCULADA`.
- ✓ T-005: o mesmo `vinculo` com `{alunoId}` ou outra inscrição (escolha livre; `{}` desfaz, só o dono), `esconder`, `sobre`,
  `interessado` e `por-cadastro`.
- ✓ `DELETE /{id}` e `DELETE /{id}/esconder` (RESPONDER) e `?filtro=ESCONDIDAS` (D27 e D28). Apagar tudo de uma vez não foi feito.
- PR 6: `GET /whatsapp/conversas/modelos`, `POST /whatsapp/conversas/{id}/modelos`; o prazo da janela vem em `respostaLivreAte`.
- Como a tela se atualiza: consulta periódica pelo cursor `depois`, só com a tela visível (sem biblioteca nova); a tela escolhe o
  mecanismo que o app já usa.
- **D27 (apagar e retenção, decisão do dono):** conversa de quem não é aluno sai sozinha 180 dias depois da última mensagem (dias de
  Brasília; reação conta; `ConversasRetencao`, 3h50, também com a chave desligada) ou no botão **Apagar conversa** (`DELETE /{id}`,
  RESPONDER e só quem conectou o número). "É aluno" = ligada a ele, à inscrição que virou aluno ou com o telefone de um aluno
  (`VinculoDasConversas.deAluno`; 409 `WHATSAPP_CONVERSA_DE_ALUNO`): essa fica até o cadastro ser excluído ou anonimizado. Saem as
  mensagens, os arquivos do bucket e, no botão, o que a caixa ainda não aplicou. Auditoria `WHATSAPP_CONVERSA_APAGADA`, só com o id.
- **D28 (escondidas, decisão do dono):** `GET ?filtro=ESCONDIDAS` e `DELETE /{id}/esconder` (`WHATSAPP_CONVERSA_REEXIBIDA`), só de
  quem conectou. Pela D13, quem herda o número herda também as escondidas.
- **D20 (telas):** uma rota só, `/treinador/mensagens`. A conversa aberta, a busca e o rascunho ficam na memória: nada vai a endereço,
  título de aba ou aparelho, então recarregar a página volta para a lista. *A confirmar.*
- **D21 (portão no app):** `podeNaSessao` (`dominio/permissoes`) responde falso às duas permissões com a chave desligada ou em sessão de
  suporte: menu, atalho do Perfil, aba, Ajuda, editor de perfis, rota e contador somem juntos e nenhum pedido sai.
- **D22 (fora das 24 horas):** o campo dá lugar ao motivo, a "Escolher modelo" (T-006) e a "Continuar no celular" (`wa.me` só com o
  número, sem o texto digitado). O texto já digitado não se perde.
  Modelos entram no T-006.

- ✓ Push: texto fixo "Nova mensagem", sem nome nem conteúdo.

## Contrato das próximas partes (T-003 a T-007)
Escrito em 30/12 sobre `mensagens-telas` + lote 6. Uma branch por parte, sobre a T-002.

**Regras para todas**
- Migration só com **tabela nova** (coluna ou índice nas tabelas das conversas sai `quebra`), uma por arquivo, no número reservado.
  **A CI recusa número menor ou igual à maior da `main`:** se a ordem de merge não for V632, V633, V634, T-004 ... T-007 (ou se entrar antes
  outra frente com número maior), renumere no merge e acerte os totais (hoje 299; os números de T-004 a T-007 são provisórios).
- Cada parte cria os próprios controller, service, DTOs, classe da Meta, teste Java, `app/src/dominio/*`, componente e spec e2e. Nada
  novo em `ConversasController`, `ConversasDtos` ou `e2e/mensagens.spec.ts`, salvo o dono abaixo.
- Toda conversa é achada por `ConversasService.visivel`/`paraAlterar` (nunca `findById`): 404 para quem não vê. Rota nova com
  `/whatsapp/conversas/{id}` já passa pela trava dos próprios alunos.
- Meta: `MetaCliente.graph(token, caminho, json)` (GET sem corpo, POST com; resposta JSON até 512 KB) e `FalhaNaMeta`. Binário
  (baixar e subir mídia) é cliente próprio da T-003. Ninguém edita `MetaCliente` nem `MetaFalsa`: no teste,
  `META.responder(trechoDoCaminho, status, json)`.
- **Só o integrador** edita: totais de migration, `ArquiteturaTest`, `ExportacaoService`, `PrivacidadeDtos`, `CatalogoPermissoes`,
  `application*.yml`, `.env.example`, compose, `ajuda/conteudo.ts` e o JSON gerado, `acoesAuditoria.ts`,
  `categoriasDeAuditoria.ts`, `e2e/sem-faixa-vazia/*`, `docs/regras/` e este plano. A parte entrega o trecho pronto no relatório.
- `app/src/api/rotas.ts` e `tipos.ts`: cada parte acrescenta só embaixo da própria âncora (`// Mensagens · T-00x`).

| Parte | Tabela (migration) | Rotas novas (`/whatsapp/conversas`) | Só ela escreve (além dos arquivos novos) |
|---|---|---|---|
| T-003 mídia | `whatsapp_midia` (V634) | `GET /{id}/mensagens/{mensagemId}/midia` (VER) → `{url, expiraEm}`; `POST /{id}/midias` (RESPONDER) `{idDoAparelho, tipoMime, bytes, nome, legenda}` → `{mensagemId, urlDeEnvio}`; `POST /{id}/midias/{mensagemId}/concluir` → `Mensagem` | `AnexosDasMensagens`, `AplicadorDeEventos`, `PrivacidadeDasConversas`, `ConteudoDeMidia.tsx`, `anexos.tsx`, `Mensagens.tsx` |
| T-004 antigas | `whatsapp_conversas_sincronizacao` (migration acima da V670) | `GET /historico` (VER) → `{situacao: NENHUMA\|PEDIDA\|TRAZENDO\|CONCLUIDA\|RECUSADA\|FALHOU, progresso, fase, contatos, conversas}`; `POST /historico` (Administrador, até 24 h da conexão) | `RecebimentoDaMeta`, `ConversasDaFila`, `FilaDasConversas`, `TrazendoAsAntigas.tsx` |
| T-005 sobre | `whatsapp_conversa_escondida` (V670) | `GET /{id}/sobre` (VER); `PUT /{id}/vinculo` `{alunoId}` ou `{inscricaoId}` ou vazio (desfaz); `POST /{id}/esconder`; `POST /{id}/interessado`; `POST /por-cadastro` `{alunoId\|inscricaoId}` → `{conversaId}` | `ConversasController`, `ConversasService`, `ConversasDtos` (menos `MensagemResponse`), `VinculoDasConversas`, `Conversa`, `ConversaRepository`, `SobreAConversa.tsx`, `ConversaAberta.tsx`, `ListaDeConversas.tsx`, `TelaMensagens.tsx`, os "Abrir WhatsApp" da ficha e de Interessados |
| T-006 responder | `whatsapp_resposta_pronta` (migration acima da V670) | `GET\|POST /respostas`, `PUT\|DELETE /respostas/{respostaId}` (RESPONDER); `GET /modelos`; `POST /{id}/modelos` `{idDoAparelho, nome, idioma, variaveis}` → `Mensagem` | `Resposta.tsx`, `respostasProntas.tsx`, `Mensagem` (fábrica do `MODELO`) |
| T-007 conectar | `whatsapp_conversas_cadastro` (migration acima da V670) | `POST /conexao/inicio` → `{state, appId, configId}`; `POST /conexao/cadastro` `{codigo, state, wabaId, phoneNumberId}` → conexão (Administrador) | `ConexaoDeConversasService`, `ConexaoDeConversasController`, `ConexaoDeConversas`, `ConversasProperties`, `configurar.tsx`, `AntesDeConectar.tsx` |

**Pontos de encaixe já criados**
- Envio por tipo: `conversas/EnvioPorTipo` (bean com `tipo()` e `preparar(...)`; o texto fica na própria fila). T-003 e T-006
  acrescentam o bean delas, sem tocar na fila. Só o tipo `MODELO` sai fora das 24 h; `ConversasService.exigirConexao` é a checagem
  sem a janela.
- `Mensagem.doApp(..., tipo)` para mídia; a fábrica do `MODELO` é da T-006, que pode usar a mesma.
- `AnexosDasMensagens.de(mensagens)` preenche `Mensagem.midia` (hoje sempre nula); só a T-003 muda o record.
- `ConversasConectadas` (evento publicado ao conectar): a T-004 ouve com `@TransactionalEventListener`, sem editar a T-007.
- App: `anexos.tsx` (`useAnexos` para o botão + e `BotaoDeAudio`, chamados pela T-006), `respostasProntas.tsx` e `configurar.tsx`
  (botões do topo), `TrazendoAsAntigas.tsx`, `SobreAConversa.tsx` (terceira coluna a partir de 1280 px de área), `AntesDeConectar.tsx`.

**O que cada uma precisa garantir**
- T-003: bucket privado por endereço assinado (padrão de `fotos/ArmazenamentoS3`), nome do objeto sem dado pessoal, sem metadados,
  tipos e tamanhos limitados pela documentação da Meta; anonimizar, excluir conta e exportar levam os objetos. Gravar áudio pede
  biblioteca (não há `expo-audio`): **avisar o dono antes**; sem o ok, o microfone não aparece.
- T-004: histórico não gera não lida nem push; `importada = true`; usa `AplicadorDeEventos.aplicar` sem editá-lo. Entra nas mesmas
  tabelas, então a LGPD já o cobre. `smb_app_state_sync` só atualiza nome de conversa que existe.
- T-005: a escondida sai de `VISIVEL` e não gera push; sem cadastro continua só do dono; cada bloco do "Sobre" pede a permissão da
  rota de origem (ficha, financeiro, agenda, dado sensível); abrir a conversa a partir da ficha sem id no endereço (memória).
- T-006: prazo do servidor; variável vazia recusa (nunca sai "{plano}"); exercício, refeição, link e compromisso viram texto no campo
  para a pessoa revisar, sem rota nova. "Aviso automático" (`Origem.AVISO`, imagem 1) **ainda não é gravado por ninguém**: é dela, quando
  o número dos avisos for o mesmo das conversas; se não couber, anotar como fora.
- T-007: o cadastro incorporado passa pela mesma troca de dono da D13 (`passarDeDonoDesativado`, com a auditoria); `state` de uso único, do mesmo usuário e consultoria, só o hash; token nunca volta. "Antes de conectar" leva, além da imagem,
  "O WhatsApp para Windows deixa de funcionar" e "Mensagens temporárias e de visualização única são desligadas". "1.000 por mês grátis"
  vale (preços da Meta lidos em 30/12: 1.000 mensagens de serviço por número, por mês). O Cadastro Incorporado carrega o SDK da Meta na
  web (script de terceiro): conferir a CSP do proxy e avisar o dono.

## Passos
| ID | Passo | Depende | Situação | Aceitação | Evidência |
|---|---|---|---|---|---|
| T-001 | Plano, chave, banco e conexão (token manual, `account_update`) | — | Feito, falta revisão separada | Testes de isolamento e permissão verdes | 29/12, sem commit: 127 testes das classes da área verdes (`mvn test` filtrado; a lista de descrições do Flyway foi corrigida e a classe rodou de novo) |
| T-002 | Receber e enviar texto, lista e conversa | T-001 | Feito, falta revisão separada | Webhook repetido, fora de ordem e de número desconhecido não duplica nem derruba; anonimizar, excluir conta e exportar cobrem as conversas | 29/12, sem commit: `mvn test` filtrado, 244 testes das classes da área; 4 falharam (texto cifrado sem a consultoria na conversa nova, 3; lista de seções omitidas na exportação, 1), corrigidos e as 2 classes rodaram verdes. 01/01/2027, com a `main` `36f621a9c` juntada, sem commit: 440 testes Java das classes ligadas com 2 falhas (SQL nativo da D13 e telefone fictício do teste do `PARTNER_REMOVED`), corrigidas; `ArquiteturaTest` e `Conversas*` rodaram de novo, verdes. Typecheck, lint, jest relacionado (16455), e2e das telas mexidas (253, 2 pulados) e, depois dos ajustes da tela, `mensagens.spec.ts` (43), chave desligada e sem permissão 120 vezes e a guarda de faixa das Mensagens (10) |
| T-002b | Telas: lista e conversa com texto | T-002 | Feito, falta revisão separada | Com a chave desligada ou sem permissão nada aparece e nenhum pedido sai; nada da conversa em endereço, título ou aparelho | 29/12, sem commit, sobre `b31043c70`: `e2e/mensagens.spec.ts` 37 verdes (390, 1280, 1440 e 1920 px; claro e escuro; API simulada); guarda de faixa vazia, ⓘ da tela e menu no PC, 33 verdes; jest relacionado, 437 verdes; `FerramentasDeAjudaTest`, 5 verdes. Não visto: iOS e Android, temas areia e contraste alto, API de verdade. Capturas fora do repositório |
| T-003 | Mídia | T-002 | Escrita (`be3e6454a`) e juntada à `main`; o botão de anexar (`useAnexos`) ainda não está em nenhuma tela, entrou no "+" do T-006; falta revisão separada | Bucket privado, sem metadados, tipos e tamanho limitados | — |
| T-004 | Conversas antigas | T-002 | Escrita, sem commit; falta compilar, testar e revisão separada | Três fases fora de ordem, recusa, reinício no meio | V672 e V676. Só eslint no app; testes escritos e não rodados. Histórico de quem foi removido não volta. **Sem teste:** 500 conversas com 50.000 mensagens |
| T-005a | Inscrição como sugestão que o dono liga (D19) e consultoria suspensa sem gravar (D23) | T-002b | Feito, falta revisão separada | Só aluno liga sozinho; suspensa não guarda evento; outra consultoria segue recebendo | 30/12, correções da revisão sem commit: 119 testes Java (`Conversas*`, `WhatsApp*`, `Privacidade*`, `ExclusaoDeConta*`, `ArquiteturaTest`) e `dominio/mensagens` (15) verdes. Antes, em `b8839a073`: 98 testes Java (`Conversas*`, `WhatsApp*`, `ArquiteturaTest`, `FerramentasDeAjudaTest`) e `e2e/mensagens.spec.ts` (39) verdes; capturas a 390 e 1280 px, tema claro |
| T-005 | Sobre o aluno, sem cadastro, ficha e Interessados (com a escolha livre do vínculo e desfazer) | T-002 | Escrita (`ef32f3989`) e juntada à `main`; falta revisão separada. O "Abrir WhatsApp" da lista de alunos segue fora do app | Sem cadastro só o dono vê; dois com o mesmo número, pergunta; cada bloco pede a permissão da origem | 02/01/2027, no merge com a `main`: typecheck e eslint dos arquivos mexidos; jest relacionado (281 suítes) e o que lê arquivos (29 suítes); 126 testes Java (`Conversas*`, push, Flyway, papéis, trava dos próprios, `Privacidade*`, `ExclusaoDeConta*`, `ArquiteturaTest`, ajuda). **E2e não rodou** (`pesado.sh` deu 75): fica para a CI. Depois, com a `main` `aba82abae` (V639) juntada: typecheck, eslint, os 29 jest que leem arquivos e 53 testes Java (`ConversasSobreIntegrationTest`, Flyway, papéis, `ArquiteturaTest`, ajuda) |
| T-006 | Botão +, respostas prontas e 24 horas | T-002 | Escrita, sem commit; falta compilar, testar e revisão separada. "Aviso automático" ficou fora | Prazo do servidor; nunca sai "{plano}" | V673 e V674. Só eslint no app |
| T-007 | Embedded Signup e Configurar | T-002 | Escrita, sem commit; falta compilar, testar, revisão separada e os passos do dono | `state` de uso único; token nunca devolvido | V675. Só eslint no app; a Meta é simulada nos testes |

## Cuidados
- Texto, telefone, nome e mídia nunca em log, auditoria, endereço, push ou erro; texto cifrado no banco.
- ✓ Retenção da conversa de um interessado apagado: sem cadastro, cai na D27.
- ✓ O envio à Meta roda fora da thread única dos jobs agendados (`ConversasDaFila`: cron, uma rodada por vez).
- ✓ T-002b: `WHATSAPP_CONVERSAS_VER` e `_RESPONDER` ficam fora do editor de perfis enquanto a chave estiver desligada.
- Antes de ligar: o proxy de produção (Caddy, no repositório da Central) precisa aceitar 3 MB em `/publico/whatsapp/meta`.
- ✓ O download e a remoção da mídia (`MidiaDaFila`) também.
- Antes de ligar: o bucket de produção aceitar CORS de GET da origem do app e estar em `connect-src` e `media-src` da CSP.
- Antes de ligar: no webhook, quem envia o começo de um corpo grande e se cala só cai no tempo de conexão do Tomcat (o prazo de 10 s é
  visto a cada pedaço que chega); avaliar limite no proxy.
- Limite aceito: falha definitiva da Meta (inclui token recusado) desiste do arquivo; a mensagem fica "Veja no celular".
- Antes de ligar: conferir com o número de teste os formatos de edição, apagada e eco do celular (`AplicadorDeEventos`), escritos sem
  exemplo conferido.
- ✓ A anonimização também limpa a caixa do webhook (D25).
- ✓ Contato escondido segue guardando mensagem e volta pelo filtro Escondidas (D28).
- Desfazer uma importação apaga o aluno sem olhar as conversas: a dele fica sem cadastro e passa a valer a D27.
- ✓ Decisões do dono de 30/12: só aluno vincula sozinho (D19) e consultoria suspensa não grava conversa (D23).
- Contato que a Meta só identifica por `user_id` (sem telefone) não recebe resposta nem é achado pela anonimização (vínculo à mão no PR 5).
- Não assinar `history` nem `smb_app_state_sync` na Meta antes do PR que os processa (`smb_message_echoes` já é tratado desde o PR 2).
- ✓ Retenção decidida (D27).
- Proposta para o aviso de privacidade (mostrar ao Gustavo; `Termos.VERSAO` não muda): "Se o seu profissional ligar o WhatsApp dele ao
  Overtraining, as mensagens que você trocar com o número dele, inclusive as anteriores que o WhatsApp permitir sincronizar, ficam
  guardadas na conta da consultoria, com o texto cifrado, para ele e a equipe autorizada responderem. Elas entram na exportação dos seus
  dados e são apagadas quando o seu cadastro é anonimizado. Se você não é aluno, a conversa é apagada 180 dias depois da última
  mensagem, ou antes, se o profissional apagar. Não usamos essas conversas em inteligência artificial."

**Da revisão do PR 1, antes de ligar a chave:**
- ✓ `PARTNER_REMOVED` compara o número (D24).
- ✓ Token de outro aplicativo é recusado pelo `appsecret_proof` (D24); conferir com o número de teste.
- ✓ PR 2: a subida confere se as chaves cobrem os tokens, textos e eventos gravados (`VerificacaoDasConversas`).

## Meta, variáveis e teste com o número de teste
- App da Meta (o mesmo dos avisos): produto WhatsApp; URL de retorno `https://<domínio da API>/publico/whatsapp/meta` com o verify token;
  assinar `account_update`, `messages` e `smb_message_echoes`; publicar o app.
- Variáveis: `TREINOS_WHATSAPP_CONVERSAS_HABILITADO`, `_CHAVES` (`id:base64` de 32 bytes), `_CHAVE_ATIVA`, `_TOKEN_MANUAL`,
  `TREINOS_WHATSAPP_META_APP_SECRET`, `TREINOS_WHATSAPP_META_VERIFY_TOKEN`. Nenhuma tem valor no git.
- Teste: no painel do app, WhatsApp › Configuração da API, pegue o número de teste, o Phone Number ID, o ID da conta e um token; com a
  chave e o token manual ligados, `PUT /whatsapp/conversas/conexao` como Administrador. Mande mensagem ao número de
  teste e responda em `/treinador/mensagens`. Desligue o token manual depois do teste.
- Produção (antes do PR 7): verificação da empresa, Provedor de Tecnologia, Análise do App e a configuração do Cadastro Incorporado
  (`config_id`).

## Passos do dono (T-004 a T-007)
1. Meta: Provedor de Tecnologia e Análise do App (acesso avançado a `whatsapp_business_messaging` e `whatsapp_business_management`).
2. Login do Facebook para Empresas: criar a configuração do Cadastro Incorporado (`config_id`) com **token que não expira** e
   cadastrar o domínio do app em domínios permitidos e endereços de retorno.
3. Depois do deploy: assinar também os campos `history` e `smb_app_state_sync` no webhook.
4. Variáveis `TREINOS_WHATSAPP_CONVERSAS_APP_ID` e `_CONFIG_ID` (sem elas o botão "Conectar WhatsApp" não abre o cadastro).
5. CSP do proxy (não alterada): liberar o script de `https://connect.facebook.net`, o quadro de `https://www.facebook.com` e o que o
   navegador acusar em `connect-src`.

## Retomada
- Feito: PR 1 (ramo `mensagens-servidor`), PR 2 (ramo `mensagens-conversas`), telas (ramo `mensagens-telas`, `cfb170c9e`) e, no ramo
  `mensagens-t002` (30/12, sobre o lote 6, sem commit): merge das telas, pendências do PR 1 (D24), caixa na anonimização (D25), push só a
  quem vê, pontos de encaixe e o contrato de T-003 a T-007. V620 e V621 mantidas, total 275.
- 01/01/2027: `main` juntada (sem commit), V620/V621 renumeradas para V640/V641 (total 280), reservas de T-003 a T-007 movidas para
  V642 a V646 e D13 resolvida.
- 02/01/2027: `main` (até V628) juntada com a T-003; V640/V641/V642 renumeradas para V632/V633/V634 (total 294); `conversas.FilaDaMidia` no
  `ArquiteturaTest`; Mensagens nos atalhos do Perfil e no mapa de ícones das telas.
- 02/01/2027, verificação sobre a junção (sem commit): typecheck, lint (0 erros), jest de `dominio/` e das áreas tocadas, 225 testes Java da área
  (as duas classes corrigidas rodaram de novo, sozinhas) e os specs `mensagens`, `mensagens-midia`, `mensagens-voz`, menu, Ajuda e sem faixa vazia. O
  `be3e6454a` derrubava a conversa no app exportado (`ui/lucideUsados.ts` sem `Mic`) e a foto vinha direto do bucket, que a CSP barra: agora é `blob:`
  (`ui/ImagemProtegida`).
- 02/01/2027: os 6 achados da revisão de segurança corrigidos (webhook lento, memória e teto no envio, arquivo órfão no bucket, chave
  do nome do arquivo, falha definitiva da Meta, Ajuda). Sem commit. **Falta compilar e rodar** `ConversasMidiaIntegrationTest` e
  `WhatsAppWebhookControllerTest` depois da correção (PC sem memória); antes dela, 5 testes de integração falharam.
- **Antes de ligar a chave:** o bucket de produção precisa aceitar CORS de GET da origem do app e estar em `connect-src` e `media-src` da CSP.
- 02/01/2027, ramo `mensagens-antes-de-ligar` (sobre `93be0503e`, sem commit): as pendências "antes de ligar" que eram só código
  (marcadas com ✓). Rodaram: `FilasForaDaThreadDosJobsTest` (direto com `javac`/`java`, sem Maven; falhou antes e passou depois),
  jest afetado, `tsc` e eslint dos arquivos mexidos. **Ficam para a CI:** esse teste pelo Maven (`pesado.sh` deu 75) e, não
  tentados por falta de memória (4 GB livres), `Conversas*`, `FerramentasDeAjudaTest`, `ArquiteturaTest` e os 8 e2e diretos
  (`mensagens`, `mensagens-midia`, `mensagens-voz`, `botao-marcar-centro`, `cadastro-aluno`, `cadastro-com-confirmacao`,
  `larguras-ajustes-cadastro-lembretes`, `tutorial-painel`).
- 02/01/2027, ramo `mensagens-apagar-e-escondidas` (da `origin/main`, sem commit, sem migration): D27 e D28; a D13 já existia e tem
  teste. Rodaram antes da ordem de não testar no PC: 71 de 72 testes Java (o de retenção de 180 dias parou na preparação, já
  corrigida), jest afetado, `tsc` e eslint. **Sem nenhuma execução:** a regra dos 180 dias, a ordem dono antes de aluno no apagar e o
  número cru na caixa (não compilados), `FerramentasDeAjudaTest`, `Privacidade*`, `ExclusaoDeConta*` e o fim dos e2e. Só entra com a CI
  verde e revisão independente (permissão e LGPD).
- **No merge:** se a `main` já tiver migration acima de V632, renumerar as três antes, com os totais nos testes.
- Próximo passo: revisão independente (migrations, tenant, permissão, webhook e LGPD) e fila de lotes.
  `lint`, `jest` inteiro e `mvn verify` inteiro ficam para o lote.
- 02/01/2027, ramo `mensagens-t004-t007` (sobre `03d1edb85`, sem commit): T-004, T-006 e T-007, com V672 a V676 (total 307). **Nada
  compilado nem testado** (só eslint em `app/`): Java, `tsc`, jest, e2e e as migrations ficam para a CI. Specs tocados:
  `mensagens.spec.ts` e a guarda de faixa das Mensagens (`sem-faixa-vazia/dados-b`). Meta lida em 02/01/2027.
  - Antigas: pedidas sozinhas só no cadastro pela Meta (no token manual, só `POST /historico`); aceitas só se pedidas; aplicadas por
    conversa, 200 mensagens por transação; modelo não conta nas 1.000 grátis.
  - Modelos: só os aprovados que o app consegue preencher por inteiro.
  - Cadastro: só na web (Android, iOS e Desktop não mostram o botão), em dois toques para o navegador não barrar a janela.
  - Histórico e contatos andam numa pista própria do job, sem segurar o que chega ao vivo nem o envio.
  - Histórico de quem foi removido (anonimização, "Excluir minha conta", "Apagar conversa") não volta: só o hash com chave fica
    (V676). Vale para o número com e sem o nono dígito, o id de usuário e, no histórico, os 8 últimos dígitos.
  - Limites conhecidos: o progresso pode parar antes de 100 (fica em `TRAZENDO`); histórico que chegue com a consultoria suspensa se
    perde; modelo que falhou é reenviado pelo "Tentar de novo".
- Vale enquanto: a documentação da Meta acima (29 e 30/12/2026) e o lote 6 como base. V441 a V443 são definitivas (já na `main`).

## Antes de ligar a chave (revisão da #692, 02/01)

- ✓ "Abrir WhatsApp" só vai para as Mensagens com o número conectado (`CONECTADA`, `TRAZENDO` ou `ATENCAO`, pela
  `GET /whatsapp/conversas/situacao` guardada na sessão; carregando, com erro ou em outra situação, abre o `wa.me`).
- ✓ Com a trava "só os próprios alunos", o vazio diz "Nada marcado na sua agenda".
