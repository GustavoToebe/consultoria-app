// Pós-build PWA: carimba a versão (hash SHA-256) e a lista de PRECACHE em dist/sw.js, grava dist/version.json e põe a
// mesma versão no index.html (<meta name="overtraining-version">): o app compara as duas para avisar de versão nova.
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
const REGEX_AREAS = /\/\*__OVERTRAINING_AREAS__\*\/\s*\{[^}]*\}/;
const REGEX_META_VERSAO = /\s*<meta name="overtraining-(?:version|build)"[^>]*>/g;
const PASTA_JS = '/_expo/static/js/web/';
/** Áreas da web baixadas à parte (src/roteador/areas/). As públicas não funcionam sem internet: ficam fora do sw.js. */
const AREAS = ['aluno', 'treinador', 'publicas'];

/** Número que cresce a cada publicação (`AAAAMMDDHHmm` em UTC): o app o manda à API. O hash continua sendo a identidade do build. */
export const numeroDoBuild = (agora) => agora.toISOString().replace(/\D/g, '').slice(0, 12);

/** Tira as metas (se o script já passou) e põe as novas antes de </head>. */
export function injetarMetaDeVersao(indexHtml, versao, build = numeroDoBuild(new Date())) {
  const limpo = indexHtml.replace(REGEX_META_VERSAO, '');
  if (!limpo.includes('</head>')) {
    throw new Error('index.html sem </head>: não dá para pôr a meta de versão');
  }
  return limpo.replace(
    '</head>',
    `  <meta name="overtraining-version" content="${versao}" />\n    <meta name="overtraining-build" content="${build}" />\n  </head>`,
  );
}

/** Acha o pedaço de cada área e o comum (`aluno-<hash>.js`, `__common-<hash>.js`) entre os arquivos do export. */
export function acharPedacos(assets) {
  const achar = (nome) => assets.find((a) => a.startsWith(PASTA_JS) && new RegExp(`^${nome}-[0-9a-f]+\\.js$`).test(a.slice(PASTA_JS.length)));
  return Object.fromEntries(
    [...AREAS.map((area) => [area, achar(area)]), ['comum', achar('__common')]].filter(([, caminho]) => caminho),
  );
}

/**
 * O Expo põe no HTML o pedaço comum (o que duas áreas usam), mas a tela de entrada não usa nada dele. Tira do HTML e deixa o
 * endereço numa `<meta>`, para `src/roteador/pedacoComum.ts` buscá-lo junto com a área. Só quando é seguro: se o pacote
 * inicial busca algum outro pedaço por conta própria (que poderia depender do comum), o HTML fica como o Expo escreveu.
 */
export function adiarPedacoComum(indexHtml, pedacos, lerArquivo) {
  const { comum } = pedacos;
  if (!comum || !AREAS.every((area) => pedacos[area])) return indexHtml;
  const etiqueta = new RegExp(`\\s*<script[^>]*src="${comum.replaceAll('.', '\\.')}"[^>]*></script>`);
  if (!etiqueta.test(indexHtml)) return indexHtml;
  const conhecidos = new Set(Object.values(pedacos));
  const iniciais = extrairReferenciasDoHtml(indexHtml).filter((a) => a.startsWith(PASTA_JS) && a !== comum);
  const buscados = iniciais.flatMap((a) => lerArquivo(a).match(/\/_expo\/static\/js\/web\/[^"'`\s]+?\.js/g) ?? []);
  const outros = buscados.filter((a) => !conhecidos.has(a) && !iniciais.includes(a));
  if (outros.length > 0) {
    console.warn(`[pos-export-pwa] pedaço comum mantido no HTML: o pacote inicial busca ${[...new Set(outros)].join(', ')}`);
    return indexHtml;
  }
  const meta = `  <meta name="overtraining-pedacos" content='${JSON.stringify(pedacos)}' />\n  </head>`;
  return indexHtml.replace(etiqueta, '').replace('</head>', () => meta);
}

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

  // A versão sai do HTML sem as metas (senão dependeria de si mesma e mudaria ao rodar de novo).
  const assetsEstaticos = listarAssetsEstaticos(raiz);
  const pedacos = acharPedacos(assetsEstaticos);
  const indexHtml = adiarPedacoComum(
    readFileSync(caminhoIndex, 'utf8').replace(REGEX_META_VERSAO, ''),
    pedacos,
    (caminho) => readFileSync(join(raiz, caminho), 'utf8'),
  );
  const swOriginal = readFileSync(caminhoSw, 'utf8');

  if (!swOriginal.includes(PLACEHOLDER_VERSAO)) {
    throw new Error(`Placeholder ${PLACEHOLDER_VERSAO} ausente em ${caminhoSw}`);
  }
  if (!REGEX_PRECACHE.test(swOriginal)) {
    throw new Error(`Placeholder /*__OVERTRAINING_PRECACHE__*/ ausente em ${caminhoSw}`);
  }

  const versao = calcularVersaoPwa(indexHtml, assetsEstaticos);
  const precache = montarListaPrecache(raiz, indexHtml);

  const { publicas: _publicas, ...areasDoSw } = pedacos;
  const swCarimbado = swOriginal
    .replaceAll(PLACEHOLDER_VERSAO, versao)
    .replace(REGEX_AREAS, () => JSON.stringify(areasDoSw))
    .replace(REGEX_PRECACHE, () => `${JSON.stringify(precache, null, 2)};`);

  writeFileSync(caminhoSw, swCarimbado, 'utf8');
  // `versaoMinima` nula = nenhuma versão obrigatória (o app só oferece "Atualizar"); quem quiser obrigar grava o hash.
  writeFileSync(join(raiz, 'version.json'), JSON.stringify({ versao, versaoMinima: null }), 'utf8');
  writeFileSync(caminhoIndex, injetarMetaDeVersao(indexHtml, versao), 'utf8');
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
    `[pos-export-pwa] sw.js, version.json e index.html carimbados: versao=${resultado.versao}, precache=${resultado.precache.length} itens (${resultado.caminhoSw})`
  );
}
