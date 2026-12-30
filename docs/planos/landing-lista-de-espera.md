# Landing do Overtraining e lista de espera (fase 0)

Situação: Correções da revisão em PR (a fase 0 foi mesclada na `main` em `2e88bc33`) · Onde: branch `fix/lista-de-espera-revisao` (base `origin/main` `2e88bc33`) · Atualizado: 04/12/2026

## Objetivo
Landing de pré-lançamento em `www.overtraining.app` (Cloudflare Pages ligado ao repositório, pasta `site/`, sem build) com
formulário de lista de espera que grava na API do app. Na fase 3 a raiz `/` de `overtraining.app` passa a ir (302) para o www;
esta fase deixa o app pronto para isso.

## Decisões
| # | Decisão | Valor | Quem decidiu |
| --- | --- | --- | --- |
| D1 | Onde fica a landing | `www.overtraining.app` no Cloudflare Pages, pasta `site/`; só a raiz `/` de `overtraining.app` ganha 302 para o www (fase 3). Nada muda no Caddy, na VPS nem na CSP do app | Gustavo, 04/12/2026 |
| D2 | Turnstile | O mesmo widget do app (o Gustavo incluiu o hostname do www). Na rota da lista, o token precisa vir de `www.overtraining.app` com a action `lista_espera`; as rotas do app seguem aceitando só o host delas. A site key da landing fica vazia até o Gustavo passar | Gustavo, 04/12/2026 |
| D3 | Guarda dos dados | 12 meses desde a última atualização; a limpeza diária (`ListaDeEspera.limparDiariamente`, 04:40) apaga o resto | Gustavo, 04/12/2026 |
| D4 | Aviso de cadastro novo | E-mail pelo envio do app, para `TREINOS_LISTA_ESPERA_AVISO_PARA` (vazio = sem aviso); só para linha nova, não para e-mail repetido | Gustavo, 04/12/2026 |
| D5 | GA4 | `G-9BF3WKKYS7`, carregado só depois do aceite no aviso de cookies | Gustavo, 04/12/2026 |
| D6 | Pixel do Meta | Fora "por enquanto": ID vazio, domínios do Facebook/Meta fora da CSP e o aviso de cookies cita só o Google Analytics | Gustavo, 04/12/2026 |
| D7 | Turnstile desligado (`TREINOS_TURNSTILE_HABILITADO=false`) | A rota segue as outras: não exige token. Em produção ele está ligado | Claude, 04/12/2026 (igual às rotas do app) |
| D8 | Um PR só, com migration | O pedido foi um PR; a skill de migrations prefere PR separado. Seguido o pedido | Gustavo, 04/12/2026 |
| D9 | Reenvio do mesmo e-mail | `REMOVIDO` fica intocado (sem trocar dados, consentimento nem guarda; volta à lista só à mão). Nas outras situações o reenvio ainda troca nome, WhatsApp e alunos ("atualiza os dados", pedido original), mesmo sem prova de posse do e-mail: o limite de 3 por e-mail em 24 h e o Turnstile seguram o abuso | Gustavo pediu a correção do REMOVIDO (revisão, 04/12/2026); manter a troca nas outras é de Claude, pelo pedido original |
| D10 | Teto diário dos avisos | 30 em 24 h (`treinos.limites.lista-espera-aviso-dia`, `TREINOS_LIMITES_LISTA_ESPERA_AVISO_DIA`); passou, o cadastro grava e só o aviso não sai (log sem dado pessoal) | Revisão, 04/12/2026 |
| D11 | Falhas do Turnstile da landing | Balde próprio (`verificacao-site-ip`, mesmo teto de 20 do app): num IP compartilhado (CGNAT), as falhas da landing não bloqueiam o login e vice-versa | Revisão, 04/12/2026 |
| D12 | Preços na landing | Tabela por faixa de alunos ativos no lugar do preço único com promoção: até 50 (R$ 59,90 ou R$ 597/ano, 1 pessoa), até 100 (R$ 79,90 ou R$ 797, 2), até 200 (R$ 99,90 ou R$ 997, 3), até 500 (R$ 197,90 ou R$ 1.997, 5), até 1000 (R$ 297,90 ou R$ 2.997, 10); acima de 1000, plano sob medida pelo WhatsApp | Gustavo (pedido de 10/12/2026) |
| D13 | Teste grátis | 7 dias, com tudo liberado e sem cartão (antes eram 14), em todos os textos da landing | Gustavo, 11/12/2026 |
| D14 | Vídeos na landing | Seção "Veja funcionando" antes dos preços: dez vídeos curtos em `lp/video/` (MP4 540×960, sem som, cerca de 7 MB no total), com busca e filtro por assunto; botão próprio de tocar e pausar (sem os controles nativos, para o foco do teclado ter anel); CSP com `media-src 'self'` | Gustavo, 11/12/2026 |
| D15 | Planos com valor por aluno | Três planos no lugar das cinco faixas (substitui a D12): Starter (base R$ 79,90 + R$ 1,50 por aluno ativo, até 30 alunos, 1 pessoa), Premium (R$ 99,90 + R$ 1,00, até 150, 3 pessoas) e Pro (R$ 189,90 + R$ 0,50, sem limite, 10 pessoas). Base anual de R$ 797, R$ 997 e R$ 1.897, com os alunos cobrados mês a mês. No primeiro mês da assinatura, só a base. Aluno ativo é o cadastro ativo (`aluno.ativo`), e a fatura usa o maior número do mês anterior, por mês fechado, como a Central já mede (ajuste de 14/12; antes dizia "no dia em que a fatura fecha"). Pessoa extra na equipe: R$ 19,90 por mês. O limite do Premium é 150 (e não 50) para a passagem ao Pro não subir a conta de uma vez | Gustavo e Saraiva, 14/12/2026 |
| D16 | Valores novos dos planos (substitui os da D15) | Starter R$ 59,90 + R$ 1,00 por aluno (até 30), Premium R$ 79,90 + R$ 0,70 (até 50), Pro R$ 189,90 + R$ 0,50 (sem limite); equipe 1, 3 e 10 como antes; base anual = base × 10 (2 meses grátis, conta exata): R$ 599, R$ 799 e R$ 1.899. "0,7 centavos" e "0,5 centavos" lidos como R$ 0,70 e R$ 0,50 | Gustavo, 15/12/2026 (valores e anual confirmados pelo Gustavo em 15/12) |
| D17 | Modo da página pela flag `cadastroAberto` | A landing lê `GET /publico/configuracao` (CORS só do www, só GET, sem credencial) e fica no modo WhatsApp ("Quero meus 7 dias grátis" e "Marcar demonstração" para o WhatsApp do Gustavo, "Já estamos aceitando treinadores") até vir `cadastroAberto: true` explícito, que troca para o modo conta (`/cadastro`). Qualquer falha mantém o WhatsApp. O formulário da lista de espera, o Turnstile e a guarda das UTMs saíram da página (e o Turnstile da CSP do `_headers`); a rota da API fica. Mensagem do "7 dias grátis" ("Oi! Quero meus 7 dias grátis do Overtraining.") escolhida por Claude; a da demonstração é a do pedido. No app, `/cadastro` fechado mostra o convite pelo WhatsApp dos dois cofundadores | Gustavo, 15/12/2026 (pedido); detalhes de texto, Claude |
| D18 | Pessoas na equipe por plano (substitui só a equipe da D16) | Starter 2, Premium 5, Pro 10; pessoa extra segue R$ 19,90. O limite de verdade vem da Central (`limiteEquipe`, `membros_equipe`): precisa ser mudado lá também | Gustavo, 29/12/2026 |

## Contrato da rota
`POST /api/publico/lista-de-espera` (na API: `/publico/lista-de-espera`, `ListaDeEsperaController`). Sem login, sem cookie.
CORS só nesta rota: origem `https://www.overtraining.app`, `POST` e `OPTIONS`, `Content-Type`, sem credenciais.

- Corpo: `nome`, `whatsapp`, `email`, `alunos`, `consentimento`, `turnstileToken`, `origem{utm_source, utm_medium,
  utm_campaign, utm_content, referrer}` e `site` (isca). Outros campos (como `origem.utm_term`, que o site manda) são ignorados.
- Regras: nome 2 a 80 depois de aparar; WhatsApp com ou sem máscara e `+55`, gravado só com dígitos (`55` + DDD + 8 ou 9);
  e-mail válido, até 254, minúsculo e único; alunos inteiro de 0 a 5000; consentimento `true`; UTM até 100 e referrer até 300
  (passou, é descartado).
- Respostas: 201 `{"ok":true}` (também e-mail repetido, que atualiza sem revelar, e isca preenchida, que não grava nada);
  400 `{"erros":{campo:mensagem}}`; 403 Turnstile recusado; 413 corpo acima de 4 KB; 415 sem JSON; 429 com `Retry-After`.
- Ordem: limite por IP (5 em 10 min, todo envio conta), corpo, isca, validação, Turnstile, limite por e-mail (3 em 24 h, só
  depois do Turnstile, para tokens falsos não travarem o e-mail de outra pessoa), gravação e aviso.
- IP: `getRemoteAddr()`, que no perfil docker o Tomcat preenche com o X-Forwarded-For do Caddy (o mesmo do limite de login).
  O `CF-Connecting-IP` não é lido.
- Tabela `lista_de_espera` (V138): global, sem consultoria e sem IP; e-mail único em `lower(email)`; data e versão do
  consentimento (`landing-2026-12-04`, constante na API: mudou o texto ao lado do botão, mude a versão); situação `NOVO`,
  `AVISADO`, `CONVERTIDO` ou `REMOVIDO` (quem está `REMOVIDO` e manda de novo recebe o 201, mas a linha não muda: D9).

## Passos
- [x] 1. Site estático: `site/`, `site-testes/` e `docs/site.md` do zip; GA4 preenchido; Meta fora (config, CSP, aviso de
  cookies e testes) — commit: ver PR
- [x] 2. CI: `!site/**` e `!site-testes/**` no `paths` do push do "Testar e publicar"; casos novos no `partes-mudadas.test.sh` — commit: ver PR
- [x] 3. API: V138, rota, CORS, Turnstile por rota, limites, aviso por e-mail, limpeza de 12 meses e testes — commit: ver PR
- [x] 4. App: `manifest.json` com `start_url` `/entrar`, `robots.txt` de verdade e e2e — commit: ver PR
- [x] 4b. Correções da revisão: `REMOVIDO` intocado no upsert (D9), teto diário dos avisos (D10), balde próprio das falhas do
  Turnstile da landing (D11) e `"id": "/"` no `manifest.json` (o `start_url` mudou sem trocar a identidade do PWA instalado) —
  commit: ver PR da branch `fix/lista-de-espera-revisao`
- [ ] 5. Merge e deploy da API (Handoff, com o ok do Gustavo) e a variável `TREINOS_LISTA_ESPERA_AVISO_PARA` no compose de produção
- [ ] 6. Pages no Cloudflare (pasta `site/`, domínio www) e a site key do Turnstile no `site/lp/js/config.js` (Gustavo). No
  endereço `*.pages.dev` o formulário não funciona (CORS e Turnstile só aceitam o www): não é defeito
- [ ] 6b. Depois do deploy: conferir que visitantes de redes diferentes não dividem o limite por IP (se todo pedido chegar com o
  IP do túnel ou do Caddy, o limite de 5 vira global; o teto se ajusta por `TREINOS_LIMITES_LISTA_ESPERA_IP` no compose) e o
  `robots.txt` (Handoff; nota em `side-session-notes/.../landing-lista-espera-handoff.md`)
- [ ] 7. Fase 3: 302 da raiz `/` de `overtraining.app` para o www (Handoff, com o ok do Gustavo)
- [x] 8. Preços por faixa na landing (D12): `site/index.html`, `404.html`, `lp/css/site.css`, `lp/js/site.js` e `sitemap.xml`; `?v=` do CSS e do JS de 3 para 4 —
  commit `fd1116a6` na `main` (10/12/2026). Evidência: `site-testes/testes.mjs` 49 OK e 0 FALHA, `acesso.mjs` sem pendência em 1440 e 390 px, seletor conferido em cada limite de faixa, e `www.overtraining.app` com a tabela, o seletor e o formulário no ar
- [x] 9. Seção de vídeos e teste de 7 dias (D13, D14): `site/index.html`, `404.html`, `_headers`, `lp/css/site.css`, `lp/js/site.js`, `sitemap.xml`, dez vídeos em `lp/video/` e as capas em `lp/img/capa-*.webp`; `?v=` do CSS e do JS de 4 para 5 —
- [x] 10. Planos com valor por aluno (D15): seção de preços, calculadora (`PLANOS` em `lp/js/site.js`), perguntas frequentes e dados estruturados em `site/index.html`; no celular a tabela esconde a coluna Equipe; `?v=` do CSS e do JS de 5 para 6; casos 8.1 a 8.3 em `site-testes/testes.mjs` (60 OK, 0 FALHA em 14/12/2026, local). A cobrança por aluno ainda não existe no app nem na Central: a landing segue em lista de espera. Commit `e366902`.
- [x] 11. Seletor Mensal e Anual na seção de preços (selo "2 meses grátis"), com a base anual diluída no total por mês, a coluna "Base no ano" na tabela e o selo "Plano indicado" no cartão. Testes 8.4 e 8.5 em `site-testes/testes.mjs` (62 OK, 0 FALHA em 14/12/2026, local); `acesso.mjs` sem pendência em 1440 e 390 px.
  commit de 11/12/2026 na `main` ("feat(site): vídeos na landing e teste de 7 dias"). Evidência: `site-testes/testes.mjs` 53 OK e 0 FALHA (casos 7.1 a 7.4 novos), `acesso.mjs` sem pendência em 1440 e 390 px nos dois estados, `desempenho.mjs` com LCP entre 1,9 e 2,2 s e CLS 0. O site no ar não foi conferido depois do push.

## Conferências do app para a fase 3 (04/12/2026)
- `app/public/manifest.json`: `start_url` era `/`, agora `/entrar` (o `scope` segue `/`). Logado, `/entrar` manda ao início da
  área pela navegação do Expo Router, sem recarregar a página.
- Sair, login, cadastro e confirmação: nenhum carregamento completo em `/`. O que vai a `/` é navegação do Expo Router
  (`<Redirect href="/">` em `entrar`, `cadastro`, `esqueci-senha`, `EntradaDoPublico`, `GuardaDePapel`; `router.replace('/')`
  em `cadastro-confirmar` e `convite`), que não pede a página ao servidor; o `index.tsx` troca na hora por `/entrar`,
  `/treinador` ou `/aluno`. Sair vai a `/treinador/entrar` ou `/aluno/entrar` (`ConfirmarSaida`). O único recarregamento
  (`SessaoProvider`, troca de conta na web) recarrega a URL atual.
- Links da API em e-mails e mensagens: todos levam caminho (`/convite`, `/cadastro-confirmar`, `/convite-equipe`,
  `/inscricao/...`, `/aluno/conta`, `/redefinir-senha`); nenhum aponta para a raiz.
- Telas públicas: nenhum `<a href="/">` nem `Link` para `/`; "Voltar ao início" (`Permitido`, `+not-found`) vai à área.
- App nativo: nenhuma tela abre `overtraining.app/` no navegador. O WebView do Turnstile e do player de vídeo usa `baseUrl`
  `https://overtraining.app` com o HTML embutido (não busca a raiz), então o 302 não o afeta. A frase "No app ou na web
  (overtraining.app)" de `excluir-conta.tsx` é texto, não link; com a fase 3 a pessoa cai na landing, que tem "Entrar".
- `app/public/robots.txt` novo, bloqueando `/treinador`, `/aluno` e `/api` (antes `/robots.txt` devolvia o HTML do app). Ele
  depende do servidor da web servir o arquivo antes do fallback do app (`try_files {path} /index.html` no
  `deploy-local/Caddyfile`); o Caddy de produção fica fora do repositório: conferir com `curl -i https://overtraining.app/robots.txt`
  depois do deploy.

## Verificações (04/12/2026, estado local da branch)
- ✅ `mvn verify` em `api/`: 4.367 testes, 0 falhas (4 pulados). Depois dele, a recusa de caractere de controle: ✅
  `ListaDeEsperaIntegrationTest` (12), `ListaDeEsperaTest` (10) e `ArquiteturaTest` (22) de novo.
- ✅ App: `npm run typecheck`, `npm run lint` (0 erros, 10 avisos antigos), `npx jest` (698 suítes, 17.531 testes).
- ✅ e2e `entrada-por-publico.spec.ts`: 22 de 22 (manifesto com `start_url` `/entrar` e `robots.txt`).
- ✅ `bash .github/scripts/partes-mudadas.test.sh` (casos novos da landing).
- ✅ `site-testes/testes.mjs` 30 de 30; `acesso.mjs` sem achados em 1440 e 390 px (contraste, alt, rótulos, teclado);
  `desempenho.mjs` só medido (celular e rede lentos simulados, com o `mvn verify` rodando junto): LCP 4,2 a 4,8 s, CLS 0, 186 kB.

## Verificações das correções da revisão (04/12/2026, estado local da branch `fix/lista-de-espera-revisao`)
- ✅ `ListaDeEsperaIntegrationTest` (14: `REMOVIDO` intocado com 201 e sem aviso; falhas da landing não bloqueiam o login do
  mesmo IP nem o contrário), `ListaDeEsperaTest` (12: teto dos avisos com Mockito; repetido não gasta o teto),
  `VerificacaoHumanaIntegrationTest` (10), `ArquiteturaTest` (22) e `TurnstileClienteTest` (6).
- ⚠️ `mvn verify` completo: 4.371 testes, 1 falha fora desta frente (`PagamentosIntegrationTest.retomarComAAbertaNaoGeraCobrancaNoMesmoPeriodoDaAberta`,
  depende da data: rodando em 05/12 o início cai em 31/10 e a âncora sai 31/12 contra 30/12 esperado; falha igual rodando a
  classe sozinha; nenhum arquivo de pagamentos mudou aqui). Corrigido na `main` pelo #154 (`d68ec146`).
- ✅ e2e `entrada-por-publico.spec.ts`: 22 de 22 (manifesto com `id` `/`).

## Como religar o pixel do Meta
1. `site/lp/js/config.js`: `metaPixel` com o ID (só números).
2. `site/_headers`, na CSP: `https://connect.facebook.net` de volta em `script-src`, e `https://www.facebook.com` em `img-src` e
   `connect-src`.
3. `site/index.html`, aviso de cookies: "Usamos Google Analytics e Meta para saber como a página é usada e medir a divulgação.
   Eles só são carregados se você aceitar." (e o comentário do bloco).
4. `site-testes/testes.mjs`: `metaPixel` no `CFG` e os casos 2.2 e 2.4 voltando a exigir o Meta depois do aceite.
5. Trocar o `?v=` do JS se ele mudar (regra do `docs/site.md`). O código do Meta em `site.js` continua lá, desligado pelo ID vazio.

## Fora do escopo
- E-mail de confirmação ao interessado e exportação da lista em CSV: ficam para depois (Pendências soltas).
- Tela no app para ver ou mudar a situação (`AVISADO`, `CONVERTIDO`, `REMOVIDO`): por enquanto, direto no banco.

## O que ficou para trás
- Ver "Pendências soltas" no README: site key do Turnstile, e-mail ao interessado, CSV, Meta, deploy, Pages e fase 3.
