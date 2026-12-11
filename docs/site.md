# Landing do Overtraining: pasta `site/`

Versão de produção da landing, pronta para o Cloudflare Pages. É HTML, CSS e JS estáticos, sem build: o que está na pasta é o que vai ao ar.

## Onde colocar

A pasta `site/` fica na raiz do repositório `consultoria-app`. O Pages publica essa pasta (comando de build vazio, diretório de saída `site`). O deploy do app ignora `site/` e `site-testes/` (filtro `paths` do push em `.github/workflows/deploy.yml`; o `partes-mudadas.sh` também não as conta).

`site-testes/` e este arquivo não são publicados. Plano e decisões: `docs/planos/landing-lista-de-espera.md`.

## O que preencher

Tudo em `site/lp/js/config.js`:

| Campo | O que é | Enquanto estiver vazio |
| --- | --- | --- |
| `turnstileSiteKey` | Chave pública do widget do Turnstile | O formulário não envia e leva a pessoa ao WhatsApp |
| `ga4` | ID de medição do GA4: `G-9BF3WKKYS7` (preenchido) | O GA4 não é carregado |
| `metaPixel` | ID do pixel do Meta. **Vazio por decisão do Gustavo (04/12/2026)**; a CSP e o aviso de cookies estão sem o Meta. Para religar, siga o plano | O pixel não é carregado |
| `api` | Endpoint da lista de espera | Preenchido com `https://overtraining.app/api/publico/lista-de-espera` (rota da API, CORS só para `https://www.overtraining.app`) |

## Trocar de "lista de espera" para "criar conta"

No `site/index.html`, linha 2: `data-estado="espera"` vira `data-estado="conta"`. Os botões passam a levar a `https://overtraining.app/cadastro` e o formulário some.

## Regras ao editar

- **Sem `style="..."` e sem `<script>` embutido.** A CSP do `_headers` bloqueia os dois. Estilo novo vai em `lp/css/site.css`; script novo vai em `lp/js/site.js`.
- **Mudou CSS ou JS?** Troque o `?v=1` das três linhas do `<head>` (e do `404.html`) para `?v=2`, para o navegador buscar a versão nova.
- **Arquivo novo** fica dentro de `lp/`. A regra de redirecionamento do www só deixa passar `/`, `/lp/*`, `/robots.txt`, `/sitemap.xml` e `/favicon.ico`.
- **Vídeo novo** vai em `lp/video/` (MP4 H.264, 540×960, sem áudio), com a capa em `lp/img/capa-<nome>.webp` e um `<li>` na lista `#v-itens` do `index.html` (`data-v` = nome do arquivo, `data-cat` = assunto, `data-r` = a resposta em uma frase). A CSP libera vídeo só da própria página (`media-src 'self'`).
- **Domínio novo de medição** (TikTok, por exemplo) precisa entrar na CSP do `_headers`.
- **Vermelho:** no máximo um elemento por seção além do logo, sempre sólido.

## Testar no computador

Precisa de Python 3 e, para os testes automáticos, de Node com Playwright.

```
python site-testes/servidor.py 8765
```

Abre a landing em `http://127.0.0.1:8765/` com os mesmos cabeçalhos do `_headers`. Com o servidor ligado:

```
cd site-testes
node testes.mjs       # CSP, consentimento, formulário, links, celular
node acesso.mjs       # contraste, textos alternativos, rótulos, teclado
node desempenho.mjs   # carregamento em celular e rede lentos, simulados
```

Os testes trocam a API, o Turnstile, o GA4 e o Meta por respostas simuladas. Nada é enviado para fora.
