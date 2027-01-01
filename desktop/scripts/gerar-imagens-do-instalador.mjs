// Gera as imagens da marca do instalador e do desinstalador do Windows (NSIS só aceita BMP), em src-tauri/instalador/.
// Rodar depois de mudar a marca: node desktop/scripts/gerar-imagens-do-instalador.mjs (usa o Playwright de app/).
import { mkdirSync, writeFileSync } from 'node:fs';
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

// Nos tamanhos que o instalador pede. O topo das páginas é branco; a lateral da entrada e do fim é a capa escura do app.
const imagens = [
  { nome: 'topo.bmp', largura: 150, altura: 57, fundo: '#FFFFFF', texto: '#0A0A0A', marca: { x: 10, y: 17, largura: 28 }, palavra: { x: 46, y: 29, tamanho: 11.5, centro: false } },
  { nome: 'lateral.bmp', largura: 164, altura: 314, fundo: '#0A0A0A', texto: '#F2F0EC', marca: { x: 54, y: 92, largura: 56 }, palavra: { x: 82, y: 166, tamanho: 14, centro: true } },
];

const pasta = new URL('desktop/src-tauri/instalador/', raiz);
mkdirSync(pasta, { recursive: true });
const navegador = await chromium.launch();
const pagina = await navegador.newPage();
for (const imagem of imagens) {
  const pontos = await pagina.evaluate(({ largura, altura, fundo, texto, marca, palavra }) => {
    const tela = Object.assign(document.createElement('canvas'), { width: largura, height: altura });
    const c = tela.getContext('2d');
    c.fillStyle = fundo;
    c.fillRect(0, 0, largura, altura);
    // As três barras da marca (o mesmo desenho do inicio-desktop.html, 126 × 106).
    const escala = marca.largura / 126;
    c.fillStyle = '#E11D2A';
    for (const y of [0, 41, 82]) {
      c.beginPath();
      c.roundRect(marca.x, marca.y + y * escala, 126 * escala, 24 * escala, 5 * escala);
      c.fill();
    }
    c.fillStyle = texto;
    c.font = `600 ${palavra.tamanho}px 'Segoe UI', system-ui, sans-serif`;
    c.letterSpacing = palavra.centro ? '3px' : '1px';
    c.textAlign = palavra.centro ? 'center' : 'left';
    c.textBaseline = 'middle';
    c.fillText('OVERTRAINING', palavra.x, palavra.y);
    return Array.from(c.getImageData(0, 0, largura, altura).data);
  }, imagem);
  writeFileSync(fileURLToPath(new URL(imagem.nome, pasta)), bmp(imagem.largura, imagem.altura, pontos));
}
await navegador.close();
