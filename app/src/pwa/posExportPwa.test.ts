import { execFileSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const APP_DIR = resolve(__dirname, '../..');
const PUBLIC_DIR = join(APP_DIR, 'public');
const SCRIPT_POS_EXPORT = join(APP_DIR, 'scripts', 'pos-export-pwa.mjs');

function lerDimensoesPng(caminhoArquivo: string): { largura: number; altura: number } {
  const bytes = readFileSync(caminhoArquivo);
  const assinaturaPng = bytes.subarray(0, 8).toString('hex');
  expect(assinaturaPng).toBe('89504e470d0a1a0a');
  return {
    largura: bytes.readUInt32BE(16),
    altura: bytes.readUInt32BE(20),
  };
}

describe('Infraestrutura PWA (manifesto, ícones, sw.js e pós-build)', () => {
  it('manifest.json tem campos PWA obrigatórios e os 4 ícones PNG existem com dimensões válidas', () => {
    const manifest = JSON.parse(readFileSync(join(PUBLIC_DIR, 'manifest.json'), 'utf8')) as {
      id: string;
      name: string;
      short_name: string;
      description: string;
      start_url: string;
      scope: string;
      display: string;
      orientation: string;
      background_color: string;
      theme_color: string;
      icons: { src: string; sizes: string; type: string; purpose?: string }[];
    };

    expect(manifest.id).toBe('/');
    expect(manifest.start_url).toBe('/entrar');
    expect(manifest.scope).toBe('/');
    expect(manifest.display).toBe('standalone');
    expect(manifest.orientation).toBe('any');
    expect(manifest.background_color).toBe('#0A0A0A');
    expect(manifest.theme_color).toBe('#0A0A0A');
    expect(manifest.description).toBeTruthy();
    expect(manifest.icons).toHaveLength(4);

    const esperados = [
      { src: '/icon-192.png', sizes: '192x192', purpose: 'any', lado: 192 },
      { src: '/icon-512.png', sizes: '512x512', purpose: 'any', lado: 512 },
      { src: '/icon-maskable-192.png', sizes: '192x192', purpose: 'maskable', lado: 192 },
      { src: '/icon-maskable-512.png', sizes: '512x512', purpose: 'maskable', lado: 512 },
    ];

    for (const esperado of esperados) {
      const icone = manifest.icons.find((i) => i.src === esperado.src);
      expect(icone).toBeDefined();
      expect(icone?.sizes).toBe(esperado.sizes);
      expect(icone?.type).toBe('image/png');
      expect(icone?.purpose).toBe(esperado.purpose);

      const caminhoFisico = join(PUBLIC_DIR, esperado.src.slice(1));
      expect(existsSync(caminhoFisico)).toBe(true);
      expect(lerDimensoesPng(caminhoFisico)).toEqual({
        largura: esperado.lado,
        altura: esperado.lado,
      });
    }
  });

  it('sw.js exclui /api/*, /sw.js, métodos != GET, outras origens e respostas no-store/private', () => {
    const sw = readFileSync(join(PUBLIC_DIR, 'sw.js'), 'utf8');

    expect(sw).toContain("req.method !== 'GET'");
    expect(sw).toContain('url.origin !== self.location.origin');
    expect(sw).toContain("url.pathname === '/api' || url.pathname.startsWith('/api/')");
    expect(sw).toContain("url.pathname === '/sw.js'");
    expect(sw).toMatch(/no-store\|private/);
    expect(sw).toContain("resposta.status !== 200 || resposta.type !== 'basic'");
    expect(sw).toContain("tipo === 'SKIP_WAITING'");
    expect(sw).toContain("tipo === 'LIMPAR_CACHE_SESSAO'");
  });

  it('pos-export-pwa.mjs injeta hash de versão e lista de precache em dist/sw.js sem incluir /api/*', () => {
    const dirTemp = mkdtempSync(join(tmpdir(), 'overtraining-pwa-test-'));
    try {
      mkdirSync(join(dirTemp, '_expo', 'static', 'js', 'web'), { recursive: true });
      mkdirSync(join(dirTemp, '_expo', 'static', 'css'), { recursive: true });

      const html = `<!DOCTYPE html>
<html lang="pt-BR">
  <head>
    <link rel="stylesheet" href="/_expo/static/css/app-a1b2c3.css" />
    <link rel="manifest" href="/manifest.json" />
  </head>
  <body>
    <div id="root"></div>
    <script src="/_expo/static/js/web/entry-d4e5f6.js" defer></script>
    <script src="https://challenges.cloudflare.com/turnstile/v0/api.js" defer></script>
  </body>
</html>`;

      writeFileSync(join(dirTemp, 'index.html'), html, 'utf8');
      writeFileSync(join(dirTemp, '_expo', 'static', 'js', 'web', 'entry-d4e5f6.js'), 'console.log("ok");', 'utf8');
      writeFileSync(join(dirTemp, '_expo', 'static', 'css', 'app-a1b2c3.css'), 'body{}', 'utf8');
      copyFileSync(join(PUBLIC_DIR, 'manifest.json'), join(dirTemp, 'manifest.json'));
      copyFileSync(join(PUBLIC_DIR, 'icon-192.png'), join(dirTemp, 'icon-192.png'));
      copyFileSync(join(PUBLIC_DIR, 'icon-maskable-512.png'), join(dirTemp, 'icon-maskable-512.png'));
      copyFileSync(join(PUBLIC_DIR, 'sw.js'), join(dirTemp, 'sw.js'));

      execFileSync(process.execPath, [SCRIPT_POS_EXPORT, '--dist', dirTemp], {
        stdio: 'pipe',
      });

      const swGerado = readFileSync(join(dirTemp, 'sw.js'), 'utf8');
      expect(swGerado).not.toContain('__OVERTRAINING_SW_VERSION__');
      expect(swGerado).not.toContain('/*__OVERTRAINING_PRECACHE__*/');

      const matchVersao = swGerado.match(/const VERSAO = '([a-f0-9]{12})';/);
      expect(matchVersao).not.toBeNull();

      const matchPrecache = swGerado.match(/const PRECACHE = (\[[\s\S]*?\]);/);
      expect(matchPrecache).not.toBeNull();

      const precache = JSON.parse(matchPrecache![1]) as string[];
      expect(precache).toContain('/index.html');
      expect(precache).toContain('/manifest.json');
      expect(precache).toContain('/icon-192.png');
      expect(precache).toContain('/icon-maskable-512.png');
      expect(precache).toContain('/_expo/static/css/app-a1b2c3.css');
      expect(precache).toContain('/_expo/static/js/web/entry-d4e5f6.js');
      expect(precache.some((item) => item.includes('cloudflare') || item.startsWith('/api'))).toBe(false);

      // Aviso de versão nova: a mesma versão no sw.js, no version.json e na meta do index.html.
      const versao = matchVersao![1];
      expect(JSON.parse(readFileSync(join(dirTemp, 'version.json'), 'utf8'))).toEqual({ versao, versaoMinima: null });
      const htmlGerado = readFileSync(join(dirTemp, 'index.html'), 'utf8');
      expect(htmlGerado.match(/<meta name="overtraining-version" content="([a-f0-9]{12})" \/>/)?.[1]).toBe(versao);
      expect(htmlGerado.indexOf('overtraining-version')).toBeLessThan(htmlGerado.indexOf('</head>'));
      expect(precache).not.toContain('/version.json');
      // Número que cresce, para a API: não entra no hash, então rodar de novo (outro minuto) mantém a versão.
      expect(htmlGerado).toMatch(/<meta name="overtraining-build" content="20\d{10}" \/>/);
      writeFileSync(join(dirTemp, 'index.html'), htmlGerado.replace(/(overtraining-build" content=")\d+/, '$1202001010000'), 'utf8');
      copyFileSync(join(PUBLIC_DIR, 'sw.js'), join(dirTemp, 'sw.js'));
      execFileSync(process.execPath, [SCRIPT_POS_EXPORT, '--dist', dirTemp], { stdio: 'pipe' });
      expect((JSON.parse(readFileSync(join(dirTemp, 'version.json'), 'utf8')) as { versao: string }).versao).toBe(versao);
      expect(readFileSync(join(dirTemp, 'index.html'), 'utf8').match(/overtraining-build/g)).toHaveLength(1);
    } finally {
      rmSync(dirTemp, { recursive: true, force: true });
    }
  });

  /** Monta um export com as três áreas; `entrada` é o conteúdo do pacote inicial. */
  function exportarComAreas(entrada: string): { html: string; sw: string } {
    const dirTemp = mkdtempSync(join(tmpdir(), 'overtraining-pwa-areas-'));
    try {
      const js = join(dirTemp, '_expo', 'static', 'js', 'web');
      mkdirSync(js, { recursive: true });
      const nomes = ['__common-c0c0', 'entry-e0e0', 'aluno-a1a1', 'treinador-b2b2', 'publicas-d3d3'];
      for (const nome of nomes) writeFileSync(join(js, `${nome}.js`), nome.startsWith('entry') ? entrada : '', 'utf8');
      const html = `<html><head></head><body><div id="root"></div>
  <script src="/_expo/static/js/web/__common-c0c0.js" defer></script>
  <script src="/_expo/static/js/web/entry-e0e0.js" defer></script>
</body></html>`;
      writeFileSync(join(dirTemp, 'index.html'), html, 'utf8');
      copyFileSync(join(PUBLIC_DIR, 'sw.js'), join(dirTemp, 'sw.js'));
      execFileSync(process.execPath, [SCRIPT_POS_EXPORT, '--dist', dirTemp], { stdio: 'pipe' });
      return { html: readFileSync(join(dirTemp, 'index.html'), 'utf8'), sw: readFileSync(join(dirTemp, 'sw.js'), 'utf8') };
    } finally {
      rmSync(dirTemp, { recursive: true, force: true });
    }
  }
  const PEDACOS_CONHECIDOS = ['aluno-a1a1', 'treinador-b2b2', 'publicas-d3d3'].map((n) => `"/_expo/static/js/web/${n}.js"`).join(',');

  it('tira o pedaço comum do HTML, guarda os endereços na meta e diz ao sw.js os arquivos das áreas', () => {
    const { html, sw } = exportarComAreas(`[${PEDACOS_CONHECIDOS}]`);
    expect(html).not.toContain('src="/_expo/static/js/web/__common-c0c0.js"');
    expect(html).toContain('src="/_expo/static/js/web/entry-e0e0.js"');
    const meta = html.match(/<meta name="overtraining-pedacos" content='([^']+)'/)?.[1];
    expect(JSON.parse(meta!)).toEqual({
      aluno: '/_expo/static/js/web/aluno-a1a1.js',
      treinador: '/_expo/static/js/web/treinador-b2b2.js',
      publicas: '/_expo/static/js/web/publicas-d3d3.js',
      comum: '/_expo/static/js/web/__common-c0c0.js',
    });
    expect(JSON.parse(sw.match(/const AREAS = (\{[^}]*\});/)![1])).toEqual({
      aluno: '/_expo/static/js/web/aluno-a1a1.js',
      treinador: '/_expo/static/js/web/treinador-b2b2.js',
      comum: '/_expo/static/js/web/__common-c0c0.js',
    });
  });

  it('mantém o pedaço comum no HTML se o pacote inicial busca outro pedaço, que poderia depender dele', () => {
    const { html } = exportarComAreas(`[${PEDACOS_CONHECIDOS},"/_expo/static/js/web/Outro-f4f4.js"]`);
    expect(html).toContain('src="/_expo/static/js/web/__common-c0c0.js"');
    expect(html).not.toContain('overtraining-pedacos');
  });
});
