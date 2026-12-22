import { fatorDosBlocos, reduzirBloco } from './blocosDaFoto';

const grade = (colunas: number, linhas: number, larguraDoBloco = 512, alturaDoBloco = 512) => ({ colunas, linhas, larguraDoBloco, alturaDoBloco });

describe('fatorDosBlocos', () => {
  it('reduz o máximo sem ficar menor que o lado pedido', () => {
    expect(fatorDosBlocos(grade(12, 16), 8160, 1920)).toBe(4);
    expect(fatorDosBlocos(grade(6, 8), 4000, 1600)).toBe(2);
    expect(fatorDosBlocos(grade(1, 1, 300, 400), 400, 1600)).toBe(1);
  });
  it('não divide o bloco em medida quebrada, a não ser no bloco único', () => {
    expect(fatorDosBlocos(grade(12, 16, 510, 512), 8160, 1920)).toBe(2);
    expect(fatorDosBlocos(grade(1, 1, 6121, 8161), 8161, 1920)).toBe(4);
  });
});

describe('reduzirBloco', () => {
  it('faz a média de cada quadrado, respeita o passo da linha e a borda menor', () => {
    // 3 × 2 pixels com 4 bytes de sobra por linha (255, que não pode entrar na conta).
    const px = (v: number) => [v, v + 1, v + 2, 255];
    const origem = new Uint8Array([...px(0), ...px(10), ...px(100), 255, 255, 255, 255, ...px(20), ...px(30), ...px(200), 255, 255, 255, 255]);
    const destino = new Uint8ClampedArray(2 * 4);
    reduzirBloco(origem, 16, 3, 2, 2, destino);
    expect([...destino]).toEqual([15, 16, 17, 255, 150, 151, 152, 255]);
  });
});
