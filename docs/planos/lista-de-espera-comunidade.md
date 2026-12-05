# Lista de espera: e-mail com o link da comunidade do WhatsApp e redirecionamento

Situação: Em andamento · Onde: branch `lista-de-espera-comunidade` (worktree `consultoria-app-lista-espera-comunidade`, base `origin/main` `106d3354`; sem commit, sem push, sem PR) · Atualizado: 05/12/2026

Fonte: pedido do Gustavo de 05/12/2026. Continua [landing-lista-de-espera.md](landing-lista-de-espera.md) (fase 0 e o "e-mail ao interessado" que ficou para depois). Validade: vale enquanto o fluxo do `ListaDeEsperaController` for o descrito abaixo; conferir antes de retomar.

## Objetivo
Quem entra na lista de espera recebe um e-mail com o botão para a comunidade de avisos no WhatsApp e, na própria página de sucesso, é levado para lá (mesma aba, depois de ~2,5 s, com o botão como alternativa).

## Fluxo da API (mantido)
Limite por IP → corpo → isca → validação → Turnstile do site → limite por e-mail → `ListaDeEspera.gravar()` (upsert que devolve "novo") → 201. Se novo: aviso interno (teto diário próprio) e, agora, o e-mail à pessoa, na mesma thread virtual, depois da gravação.

## Decisões
| # | Decisão | Valor | Quem decidiu |
| --- | --- | --- | --- |
| L1 | Link da comunidade | Uma propriedade só: `treinos.lista-de-espera.comunidade-url` = `${TREINOS_LISTA_ESPERA_COMUNIDADE_URL:}`; validada na subida (se preenchida, começa com `https://chat.whatsapp.com/`); o valor de produção o Gustavo põe na VPS, sem `fbclid`; o site NÃO guarda o link | Gustavo, 05/12 |
| L2 | Resposta 201 | `{ "comunidade": "<url>" }`, ou sem o campo com a propriedade vazia; o site usa o link da resposta | Gustavo, 05/12 |
| L3 | E-mail só para cadastro novo | Cadastro repetido não recebe de novo; recadastro mostra a mesma tela de sucesso (a API não revela se o e-mail já existia, de propósito) | Gustavo, 05/12 |
| L4 | Teto diário próprio | Em `LimiteTentativas`, separado do aviso interno (a cota diária do Resend é dividida com cadastro e OTP); estourou: grava e não manda, `LOG.warn` sem dado pessoal | Gustavo, 05/12 |
| L5 | Falha do provedor | Cadastro continua gravado e o 201 sai igual; `LOG.warn` só com a classe do erro | Gustavo, 05/12 |
| L6 | Remetente | O já configurado (`treinos.email.remetente`); não trocar; avisar se não for `@overtraining.app` | Gustavo, 05/12 |
| L7 | LGPD | Texto do formulário e aviso de privacidade dizem que mandamos por e-mail o link do grupo de avisos; sobe a versão do consentimento se existir | Gustavo, 05/12 |
| L8 | Analytics | Evento GA4 `clique_comunidade` (`local` = `botao` ou `redirecionamento`), só depois do aceite dos cookies, com transporte `beacon`; sem mexer em `config.js` nem no CSP | Gustavo, 05/12 |

## Passos
- [ ] 1. Plano (este arquivo) — commit: —
- [x] 2. API: propriedade e validação, 201 com `comunidade`, e-mail (HTML de tabelas + texto, nome escapado), teto próprio, versão do consentimento, testes (feitos; ✅ `ListaDeEsperaTest` 25, `ListaDeEsperaIntegrationTest` 16, `ArquiteturaTest` 22; falta o `mvn verify` completo) — commit: —
- [x] 3. Site: tela de sucesso, redirecionamento em 2,5 s, evento GA4, texto de LGPD e privacidade — commit: —
- [x] 4. site-testes (API simulada): sucesso com link, sem link, erro do Turnstile, evento só com aceite (✅ `node testes.mjs` 49 OK; acessibilidade e desempenho sem achado) — commit: —
- [ ] 5. Verificação: testes da lista de espera e `mvn verify` — evidência: —
- [ ] 6. HTML do e-mail salvo fora do commit (`zz-email-lista-de-espera.html`) para o Gustavo ver; envio de teste real só quando ele pedir — evidência: —

## Aceitação
- Novo cadastro grava, manda o e-mail e devolve `comunidade`; repetido devolve 201 sem segundo e-mail; provedor falhando não derruba o 201; Turnstile recusado não grava nem manda; teto estourado grava e não manda.
- Sem link configurado: e-mail sem o botão e sem a linha "É o nosso grupo de avisos…"; página só com a mensagem de sucesso, sem botão e sem redirecionamento.
- Nada de dado pessoal em log, teste ou plano.

## Merge e deploy (atenção)
- Sem DNS, sem Cloudflare e sem segredo novo. Variável nova na VPS: `TREINOS_LISTA_ESPERA_COMUNIDADE_URL`.
- Pode conflitar com a frente do reengajamento em `application.yml` e `docs/planos/README.md`; `LimiteTentativas.java` é só desta frente.
- Sem push, sem PR e sem deploy nesta sessão.

## Fora do escopo
- Exportação da lista em CSV; tela para mudar a situação da pessoa na lista; descadastro automático (hoje: responder o e-mail ou escrever para o contato).

## O que ficou para trás
- **Aviso de privacidade [decidido 05/12: fica sem mudar, ok]:** o texto vem da API (`termos/aviso-de-privacidade.md`) e hoje nem fala da lista de espera; mudar o texto exigiria subir `Termos.VERSAO` e todos os usuários aceitariam de novo. Não foi alterado, por decisão do Gustavo.
- **Remetente [decidido 05/12]:** vai para `acesso@overtraining.app` na VPS no dia do deploy (`TREINOS_EMAIL_REMETENTE` no `consultoria.env`), sem mudar código.
- **Compose de produção [decidido 05/12: não precisa mudar]:** o compose da VPS carrega o `consultoria.env` inteiro (`env_file`), então basta a variável `TREINOS_LISTA_ESPERA_COMUNIDADE_URL` (e `TREINOS_LISTA_ESPERA_AVISO_PARA`) estar nesse arquivo. As linhas em `docker-compose.yml` e `.env.example` deste repositório servem só ao ambiente local.
- [feito 05/12] `AGENTS.md`: bullet do e-mail de confirmação e do teto `treinos.limites.lista-espera-confirmacao-dia`.
- Teto, reply-to e saudação: o primeiro nome com `.`, `:`, `/`, `@` ou mais de 30 letras vira só "Oi!" (evita texto clicável de terceiros saindo do nosso domínio).
