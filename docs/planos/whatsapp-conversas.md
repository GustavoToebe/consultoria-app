# Mensagens: o WhatsApp do treinador dentro do app

Situação: Em andamento · Onde: worktree `consultoria-app-mensagens`, ramo `mensagens-servidor` · Atualizado: 29/12/2026 (base `357474ad4`, sem commit)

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
- A conferir com o número de teste: `GET /{waba_id}/phone_numbers` com `display_phone_number`. A Graph API segue `v23.0`
  (`MetaCliente.VERSAO_DA_API`); os exemplos novos usam `v27.0`. Conferir o prazo da `v23.0` antes de ligar.

## Banco
- V441 `whatsapp_conversas_conexao`, V442 `whatsapp_conversa`, V443 `whatsapp_mensagem`: números **provisórios**, só tabelas novas
  (classificador: `compativel`). Texto só em `texto_cifrado`; telefone e nome do contato em claro, como no cadastro do aluno (a busca e o
  casamento precisam deles).
- Caixa de eventos, fila de envio, mídia, histórico e contatos escondidos entram nos PRs que os usam. Índice novo nestas três tabelas,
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

### Conversas (PR 2 em diante; o formato fino fecha no PR 2)
- `GET /whatsapp/conversas?filtro=TODAS|NAO_LIDAS|ALUNOS|INTERESSADOS|SEM_CADASTRO&cursor=` e `POST /whatsapp/conversas/buscar` (nome ou
  telefone no corpo).
- `GET /whatsapp/conversas/contadores` → `{naoLidas}`; `GET /whatsapp/conversas/situacao` (quem só vê: conectado e uso do mês).
- `GET /whatsapp/conversas/{id}`; `GET /whatsapp/conversas/{id}/mensagens?antes=&depois=` (cursor).
- `POST /whatsapp/conversas/{id}/mensagens` `{idDoAparelho, texto, respondeA}` (idempotente por `idDoAparelho`);
  `POST /whatsapp/conversas/{id}/mensagens/{mensagemId}/reenviar`.
- `PUT /whatsapp/conversas/{id}/lida`, `/nao-lida`, `/arquivada`.
- PR 3: `GET /whatsapp/conversas/{id}/mensagens/{mensagemId}/midia` → endereço curto do bucket, pedido no toque.
- PR 5: `PUT /whatsapp/conversas/{id}/vinculo` `{alunoId | inscricaoId}`, `POST /whatsapp/conversas/{id}/esconder`, apagar tudo.
- PR 6: `GET /whatsapp/conversas/modelos`, `POST /whatsapp/conversas/{id}/modelos`; o prazo da janela vem em `respostaLivreAte`.
- Como a tela se atualiza: consulta periódica pelo cursor `depois`, só com a tela visível (sem biblioteca nova); conferir no PR 2 o
  mecanismo que o app já usa.
- Push (PR 2): texto fixo "Nova mensagem", sem nome nem conteúdo.

## Passos
| ID | Passo | Depende | Situação | Aceitação | Evidência |
|---|---|---|---|---|---|
| T-001 | Plano, chave, banco e conexão (token manual, `account_update`) | — | Feito, falta revisão separada | Testes de isolamento e permissão verdes | 29/12, sem commit: 127 testes das classes da área verdes (`mvn test` filtrado; a lista de descrições do Flyway foi corrigida e a classe rodou de novo) |
| T-002 | Receber e enviar texto, lista e conversa | T-001 | A fazer | Webhook repetido, fora de ordem e de número desconhecido não duplica nem derruba; anonimizar, excluir conta e exportar cobrem as conversas | — |
| T-003 | Mídia | T-002 | A fazer | Bucket privado, sem metadados, tipos e tamanho limitados | — |
| T-004 | Conversas antigas | T-002 | A fazer | Três fases fora de ordem, recusa, reinício no meio | — |
| T-005 | Sobre o aluno, sem cadastro, ficha e Interessados | T-002 | A fazer | Sem cadastro só o dono vê; dois com o mesmo número, pergunta | — |
| T-006 | Botão +, respostas prontas e 24 horas | T-002 | A fazer | Prazo do servidor; nunca sai "{plano}" | — |
| T-007 | Embedded Signup e Configurar | T-002 | A fazer | `state` de uso único; token nunca devolvido | — |

## Cuidados
- Texto, telefone, nome e mídia nunca em log, auditoria, endereço, push ou erro; texto cifrado no banco.
- **PR 2 não entra sem** anonimização, "Excluir minha conta" e exportação cobrindo `whatsapp_conversa` e `whatsapp_mensagem`.
- `whatsapp_conversas_conexao` (token e número) é do Administrador: hoje nada apaga usuário de equipe nem consultoria, e a conexão dos avisos
  também fica. No PR 2, decidir o que acontece quando o dono é desativado.
- PR 2: levar `whatsappConversasHabilitado` a `app/src/dominio/perfilDaSessao.ts` e `sessao/SessaoProvider.tsx` (hoje só o tipo).
- PR 2: subir o teto do webhook (64 KiB hoje; a Meta manda até 3 MB), sempre com a assinatura conferida antes de ler.
- Não assinar `history`, `smb_app_state_sync` nem `smb_message_echoes` na Meta antes do PR que os processa.
- Proposta de retenção (a confirmar): guardar até a pessoa apagar, a consultoria sair ou o aluno ser anonimizado.
- Proposta para o aviso de privacidade (mostrar ao Gustavo; `Termos.VERSAO` não muda): "Se o seu profissional ligar o WhatsApp dele ao
  Overtraining, as mensagens que você trocar com o número dele, inclusive as anteriores que o WhatsApp permitir sincronizar, ficam
  guardadas na conta da consultoria, com o texto cifrado, para ele e a equipe autorizada responderem. Elas entram na exportação dos seus
  dados e são apagadas quando o seu cadastro é anonimizado. Não usamos essas conversas em inteligência artificial."

**Da revisão do PR 1, antes de ligar a chave:**
- `PARTNER_REMOVED` apaga o token de todas as conexões da conta (WABA). Com `phone_number` no evento, comparar com o número gravado.
- Conferir na Meta que o token é do nosso aplicativo: token de outro app conecta, mas os eventos vão para lá.
- PR 2: conferir na subida se as chaves cobrem os tokens gravados, como `VerificacaoDasConexoes`.

## Meta, variáveis e teste com o número de teste
- App da Meta (o mesmo dos avisos): produto WhatsApp; URL de retorno `https://<domínio da API>/publico/whatsapp/meta` com o verify token;
  assinar `account_update` e `messages`; publicar o app.
- Variáveis: `TREINOS_WHATSAPP_CONVERSAS_HABILITADO`, `_CHAVES` (`id:base64` de 32 bytes), `_CHAVE_ATIVA`, `_TOKEN_MANUAL`,
  `TREINOS_WHATSAPP_META_APP_SECRET`, `TREINOS_WHATSAPP_META_VERIFY_TOKEN`. Nenhuma tem valor no git.
- Teste: no painel do app, WhatsApp › Configuração da API, pegue o número de teste, o Phone Number ID, o ID da conta e um token; com a
  chave e o token manual ligados, `PUT /whatsapp/conversas/conexao` como Administrador. Neste PR não há tela nem mensagem: o que se vê é
  a situação da conexão. Desligue o token manual depois do teste.
- Produção (antes do PR 7): verificação da empresa, Provedor de Tecnologia, Análise do App e a configuração do Cadastro Incorporado
  (`config_id`).

## Retomada
- Feito: PR 1 escrito no ramo, sem commit; testes da área verdes. `typecheck`, `lint`, `jest` e `mvn verify` inteiro ficam para o lote.
- Próximo passo: revisão independente (migration, tenant e webhook) e fila de lotes; depois T-002.
- Vale enquanto: a documentação da Meta acima (29/12/2026) e a base `357474ad4`. Renumerar V441 a V443 no merge.
