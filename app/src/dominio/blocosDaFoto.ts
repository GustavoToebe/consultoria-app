/** Foto HEIC gravada em blocos (as câmeras usam 512 px): a conta para reduzir um bloco de cada vez, sem montar a foto inteira. */
export interface GradeDeBlocos { colunas: number; linhas: number; larguraDoBloco: number; alturaDoBloco: number }

/**
 * Por quanto dividir cada bloco (1, 2, 4...): a maior potência de 2 que ainda deixa a foto com pelo menos `ladoMaximo` no
 * maior lado e o bloco com medida inteira, para um encostar no outro sem emenda. Num eixo de bloco único não há emenda.
 */
export function fatorDosBlocos(grade: GradeDeBlocos, maiorLado: number, ladoMaximo: number): number {
  const cabe = (f: number) =>
    maiorLado / f >= ladoMaximo && (grade.colunas === 1 || grade.larguraDoBloco % f === 0) && (grade.linhas === 1 || grade.alturaDoBloco % f === 0);
  let fator = 1;
  while (cabe(fator * 2)) fator *= 2;
  return fator;
}

/**
 * Reduz um bloco RGBA pela média de cada quadrado de `fator` × `fator` (os da borda podem ser menores). `passo` é quantos
 * bytes há de uma linha à outra em `origem`; `destino` tem ⌈largura/fator⌉ × ⌈altura/fator⌉ pixels.
 */
export function reduzirBloco(origem: Uint8Array, passo: number, largura: number, altura: number, fator: number, destino: Uint8ClampedArray): void {
  let d = 0;
  for (let y0 = 0; y0 < altura; y0 += fator) {
    const y1 = Math.min(altura, y0 + fator);
    for (let x0 = 0; x0 < largura; x0 += fator) {
      const x1 = Math.min(largura, x0 + fator);
      let r = 0, g = 0, b = 0, a = 0;
      for (let y = y0; y < y1; y++) {
        for (let i = y * passo + x0 * 4, fim = y * passo + x1 * 4; i < fim; i += 4) {
          r += origem[i]!;
          g += origem[i + 1]!;
          b += origem[i + 2]!;
          a += origem[i + 3]!;
        }
      }
      const n = (y1 - y0) * (x1 - x0);
      destino[d++] = r / n;
      destino[d++] = g / n;
      destino[d++] = b / n;
      destino[d++] = a / n;
    }
  }
}
