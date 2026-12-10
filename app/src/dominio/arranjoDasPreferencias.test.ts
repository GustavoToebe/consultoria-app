import { CELULA_IDEAL, CELULA_MINIMA, colunasDasSecoes, colunasDoTamanhoDoTexto } from './arranjoDasPreferencias';

const VAO = 24;

describe('colunasDasSecoes (Aparência e preferências)', () => {
  it('pela largura medida da alvenaria: 1366 e 1920 com 2, 2560 com 3, 3440 no teto de 3', () => {
    expect(colunasDasSecoes(1062, VAO, 2, 6)).toBe(2);
    expect(colunasDasSecoes(1616, VAO, 3, 6)).toBe(2);
    expect(colunasDasSecoes(2256, VAO, 3, 6)).toBe(3);
    expect(colunasDasSecoes(3104, VAO, 3, 6)).toBe(3);
  });

  it('nunca passa do teto da faixa nem do número de peças, e sempre ao menos 1', () => {
    expect(colunasDasSecoes(700, VAO, 1, 6)).toBe(1);
    expect(colunasDasSecoes(3104, VAO, 3, 2)).toBe(2);
    expect(colunasDasSecoes(0, VAO, 3, 6)).toBe(1);
  });

  it('varredura: cada coluna fica entre o mínimo e o ideal sempre que o teto deixa', () => {
    for (let l = 800; l <= 2500; l += 11) {
      const n = colunasDasSecoes(l, VAO, 3, 6);
      const celula = (l - VAO * (n - 1)) / n;
      if (n > 1) expect(celula).toBeGreaterThanOrEqual(CELULA_MINIMA);
      if (n < 3) expect(celula).toBeLessThanOrEqual(CELULA_IDEAL + 1);
    }
  });
});

describe('colunasDoTamanhoDoTexto', () => {
  it('as cinco numa linha quando cabem; senão até 3 por linha, nunca 4 + 1', () => {
    expect(colunasDoTamanhoDoTexto(5 * 132 + 4 * 8, 8)).toBe(5);
    expect(colunasDoTamanhoDoTexto(5 * 132 + 4 * 8 - 1, 8)).toBe(3);
    expect(colunasDoTamanhoDoTexto(470, 8)).toBe(3);
    expect(colunasDoTamanhoDoTexto(300, 8)).toBe(2);
    expect(colunasDoTamanhoDoTexto(100, 8)).toBe(1);
  });
});
