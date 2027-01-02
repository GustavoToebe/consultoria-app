# Landing do Overtraining: pasta `site/`

Versão de produção da landing, pronta para o Cloudflare Pages. É HTML, CSS e JS estáticos, sem build: o que está na pasta é o que vai ao ar.

## Onde colocar

A pasta `site/` fica na raiz do repositório `consultoria-app`. O Pages publica essa pasta (comando de build vazio, diretório de saída `site`). O deploy do app ignora `site/` e `site-testes/` (filtro `paths` do push em `.github/workflows/deploy.yml`; o `partes-mudadas.sh` também não as conta).

`site-testes/` e este arquivo não são publicados. Plano e decisões: `docs/planos/landing-lista-de-espera.md`.

## O que preencher

Tudo em `site/lp/js/config.js`:

| Campo | O que é | Enquanto estiver vazio |
| --- | --- | --- |
| `ga4` | ID de medição do GA4: `G-9BF3WKKYS7` (preenchido) | O GA4 não é carregado |
| `metaPixel` | ID do pixel do Meta. **Vazio por decisão do Gustavo (04/12/2026)**; a CSP e o aviso de cookies estão sem o Meta. Para religar, siga o plano | O pixel não é carregado |
| `configuracao` | Configuração pública da API, de onde vem o modo da página | Preenchido com `https://overtraining.app/api/publico/configuracao` (GET sem credencial, CORS só para `https://www.overtraining.app`). Vazio: a página fica no modo WhatsApp |

## O modo vem da flag `cadastroAberto`

A página tem dois modos, marcados no `data-estado` da tag `<html>` e nos blocos `data-quando="whatsapp|conta"`:

- **WhatsApp** (o HTML nasce assim): "Quero meus 7 dias grátis" e "Marcar demonstração" abrem o WhatsApp do Gustavo com a mensagem pronta, e o hero diz "Já estamos aceitando treinadores". O final mantém "Falar com o Gustavo" e "Falar com o Saraiva".
- **Conta**: "Começar meus 7 dias grátis" leva a `https://overtraining.app/cadastro` e "Marcar demonstração" continua no WhatsApp.

O `site.js` lê `GET /publico/configuracao` ao abrir a página e só troca para "conta" com `cadastroAberto: true` explícito. Rede fora, CORS recusado, mais de 3 s, resposta que não é 2xx ou JSON torto: fica no WhatsApp, para nunca mandar ninguém a um cadastro fechado. A flag é a mesma do app (`TREINOS_CADASTRO_ABERTO` com o e-mail de verdade, na VPS): abrir ou fechar o cadastro não pede deploy da landing. A resposta tem cache público de 5 min, então a troca pode levar até 5 min para aparecer.

O pedido é um GET simples, sem cabeçalho próprio: um `Content-Type` ou outro cabeçalho faria o navegador pedir um preflight, que a rota não libera para o www, e a página ficaria sempre no WhatsApp.

O formulário da lista de espera saiu da página em 15/12/2026, e a rota da API foi apagada em 28/12/2026.

## Regras ao editar

- **Sem `style="..."` e sem `<script>` embutido.** A CSP do `_headers` bloqueia os dois. Estilo novo vai em `lp/css/site.css`; script novo vai em `lp/js/site.js`.
- **Mudou CSS ou JS?** Troque o `?v=1` das três linhas do `<head>` (e do `404.html`) para `?v=2`, para o navegador buscar a versão nova.
- **Arquivo novo** fica dentro de `lp/`. A regra de redirecionamento do www só deixa passar `/`, `/lp/*`, `/robots.txt`, `/sitemap.xml` e `/favicon.ico`.
- **Vídeo novo** vai em `lp/video/` (MP4 H.264, 540×960, sem áudio), com a capa em `lp/img/capa-<nome>.webp` e um `<li>` na lista `#v-itens` do `index.html` (`data-v` = nome do arquivo, `data-cat` = assunto, `data-r` = a resposta em uma frase). A CSP libera vídeo só da própria página (`media-src 'self'`).
- **Domínio novo de medição** (TikTok, por exemplo) precisa entrar na CSP do `_headers`.
- **Telas do app:** as fotos `n-*.webp` saem do app atual com a consultoria fictícia (`app/e2e/marketing/`). A versão `-m.webp` é o recorte ampliado do celular, servido por `<picture>` até 700 px. Imagem trocada ganha **nome novo** (`-2`), porque `lp/img/` fica 30 dias guardada no navegador. Nunca use dado de aluno real.
- **Só o que está no ar:** função nova entra na página quando estiver ligada em produção; o que falta leva "Em breve" (hoje: Overtraining Pay e chat pelo WhatsApp).
- **Seções (28/12/2026):** hero, comparação, funcionalidades (treino, dieta, aluno, motivação, acompanhamento, agenda, Over, divulgação), negócio, marca, "o que mais vem junto", vídeos, preços, dúvidas e chamada final.
- **Vermelho:** no máximo um elemento por seção além do logo, sempre sólido.

## Testar no computador

Precisa de Python 3 e, para os testes automáticos, de Node com Playwright.

```
python site-testes/servidor.py 8765
```

Abre a landing em `http://127.0.0.1:8765/` com os mesmos cabeçalhos do `_headers`. Com o servidor ligado:

```
cd site-testes
node testes.mjs       # CSP, consentimento, formulário, links, celular, cortes na lateral em cinco larguras
node acesso.mjs       # contraste, textos alternativos, rótulos, teclado
node desempenho.mjs   # carregamento em celular e rede lentos, simulados
```

Os testes trocam a API, o Turnstile, o GA4 e o Meta por respostas simuladas. Nada é enviado para fora.
