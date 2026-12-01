import { deflateSync } from 'node:zlib';

/**
 * Foto fictícia para os testes do enquadramento: PNG em retrato (3:4) com grade, metade de cima clara e de baixo escura
 * e um bloco no canto de cima à esquerda, para o giro e o zoom aparecerem na tela e na captura. Sem pessoa nenhuma.
 */
export function pngDeTeste(largura = 300, altura = 400): Buffer {
  const linhas = Buffer.alloc((largura * 3 + 1) * altura);
  for (let y = 0; y < altura; y++) {
    const inicio = y * (largura * 3 + 1);
    linhas[inicio] = 0;
    for (let x = 0; x < largura; x++) {
      const grade = x % 50 === 0 || y % 50 === 0;
      const canto = x < largura / 3 && y < altura / 4;
      const cor = grade ? [30, 30, 30] : canto ? [220, 90, 40] : y < altura / 2 ? [200, 210, 225] : [90, 110, 140];
      linhas.set(cor, inicio + 1 + x * 3);
    }
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(largura, 0);
  ihdr.writeUInt32BE(altura, 4);
  ihdr.set([8, 2, 0, 0, 0], 8);
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    pedaco('IHDR', ihdr),
    pedaco('IDAT', deflateSync(linhas)),
    pedaco('IEND', Buffer.alloc(0)),
  ]);
}

function pedaco(tipo: string, dados: Buffer): Buffer {
  const tamanho = Buffer.alloc(4);
  tamanho.writeUInt32BE(dados.length, 0);
  const corpo = Buffer.concat([Buffer.from(tipo, 'ascii'), dados]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(corpo), 0);
  return Buffer.concat([tamanho, corpo, crc]);
}

function crc32(dados: Buffer): number {
  let c = 0xffffffff;
  for (const byte of dados) {
    c ^= byte;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  }
  return (c ^ 0xffffffff) >>> 0;
}
