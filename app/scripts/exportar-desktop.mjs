import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { acharPedacos, adiarPedacoComum, listarAssetsEstaticos } from './pos-export-pwa.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const dirApp = path.resolve(__dirname, '..');
const dirSaida = path.join(dirApp, 'dist-desktop');
const arquivoIndex = path.join(dirSaida, 'index.html');

const modoLocal = process.argv.includes('--local');
const urlApiPadrao = modoLocal
  ? 'http://localhost:8088/api'
  : 'https://overtraining.app/api';
const ambientePadrao = modoLocal ? 'dev' : '1';

const urlApi = process.env.EXPO_PUBLIC_API_URL?.trim() || urlApiPadrao;
const ambienteDesktop =
  process.env.EXPO_PUBLIC_AMBIENTE_DESKTOP?.trim() || ambientePadrao;

const envExportacao = {
  ...process.env,
  EXPO_PUBLIC_AMBIENTE_DESKTOP: ambienteDesktop,
  EXPO_PUBLIC_API_URL: urlApi,
};

console.log(`[desktop] Exportando bundle web do Overtraining para ${dirSaida}...`);
console.log(`[desktop] EXPO_PUBLIC_AMBIENTE_DESKTOP=${ambienteDesktop}`);
console.log(`[desktop] EXPO_PUBLIC_API_URL=${urlApi}`);

const cliExpo = path.join(dirApp, 'node_modules', 'expo', 'bin', 'cli');
const resultado = spawnSync(
  process.execPath,
  [cliExpo, 'export', '--platform', 'web', '--output-dir', 'dist-desktop'],
  {
    cwd: dirApp,
    env: envExportacao,
    stdio: 'inherit',
  },
);

if (resultado.error) {
  console.error('[desktop] Falha ao iniciar expo export:', resultado.error.message);
  process.exit(1);
}

if (resultado.status !== 0) {
  console.error(`[desktop] expo export terminou com código ${resultado.status}.`);
  process.exit(resultado.status ?? 1);
}

if (!fs.existsSync(arquivoIndex)) {
  console.error('[desktop] Arquivo dist-desktop/index.html não foi gerado.');
  process.exit(1);
}

let html = fs.readFileSync(arquivoIndex, 'utf8');

// Garante título "Overtraining".
if (/<title>[\s\S]*?<\/title>/i.test(html)) {
  html = html.replace(/<title>[\s\S]*?<\/title>/i, '<title>Overtraining</title>');
} else if (/<\/head>/i.test(html)) {
  html = html.replace(/<\/head>/i, '  <title>Overtraining</title>\n</head>');
}

// Garante meta viewport.
if (!/<meta\s+name=["']viewport["']/i.test(html) && /<\/head>/i.test(html)) {
  html = html.replace(
    /<\/head>/i,
    '  <meta name="viewport" content="width=device-width, initial-scale=1, shrink-to-fit=no" />\n</head>',
  );
}

// Remove manifest PWA e eventuais registros inline de service worker para evitar prompt de instalação no WebView.
html = html.replace(/<link\b[^>]*rel=["']manifest["'][^>]*>\s*/gi, '');
html = html.replace(
  /<script\b[^>]*>[\s\S]*?serviceWorker[\s\S]*?<\/script>\s*/gi,
  '',
);

// Estilo base desktop: scrollbars finas no WebView2 (a tela de abertura oficial já vem no index.html da main).
const estiloDesktop = `
  <style id="overtraining-desktop-base">
    html, body { background-color: #0A0A0A; margin: 0; padding: 0; }
    * { scrollbar-width: thin; scrollbar-color: rgba(128, 128, 128, 0.35) transparent; }
    ::-webkit-scrollbar { width: 7px; height: 7px; }
    ::-webkit-scrollbar-track { background: transparent; }
    ::-webkit-scrollbar-thumb { background: rgba(128, 128, 128, 0.35); border-radius: 999px; }
    ::-webkit-scrollbar-thumb:hover { background: rgba(128, 128, 128, 0.55); }
    html.ovt-em-segundo-plano *,
    html.ovt-em-segundo-plano *::before,
    html.ovt-em-segundo-plano *::after {
      animation-play-state: paused !important;
      transition-duration: 0ms !important;
    }
  </style>
`;
if (/<\/head>/i.test(html) && !html.includes('id="overtraining-desktop-base"')) {
  html = html.replace(/<\/head>/i, `${estiloDesktop}</head>`);
}

// Script estático leve para inicializar a rota de painéis divididos (?ovt_painel=1&ovt_rota=...)
// sem violar script-src 'self' e garantindo 200 OK no asset server do Tauri 2 (index.html).
const arquivoRotaPainel = path.join(dirSaida, 'ovt-rota-painel.js');
fs.writeFileSync(
  arquivoRotaPainel,
  `(function(){try{var p=new URLSearchParams(window.location.search);if(p.get('ovt_painel')==='1'){var r=p.get('ovt_rota');if(r&&r.startsWith('/')&&!r.startsWith('//')){var sep=r.indexOf('?')>=0?'&':'?';window.history.replaceState(null,'',r+sep+'ovt_painel=1');}}}catch(e){}})();\n`,
  'utf8',
);
if (/<\/head>/i.test(html) && !html.includes('src="/ovt-rota-painel.js"')) {
  html = html.replace(/<\/head>/i, '  <script src="/ovt-rota-painel.js"></script>\n</head>');
}

// Como na web (pos-export-pwa.mjs): o pedaço comum às áreas sai do HTML e só é lido junto com a área, sem atrasar a tela de
// entrada. Tudo vem do próprio aplicativo, sem rede.
html = adiarPedacoComum(html, acharPedacos(listarAssetsEstaticos(dirSaida)), (asset) => fs.readFileSync(path.join(dirSaida, asset), 'utf8'));

fs.writeFileSync(arquivoIndex, html, 'utf8');

// Verifica que há ao menos um bundle JS referenciado no HTML.
const referenciasScript = [...html.matchAll(/<script\b[^>]*src=["']([^"']+)["']/gi)].map(
  (m) => m[1],
);
if (referenciasScript.length === 0) {
  console.error('[desktop] Nenhum script de bundle foi encontrado em dist-desktop/index.html.');
  process.exit(1);
}

for (const src of referenciasScript) {
  const caminhoRelativo = src.replace(/^\/+/, '');
  const caminhoCompleto = path.join(dirSaida, caminhoRelativo);
  if (!fs.existsSync(caminhoCompleto)) {
    console.error(`[desktop] Bundle referenciado não encontrado: ${caminhoRelativo}`);
    process.exit(1);
  }
}

console.log(
  `[desktop] Exportação concluída com sucesso (${referenciasScript.length} script(s) verificado(s)).`,
);
