// Service Worker do Overtraining (App Shell público).
// Regra inegociável (LGPD / multi-tenant): NUNCA interceptar ou armazenar em cache /api/* nem respostas privadas.
const VERSAO = '__OVERTRAINING_SW_VERSION__';
const PRECACHE = /*__OVERTRAINING_PRECACHE__*/ [
  '/index.html',
  '/manifest.json',
  '/favicon.ico',
  '/icon-192.png',
  '/icon-512.png',
];

const PREFIXO_CACHE = 'overtraining-';
const CACHE_SHELL = 'overtraining-shell-' + VERSAO;
const CACHE_ESTATICO = 'overtraining-static-' + VERSAO;

function podeCachear(resposta) {
  if (!resposta || resposta.status !== 200 || resposta.type !== 'basic') {
    return false;
  }
  const cacheControl = (resposta.headers.get('Cache-Control') || '').toLowerCase();
  if (/\b(no-store|private)\b/.test(cacheControl)) {
    return false;
  }
  return true;
}

function ehAssetEstaticoHashado(pathname) {
  return (
    pathname.startsWith('/_expo/static/') ||
    pathname.endsWith('.woff2') ||
    pathname.endsWith('.ttf')
  );
}

function ehRecursoPublicoDoShell(pathname) {
  return (
    pathname === '/manifest.json' ||
    pathname === '/apple-touch-icon.png' ||
    pathname.startsWith('/favicon.') ||
    /^\/icon-[^/]+\.png$/.test(pathname)
  );
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(CACHE_SHELL);
      await Promise.allSettled(
        PRECACHE.map(async (caminho) => {
          const resposta = await fetch(new Request(caminho, { cache: 'reload' }));
          if (podeCachear(resposta)) {
            await cache.put(caminho, resposta.clone());
          }
        })
      );
      // Só pula espera automaticamente na 1ª instalação; quando já existe SW ativo,
      // aguarda o comando explícito SKIP_WAITING para não derrubar edição em andamento.
      if (!self.registration.active) {
        await self.skipWaiting();
      }
    })()
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const nomes = await caches.keys();
      await Promise.all(
        nomes
          .filter(
            (nome) =>
              nome.startsWith(PREFIXO_CACHE) &&
              nome !== CACHE_SHELL &&
              nome !== CACHE_ESTATICO
          )
          .map((nome) => caches.delete(nome))
      );
      await self.clients.claim();
    })()
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') {
    return;
  }

  const url = new URL(req.url);
  if (url.origin !== self.location.origin) {
    return;
  }
  if (url.pathname === '/api' || url.pathname.startsWith('/api/')) {
    return;
  }
  if (url.pathname === '/sw.js') {
    return;
  }

  // Navegação SPA: Network-First com fallback offline para /index.html.
  if (req.mode === 'navigate') {
    event.respondWith(
      (async () => {
        try {
          const resposta = await fetch(req);
          const tipoConteudo = (resposta.headers.get('Content-Type') || '').toLowerCase();
          if (podeCachear(resposta) && tipoConteudo.includes('text/html')) {
            const cache = await caches.open(CACHE_SHELL);
            await cache.put('/index.html', resposta.clone());
          }
          return resposta;
        } catch {
          const emCache = await caches.match('/index.html');
          if (emCache) {
            return emCache;
          }
          throw new Error('Sem conexão e sem /index.html em cache.');
        }
      })()
    );
    return;
  }

  // Assets estáticos hashados e fontes: Cache-First em CACHE_ESTATICO (com fallback para PRECACHE em CACHE_SHELL).
  if (ehAssetEstaticoHashado(url.pathname)) {
    event.respondWith(
      (async () => {
        const cache = await caches.open(CACHE_ESTATICO);
        const emCache = (await cache.match(req)) || (await caches.match(req));
        if (emCache) {
          return emCache;
        }
        const resposta = await fetch(req);
        if (podeCachear(resposta)) {
          await cache.put(req, resposta.clone());
        }
        return resposta;
      })()
    );
    return;
  }

  // Manifesto e ícones públicos da mesma origem: Stale-While-Revalidate em CACHE_SHELL.
  if (ehRecursoPublicoDoShell(url.pathname)) {
    event.respondWith(
      (async () => {
        const cache = await caches.open(CACHE_SHELL);
        const emCache = await cache.match(req);
        const atualizacao = fetch(req)
          .then(async (resposta) => {
            if (podeCachear(resposta)) {
              await cache.put(req, resposta.clone());
            }
            return resposta;
          })
          .catch(() => undefined);

        if (emCache) {
          event.waitUntil(atualizacao);
          return emCache;
        }
        const respostaRede = await atualizacao;
        if (respostaRede) {
          return respostaRede;
        }
        throw new Error('Recurso público indisponível offline.');
      })()
    );
  }
});

self.addEventListener('message', (event) => {
  const tipo = event.data && event.data.type;
  if (tipo === 'SKIP_WAITING') {
    event.waitUntil(self.skipWaiting());
    return;
  }
  if (tipo === 'LIMPAR_CACHE_SESSAO') {
    event.waitUntil(
      (async () => {
        const nomes = await caches.keys();
        await Promise.all(
          nomes
            .filter((nome) => nome !== CACHE_SHELL && nome !== CACHE_ESTATICO)
            .map((nome) => caches.delete(nome))
        );
      })()
    );
  }
});
