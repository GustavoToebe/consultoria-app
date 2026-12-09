// Pós-build PWA: carimba a versão (hash SHA-256) e a lista de PRECACHE em dist/sw.js.
import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { dirname, extname, join, relative, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const EXTENSOES_ESTATICAS = new Set(['.js', '.css', '.woff2', '.ttf']);
const ICONES_CANDIDATOS = [
  '/favicon.ico',
  '/favicon.svg',
  '/apple-touch-icon.png',
  '/icon-192.png',
  '/icon-512.png',
  '/icon-maskable-192.png',
  '/icon-maskable-512.png',
];

const PLACEHOLDER_VERSAO = '__OVERTRAINING_SW_VERSION__';
const REGEX_PRECACHE = /\/\*__OVERTRAINING_PRECACHE__\*\/\s*\[[\s\S]*?\];/;

function normalizarCaminhoPublico(caminhoBruto) {
  if (!caminhoBruto) return null;
  const limpo = caminhoBruto.trim().split('#')[0].split('?')[0];
  if (!limpo || /^(https?:)?\/\//i.test(limpo) || limpo.startsWith('data:')) {
    return null;
  }
  const comBarra = limpo.startsWith('/') ? limpo : '/' + limpo.replace(/^\.\//, '');
  if (comBarra === '/sw.js' || comBarra === '/api' || comBarra.startsWith('/api/')) {
    return null;
  }
  return comBarra;
}

export function extrairReferenciasDoHtml(indexHtml) {
  const referencias = [];
  const regex = /\b(?:src|href)\s*=\s*["']([^"']+)["']/gi;
  for (const match of indexHtml.matchAll(regex)) {
    const caminho = normalizarCaminhoPublico(match[1]);
    if (!caminho) continue;
    const ext = extname(caminho).toLowerCase();
    if (ext === '.js' || ext === '.css') {
      referencias.push(caminho);
    }
  }
  return [...new Set(referencias)];
}

export function listarAssetsEstaticos(distDir) {
  const pastaEstaticos = join(distDir, '_expo', 'static');
  if (!existsSync(pastaEstaticos)) {
    return [];
  }
  const encontrados = [];
  function percorrer(pasta) {
    for (const entrada of readdirSync(pasta)) {
      const completo = join(pasta, entrada);
      const info = statSync(completo);
      if (info.isDirectory()) {
        percorrer(completo);
      } else if (info.isFile() && EXTENSOES_ESTATICAS.has(extname(entrada).toLowerCase())) {
        const rel = '/' + relative(distDir, completo).split('\\').join('/');
        encontrados.push(rel);
      }
    }
  }
  percorrer(pastaEstaticos);
  return encontrados.sort();
}

export function calcularVersaoPwa(indexHtml, assetsRelativos) {
  const hash = createHash('sha256');
  hash.update(indexHtml);
  hash.update('\n');
  hash.update([...assetsRelativos].sort().join('\n'));
  return hash.digest('hex').slice(0, 12);
}

export function montarListaPrecache(distDir, indexHtml) {
  const itens = ['/index.html'];
  if (existsSync(join(distDir, 'manifest.json'))) {
    itens.push('/manifest.json');
  }
  for (const icone of ICONES_CANDIDATOS) {
    if (existsSync(join(distDir, icone.slice(1)))) {
      itens.push(icone);
    }
  }
  for (const ref of extrairReferenciasDoHtml(indexHtml)) {
    itens.push(ref);
  }
  return [...new Set(itens)];
}

export function carimbarServiceWorker(distDir) {
  const raiz = resolve(distDir);
  const caminhoIndex = join(raiz, 'index.html');
  const caminhoSw = join(raiz, 'sw.js');

  if (!existsSync(caminhoIndex)) {
    throw new Error(`Arquivo não encontrado: ${caminhoIndex}`);
  }
  if (!existsSync(caminhoSw)) {
    throw new Error(`Arquivo não encontrado: ${caminhoSw}`);
  }

  const indexHtml = readFileSync(caminhoIndex, 'utf8');
  const swOriginal = readFileSync(caminhoSw, 'utf8');

  if (!swOriginal.includes(PLACEHOLDER_VERSAO)) {
    throw new Error(`Placeholder ${PLACEHOLDER_VERSAO} ausente em ${caminhoSw}`);
  }
  if (!REGEX_PRECACHE.test(swOriginal)) {
    throw new Error(`Placeholder /*__OVERTRAINING_PRECACHE__*/ ausente em ${caminhoSw}`);
  }

  const assetsEstaticos = listarAssetsEstaticos(raiz);
  const versao = calcularVersaoPwa(indexHtml, assetsEstaticos);
  const precache = montarListaPrecache(raiz, indexHtml);

  const swCarimbado = swOriginal
    .replaceAll(PLACEHOLDER_VERSAO, versao)
    .replace(REGEX_PRECACHE, () => `${JSON.stringify(precache, null, 2)};`);

  writeFileSync(caminhoSw, swCarimbado, 'utf8');
  return { versao, precache, assetsEstaticos, caminhoSw };
}

export function parseArgs(argv, appDir) {
  let distDir = resolve(appDir, 'dist');
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--dist' && argv[i + 1]) {
      distDir = resolve(argv[i + 1]);
      i++;
    }
  }
  return { distDir };
}

const ehExecucaoDireta =
  process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href;

if (ehExecucaoDireta) {
  const appDir = resolve(dirname(fileURLToPath(import.meta.url)), '..');
  const { distDir } = parseArgs(process.argv.slice(2), appDir);
  const resultado = carimbarServiceWorker(distDir);
  console.log(
    `[pos-export-pwa] sw.js carimbado: versao=${resultado.versao}, precache=${resultado.precache.length} itens (${resultado.caminhoSw})`
  );
}
