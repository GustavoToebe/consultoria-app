// Faz o papel do Caddy da produção na regressão com a API real: serve a web exportada (qualquer caminho que não é arquivo
// cai no `index.html`) e repassa `/api/**` para a API, sem o prefixo. O `Host` do navegador vai junto, para a API ver a
// mesma origem.
import { createReadStream, existsSync, statSync } from 'node:fs';
import { createServer, request } from 'node:http';
import { extname, join, normalize, resolve } from 'node:path';

const [pasta, porta, portaDaApi] = process.argv.slice(2);
const raiz = resolve(pasta);
const TIPOS = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.ico': 'image/x-icon',
  '.ttf': 'font/ttf', '.woff': 'font/woff', '.woff2': 'font/woff2',
};

if (!existsSync(join(raiz, 'index.html'))) throw new Error(`Exporte a web antes: não há index.html em ${raiz}`);

createServer((req, res) => {
  if (req.url.startsWith('/api/')) {
    const api = request({ host: '127.0.0.1', port: portaDaApi, method: req.method, path: req.url.slice(4), headers: req.headers }, (resposta) => {
      res.writeHead(resposta.statusCode, resposta.headers);
      resposta.pipe(res);
    });
    api.on('error', () => res.writeHead(502).end());
    req.pipe(api);
    return;
  }
  const arquivo = normalize(join(raiz, decodeURIComponent(new URL(req.url, 'http://localhost').pathname)));
  const servido = arquivo.startsWith(raiz) && existsSync(arquivo) && statSync(arquivo).isFile() ? arquivo : join(raiz, 'index.html');
  res.writeHead(200, { 'Content-Type': TIPOS[extname(servido)] ?? 'application/octet-stream' });
  createReadStream(servido).pipe(res);
}).listen(Number(porta), '127.0.0.1', () => console.log(`web em http://localhost:${porta} (${raiz}), API na porta ${portaDaApi}`));
