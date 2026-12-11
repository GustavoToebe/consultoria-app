import { colunasSemBuraco, maiorDivisorAte } from './colunasSemBuraco';

/** Largura exata de `n` células de `minimo` com `vao` entre elas. */
const linha = (n: number, minimo: number, vao: number) => n * minimo + (n - 1) * vao;
/** Toda linha cheia: o número de colunas divide o de opções. */
const semBuraco = (itens: number, colunas: number) => itens % colunas === 0;

describe('colunasSemBuraco', () => {
  const larguras = [0, 100, 200, 300, 390, 430, 470, 560, 700, 790, 1000, 1400, 3000];

  it.each([3, 4, 5, 7])('%i opções: nenhuma largura deixa linha com buraco', (itens) => {
    for (const largura of larguras) {
      const c = colunasSemBuraco(itens, largura, 120, 8);
      expect(c).toBeGreaterThanOrEqual(1);
      expect(semBuraco(itens, c)).toBe(true);
      // A célula nunca fica abaixo do mínimo (com mais de uma coluna).
      if (c > 1) expect((largura - 8 * (c - 1)) / c).toBeGreaterThanOrEqual(120);
    }
  });

  it('3 opções: as três numa linha quando cabem; senão, uma por linha', () => {
    expect(colunasSemBuraco(3, linha(3, 160, 8), 160, 8)).toBe(3);
    expect(colunasSemBuraco(3, linha(3, 160, 8) - 1, 160, 8)).toBe(1);
    expect(colunasSemBuraco(3, 3000, 160, 8)).toBe(3);
  });

  it('4 opções: 4 numa linha, depois 2 + 2, depois uma por linha (nunca 3 + 1)', () => {
    expect(colunasSemBuraco(4, linha(4, 160, 8), 160, 8)).toBe(4);
    expect(colunasSemBuraco(4, linha(4, 160, 8) - 1, 160, 8)).toBe(2);
    expect(colunasSemBuraco(4, linha(3, 160, 8), 160, 8)).toBe(2);
    expect(colunasSemBuraco(4, linha(2, 160, 8), 160, 8)).toBe(2);
    expect(colunasSemBuraco(4, linha(2, 160, 8) - 1, 160, 8)).toBe(1);
  });

  it('5 opções: as cinco numa linha ou uma por linha (nunca 3 + 2 nem 4 + 1)', () => {
    expect(colunasSemBuraco(5, linha(5, 132, 8), 132, 8)).toBe(5);
    expect(colunasSemBuraco(5, linha(5, 132, 8) - 1, 132, 8)).toBe(1);
    expect(colunasSemBuraco(5, linha(4, 132, 8), 132, 8)).toBe(1);
    expect(colunasSemBuraco(5, linha(2, 132, 8), 132, 8)).toBe(1);
  });

  it('7 opções: as sete numa linha ou uma por linha (nunca 4 + 3)', () => {
    expect(colunasSemBuraco(7, linha(7, 100, 8), 100, 8)).toBe(7);
    expect(colunasSemBuraco(7, linha(7, 100, 8) - 1, 100, 8)).toBe(1);
    expect(colunasSemBuraco(7, linha(4, 100, 8), 100, 8)).toBe(1);
  });

  it('o máximo limita, e o maior divisor dentro dele vale (16 em 4, 12 em 6)', () => {
    expect(colunasSemBuraco(4, 3000, 160, 8, 2)).toBe(2);
    expect(colunasSemBuraco(16, 3000, 100, 8, 4)).toBe(4);
    expect(colunasSemBuraco(12, 3000, 40, 4, 7)).toBe(6);
    expect(colunasSemBuraco(12, linha(5, 40, 4), 40, 4, 7)).toBe(4);
    expect(colunasSemBuraco(3, 3000, 160, 8, 2)).toBe(1);
  });

  it('sem medida, sem opção ou com uma só: 1', () => {
    expect(colunasSemBuraco(4, 0, 160, 8)).toBe(1);
    expect(colunasSemBuraco(0, 1000, 160, 8)).toBe(1);
    expect(colunasSemBuraco(1, 1000, 160, 8)).toBe(1);
  });
});

describe('maiorDivisorAte', () => {
  it('reduz o teto de quem decide as colunas por outra regra até a linha ficar cheia', () => {
    expect(maiorDivisorAte(9, 3)).toBe(3);
    expect(maiorDivisorAte(9, 2)).toBe(1);
    expect(maiorDivisorAte(3, 2)).toBe(1);
    expect(maiorDivisorAte(10, 9)).toBe(5);
    expect(maiorDivisorAte(4, 3)).toBe(2);
  });
});
