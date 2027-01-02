// Gera as imagens da marca do instalador e do desinstalador do Windows (NSIS só aceita BMP), em src-tauri/instalador/.
// Rodar depois de mudar a marca: node desktop/scripts/gerar-imagens-do-instalador.mjs (usa o Playwright de app/).
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const raiz = new URL('../../', import.meta.url);
const { chromium } = createRequire(new URL('app/package.json', raiz))('@playwright/test');

/** BMP de 24 bits sem compressão: linhas de baixo para cima, BGR, cada uma alinhada em 4 bytes. */
function bmp(largura, altura, rgba) {
  const linha = Math.ceil((largura * 3) / 4) * 4;
  const arquivo = Buffer.alloc(54 + linha * altura);
  arquivo.write('BM');
  arquivo.writeUInt32LE(arquivo.length, 2);
  arquivo.writeUInt32LE(54, 10);
  arquivo.writeUInt32LE(40, 14);
  arquivo.writeInt32LE(largura, 18);
  arquivo.writeInt32LE(altura, 22);
  arquivo.writeUInt16LE(1, 26);
  arquivo.writeUInt16LE(24, 28);
  for (let y = 0; y < altura; y += 1) {
    for (let x = 0; x < largura; x += 1) {
      const origem = (y * largura + x) * 4;
      const destino = 54 + (altura - 1 - y) * linha + x * 3;
      arquivo[destino] = rgba[origem + 2];
      arquivo[destino + 1] = rgba[origem + 1];
      arquivo[destino + 2] = rgba[origem];
    }
  }
  return arquivo;
}

const pasta = new URL('desktop/src-tauri/instalador/', raiz);
mkdirSync(pasta, { recursive: true });
const navegador = await chromium.launch();
const pagina = await navegador.newPage();

// Topo das páginas do desinstalador (branco): as três barras (o desenho do inicio-desktop.html, 126 × 106) e o nome.
const topo = await pagina.evaluate(() => {
  const tela = Object.assign(document.createElement('canvas'), { width: 150, height: 57 });
  const c = tela.getContext('2d');
  c.fillStyle = '#FFFFFF';
  c.fillRect(0, 0, 150, 57);
  const escala = 28 / 126;
  c.fillStyle = '#E11D2A';
  for (const y of [0, 41, 82]) {
    c.beginPath();
    c.roundRect(10, 17 + y * escala, 126 * escala, 24 * escala, 5 * escala);
    c.fill();
  }
  c.fillStyle = '#0A0A0A';
  c.font = "600 11.5px 'Segoe UI', system-ui, sans-serif";
  c.letterSpacing = '1px';
  c.textBaseline = 'middle';
  c.fillText('OVERTRAINING', 46, 29);
  return Array.from(c.getImageData(0, 0, 150, 57).data);
});
writeFileSync(fileURLToPath(new URL('topo.bmp', pasta)), bmp(150, 57, topo));

// Marca da janela do instalador: o logo branco sobre o fundo escuro, 332 × 23 a 96 DPI, uma imagem por escala de tela
// (as mesmas medidas que o janela.nsh pede).
const logo = `data:image/svg+xml;base64,${readFileSync(new URL('app/assets/marca/logo-branco.svg', raiz)).toString('base64')}`;
for (const escala of [100, 125, 150, 175, 200]) {
  const largura = Math.round((332 * escala) / 100);
  const altura = Math.round((23 * escala) / 100);
  const pontos = await pagina.evaluate(async ({ logo, largura, altura }) => {
    const imagem = new Image();
    imagem.src = logo;
    await imagem.decode();
    const tela = Object.assign(document.createElement('canvas'), { width: largura, height: altura });
    const c = tela.getContext('2d');
    c.fillStyle = '#0A0A0A';
    c.fillRect(0, 0, largura, altura);
    const alta = (largura * 724) / 10325; // a proporção do viewBox do logo
    c.drawImage(imagem, 0, (altura - alta) / 2, largura, alta);
    return Array.from(c.getImageData(0, 0, largura, altura).data);
  }, { logo, largura, altura });
  writeFileSync(fileURLToPath(new URL(`marca-${escala}.bmp`, pasta)), bmp(largura, altura, pontos));
}
await navegador.close();
