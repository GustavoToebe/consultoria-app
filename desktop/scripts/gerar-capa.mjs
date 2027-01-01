// Gera a capa nativa da janela de início (desktop/src-tauri/src/capa.png): o topo do inicio-desktop.html, em 2x.
// Rodar depois de mudar a marca ou o fundo da página: node desktop/scripts/gerar-capa.mjs (usa o Playwright de app/).
import { createRequire } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';

const raiz = new URL('../../', import.meta.url);
const { chromium } = createRequire(new URL('app/package.json', raiz))('@playwright/test');
const navegador = await chromium.launch();
const pagina = await navegador.newPage({ viewport: { width: 300, height: 340 }, deviceScaleFactor: 2 });
await pagina.goto(pathToFileURL(fileURLToPath(new URL('app/public/inicio-desktop.html', raiz))).href);
// Só a marca e o fundo: o que muda (carregamento e textos) é da página.
await pagina.addStyleTag({ content: '.andamento, #situacao, #detalhe, #abrir { visibility: hidden }' });
await pagina.screenshot({ path: fileURLToPath(new URL('desktop/src-tauri/src/capa.png', raiz)) });
await navegador.close();
