# Verificação humana (Cloudflare Turnstile)

Cadastro de treinador, login e "esqueci a senha" exigem um token do Turnstile, conferido no servidor antes de qualquer outra
coisa. **Ligada em produção desde 28/10/2026** (verificada: ver "Verificado em produção" abaixo). O padrão do código continua
**desligado** (`TREINOS_TURNSTILE_HABILITADO=false`): desligada, nada é exigido e o app não mostra widget (dev, teste e compose local).
O resumo das regras de código está em `docs/regras/api-integracoes-e-plataforma.md` (item "Verificação humana").

## Como funciona
- `GET /publico/configuracao` → `{ verificacaoHumana, siteKey }` (só a chave pública; cache de 5 min). O app lê isso ao abrir as
  telas, então trocar a chave não exige novo build.
- `POST /auth/login`, `/auth/cadastro-treinador` e `/auth/esqueci-senha` levam `turnstileToken`. O servidor chama o siteverify da
  Cloudflare com o segredo e o **IP real** (`getRemoteAddr()`: o túnel da Cloudflare já entrega o IP certo; não ler `X-Forwarded-For`).
- Token ausente ou recusado: `400 VERIFICACAO_HUMANA`. Cloudflare fora (rede, timeout de 3 s/5 s, 5xx, resposta que não é JSON) ou
  segredo recusado: `503 VERIFICACAO_INDISPONIVEL`. **Falha fechada** nas três rotas, nunca passa sem verificar.
- Aprovado só se o `hostname` da resposta da Cloudflare for o do app (`TREINOS_TURNSTILE_HOSTNAME` ou, vazio, o host do `APP_URL`):
  a site key é pública, então um token resolvido em outro site com a mesma chave é recusado (`400 VERIFICACAO_HUMANA`). Ligada sem
  hostname possível, a API não sobe.
- Token é de uso único e vale 5 min: o app renova o widget depois de cada envio (inclusive o segundo envio do login com MFA).
- As falhas (400) contam no limite por IP (`treinos.limites.verificacao-ip`, 20 por janela de 600 s). IP que já gastou o limite recebe
  `429` antes de a Cloudflare ser chamada. O `503` não conta (não é falha da pessoa).
- `X-Treinos-Cliente: nativo` **não** dispensa nada. O app nativo resolve o desafio num `WebView` (`react-native-webview`) que
  carrega o widget com `baseUrl` `https://overtraining.app` (o hostname precisa ser o cadastrado no widget).
- **Desktop (28/12; dentro do cartão desde 29/12).** A origem do aplicativo (`tauri.localhost`) não é aceita pelo widget. O
  desafio roda numa janela própria (`desktop/src-tauri/src/verificacao.rs`), com
  `https://overtraining.app/verificacao-desktop.html` como **página principal** (`app/public/verificacao-desktop.html` e `.js`;
  a CSP do site não aceita script inline). Não é iframe (o site mantém `X-Frame-Options: DENY` e `frame-ancestors 'none'`) nem
  webview filha da janela `main`: a verificação continua sem capability nenhuma.
  - **Escondida até haver o que fazer.** Sem pedido de interação nada aparece: o botão carrega e entra. A Cloudflare conclui
    com a janela invisível no WebView2. Conferido em 29/12 num PC com Windows: com a página publicada e a chave real, a oculta
    concluiu 3 de 3 em cerca de 5 s (visível, 7 a 10 s); com a página deste modo em `localhost` e as chaves de teste, a oculta
    avisou a interação em 0,5 s (`3x…FF`) e concluiu em 2 s (`1x…AA`). Não conferido no Mac.
  - **No lugar.** A janela não tem borda, sombra nem item na barra de tarefas. Com o pedido de interação,
    `ui/VerificacaoNaJanela` reserva 65 px no cartão, mede o espaço a cada quadro e manda o retângulo (`verificacao_humana_posicionar`); o Rust valida os números, converte pela
    razão entre a largura física da janela e a da tela (escala do monitor e zoom do app) e só mostra a janela com o retângulo
    inteiro dentro do conteúdo da principal. Espaço rolado para fora, coberto ou em outra tela esconde a janela; mover e
    minimizar a principal a levam junto; ocultar na bandeja a fecha.
  - **A página no modo novo** (`?tema=claro|escuro&modo=no-lugar&fundo=rrggbb`) mostra só o widget, `interaction-only`, na cor
    do cartão. Ela avisa por endereços interceptados no Rust: `/verificacao-desktop/interacao`
    (`before-interactive-callback`: aí o cartão abre o espaço, anuncia ao leitor de tela e a janela ganha o foco, uma vez), `/falha` e
    `/cancelado` (Esc). O token sai em `/verificacao-desktop/concluido#<token>` (o fragmento nunca vai em pedido HTTP) e volta
    como resposta do comando, só à janela `main`. Sem `modo`, a página é a de antes (o instalador 0.1.0 usa assim).
  - Abre **quando um envio está esperando o token** (nunca ao abrir a tela nem depois de entrar). Esc na tela desiste sem erro
    (com o foco dentro do quadro da Cloudflare o Esc não chega à página). Falha, 30 s sem token nem interação, ou 3 min depois
    da interação mostram o motivo no cartão com "Tentar de novo". A janela só navega na própria página, em
    `challenges.cloudflare.com` e `about:`, e não abre janela nova.
  - Nada muda na Cloudflare, na API nem nos cabeçalhos do site. **O site precisa ser publicado antes do instalador**: a página
    antiga não avisa a interação (a caixa nunca apareceria), e sem o arquivo no ar o Caddy responde o app (fallback da SPA).
    Endereço em `localhost` só em build de desenvolvimento ou homologação (`config.rs` ignora as variáveis de ambiente no
    binário de produção).
- `/auth/refresh`, `/auth/redefinir-senha` e `/auth/logout` não passam pela verificação.
- **Navegador de dentro de outro app (25/11, item 13 de `docs/planos/ajustes-da-revisao-25-11.md`).** Na web, se o widget desiste (script da Cloudflare não carrega ou 3 erros seguidos) num navegador embutido (Instagram, Facebook, WhatsApp, TikTok, Line, WeChat, `; wv)`) ou no Android, `VerificacaoHumana.web` mostra, no lugar do erro, "Abra no navegador para entrar" com "Copiar link" (copia a URL da página), "Abrir no Chrome" (só Android; `intent://` com `S.browser_fallback_url`) e "Tentar de novo". Detecção por userAgent em `dominio/navegadorEmbutido`, bloco em `ui/AbraNoNavegador`, o mesmo nas telas que usam o widget (login, cadastro, "esqueci a senha", inscrição). O Turnstile não é desligado nem contornado e a API não muda; o app nativo (WebView) não muda. O "convite do aluno" (`/convite`) não usa Turnstile: o widget aparece no login que vem depois (`/aluno/entrar`) e na inscrição por link. E2e: `e2e/turnstile-navegador-embutido.spec.ts`.

### Login com a Cloudflare fora do ar
Decisão: **falha fechada** também no login. Quem já tem sessão continua (o refresh não exige token); ninguém novo entra enquanto
a Cloudflare não responder. Saída de emergência: `TREINOS_TURNSTILE_HABILITADO=false` e recriar a API (o login volta a ser só
senha + limites por IP e conta). No app, o widget que desiste (ou o toque em "Tentar de novo") busca `/publico/configuracao` de
novo, sem cache (`?r=<hora>` fura o `max-age` de 5 min, que o fetch do celular pode respeitar); se a verificação já saiu do ar,
o botão é solto sem reiniciar o app. Quem ainda está com o widget carregando e funcionando só percebe ao reabrir a tela.

## Variáveis
| Variável | Padrão | Observação |
|---|---|---|
| `TREINOS_TURNSTILE_HABILITADO` | `false` | ligada, a API só sobe com a chave pública e o segredo |
| `TREINOS_TURNSTILE_SITE_KEY` | vazio | chave pública do widget |
| `TREINOS_TURNSTILE_SEGREDO` | vazio, sem valor padrão | segredo do widget; só na VPS, por `gravar-segredo.sh`; nunca no git, em log ou no chat |
| `TREINOS_TURNSTILE_HOSTNAME` | host do `APP_URL` | site em que o token precisa ter sido resolvido; só preencher se for diferente do `APP_URL` (ex.: chaves de teste da Cloudflare, que respondem `example.com`) |
| `treinos.turnstile.verify-url` | siteverify da Cloudflare | só os testes mudam (servidor local de mentira) |
| `treinos.limites.verificacao-ip` | `20` | falhas por IP na janela |

## Testes
`TurnstileConfiguracaoTest` (sobe/não sobe, sem vazar valor), `TurnstileClienteTest` e `VerificacaoHumanaIntegrationTest` (servidor
de mentira do JDK, sem rede: token válido, ausente, recusado, Cloudflare fora, segredo recusado, cabeçalho nativo, limite),
`TurnstileCloudflareRealTest` (chaves de teste públicas da Cloudflare contra o siteverify de verdade; pula sozinho sem rede).
Chaves de teste da Cloudflare: site key `1x00000000000000000000AA` + segredo `1x0000000000000000000000000000000AA` (sempre passa);
site key `2x00000000000000000000AB` + segredo `2x0000000000000000000000000000000AA` (sempre recusa); site key `3x00000000000000000000FF` força o desafio interativo.

## CSP
O widget precisa de `https://challenges.cloudflare.com` em `script-src` e em `frame-src`. A CSP de produção mora no
`central-api-back` (`deploy/proxy/extras/consultoria.caddy.modelo`); aqui só o `deploy-local/Caddyfile` muda. Linha nova:

```
Content-Security-Policy "default-src 'self'; base-uri 'self'; object-src 'none'; frame-ancestors 'none'; script-src 'self' https://challenges.cloudflare.com; style-src 'self' 'unsafe-inline'; font-src 'self' data:; img-src 'self' data: blob:; connect-src 'self'; frame-src https://challenges.cloudflare.com; worker-src 'self' blob:"
```

O PDF na web não usa iframe (bloco só de impressão), então liberar `frame-src` só para a Cloudflare não muda nada nele. `connect-src`
continua `'self'`: a documentação da Cloudflare consultada não pede essa origem para o widget. Conferido em produção (28/10/2026):
login e "esqueci a senha" no PC sem nenhum erro no console, então `connect-src 'self'` basta; não acrescentar a origem da Cloudflare.

## Para ligar em produção (ordem)
1. Criar o widget no painel da Cloudflare (domínio `overtraining.app`, modo Managed). Copiar a site key e o segredo.
2. Gravar o segredo na VPS com `gravar-segredo.sh` (`TREINOS_TURNSTILE_SEGREDO`); a site key vai em `TREINOS_TURNSTILE_SITE_KEY` no `consultoria.env`.
3. Aplicar a CSP nova no proxy (`consultoria.caddy.modelo`, depois da Fase 5) e conferir no navegador que o cabeçalho saiu.
4. Só então `TREINOS_TURNSTILE_HABILITADO=true` e recriar a API (o compose da VPS lê o `consultoria.env` inteiro por `env_file`, então as
   variáveis passam sem mudar o compose). Ligada e sem o segredo, a API **não sobe**: conferir a saúde e o log logo depois de recriar;
   a volta é `HABILITADO=false` e recriar. Testar entrar, cadastrar e esqueci a senha no navegador e no celular, e confirmar que uma
   tentativa ruim não dá 429 para outra rede (o limite por IP depende de o `getRemoteAddr()` ser o IP real atrás do túnel, a mesma
   fonte do limite de login do módulo auth).
5. Ordem de validação: o corpo inválido (422) é conferido antes da verificação humana; a verificação vem antes dos limites, do módulo auth e do BCrypt.

Os passos 1 a 4 foram feitos em 28/10/2026 (widget Managed em `consultoria.servirea.com.br`, que em 11/11/2026 ganhou também o domínio `overtraining.app`, com a mesma site key; segredo gravado pelo Gustavo na VPS,
nunca pelo agente nem pelo chat).

## Verificado em produção (28/10/2026)
- **PC e navegador:** login e "esqueci a senha" funcionam, sem erro no console.
- **APK Android** (perfil `preview`): o widget aparece inteiro, passou sozinho (modo Managed, sem pedir clique) e o login entrou.
  Isso cobre o `baseUrl` `https://overtraining.app` do WebView (o hostname foi aceito), o iframe de `challenges.cloudflare.com`
  e a altura/transparência do WebView no Android.
- Continuou funcionando depois da troca do túnel (`cloudflared` 2026.10.5) e das regras da Cloudflare (`docs/planos/cloudflare-turnstile.md`).
- **Não verificado:** o app nativo do **iPhone** (WKWebView) nunca foi testado. Precisa ser testado antes do TestFlight
  (roteiro em `docs/build-celular.md`, seção 5). Cadastro de treinador segue fechado em produção, sem teste com o widget.
- **Também não verificado (25/11):** WhatsApp e Instagram reais no Android. A detecção e o bloco "Abra no navegador para entrar" só foram testados no Chromium do PC com userAgent simulado; não se sabe se esses apps deixam o `intent://` do Chrome passar (o caminho de reserva é "Copiar link"), e o WhatsApp costuma usar um Chrome Custom Tab, onde o Turnstile deve funcionar. Roteiro manual (~10 min): mandar a si mesmo `https://overtraining.app/aluno/entrar` (e `/inscricao/<codigo>` de uma consultoria de teste) pelo WhatsApp e pelo Instagram e abrir pelo toque; se o Turnstile travar, depois de alguns segundos deve aparecer "Abra no navegador para entrar"; "Copiar link" cola o endereço certo no Chrome; "Abrir no Chrome" abre a mesma página e o login funciona (se nada acontecer, anotar o app e a versão); "Tentar de novo" recarrega o widget. Para forçar a falha sem o app: DevTools do Chrome no PC, Network › "Block request domain" em `challenges.cloudflare.com`, com userAgent de Android.
