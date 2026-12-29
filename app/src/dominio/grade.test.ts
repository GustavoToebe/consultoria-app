import { colunasDe, colunasDosIndicadores, colunasPorLargura, duasColunasCom, tresColunasOuUma } from './grade';

describe('colunasPorLargura', () => {
  it('1 coluna abaixo de 760 px (inclui a largura ainda não medida)', () => {
    expect(colunasPorLargura(0)).toBe(1);
    expect(colunasPorLargura(360)).toBe(1);
    expect(colunasPorLargura(759)).toBe(1);
  });
  it('2 colunas de 760 a 1239 px', () => {
    expect(colunasPorLargura(760)).toBe(2);
    expect(colunasPorLargura(1000)).toBe(2);
    expect(colunasPorLargura(1239)).toBe(2);
  });
  it('3 colunas a partir de 1240 px', () => {
    expect(colunasPorLargura(1240)).toBe(3);
    expect(colunasPorLargura(1800)).toBe(3);
  });
});

describe('colunasDosIndicadores', () => {
  it('4, 2 ou 1 coluna, nunca 3', () => {
    expect(colunasDosIndicadores(0)).toBe(1);
    expect(colunasDosIndicadores(358)).toBe(1);
    expect(colunasDosIndicadores(480)).toBe(2);
    expect(colunasDosIndicadores(879)).toBe(2);
    expect(colunasDosIndicadores(880)).toBe(4);
    expect(colunasDosIndicadores(1600)).toBe(4);
    for (let l = 0; l <= 2000; l += 10) expect(colunasDosIndicadores(l, 1.4)).not.toBe(3);
  });
  it('texto ampliado tira colunas antes de espremer os rótulos', () => {
    expect(colunasDosIndicadores(1000, 1)).toBe(4);
    expect(colunasDosIndicadores(1000, 1.4)).toBe(2);
    expect(colunasDosIndicadores(600, 1.4)).toBe(1);
  });
});

describe('duasColunasCom', () => {
  it('duas só quando cada uma tem o mínimo', () => {
    const colunas = duasColunasCom(360, 24);
    expect(colunas(743)).toBe(1);
    expect(colunas(744)).toBe(2);
  });
});

describe('tresColunasOuUma', () => {
  it('três quando cada uma tem o mínimo, senão uma (nunca 2 + 1)', () => {
    const colunas = tresColunasOuUma(176, 12);
    expect(colunas(551)).toBe(1);
    expect(colunas(552)).toBe(3);
  });
});

describe('colunasDe', () => {
  it('quantas colunas do mínimo cabem, de 1 ao máximo', () => {
    const regra = colunasDe(440, 24, 4);
    expect(regra(0)).toBe(1);
    expect(regra(903)).toBe(1);
    expect(regra(904)).toBe(2); // 2 × 440 + 24
    expect(regra(1368)).toBe(3);
    expect(regra(1832)).toBe(4);
    expect(regra(5000)).toBe(4);
  });
  const colunas = colunasDe(220, 16, 5);
  it('só as colunas que cabem com o mínimo e o vão', () => {
    expect(colunas(219)).toBe(1);
    expect(colunas(455)).toBe(1);
    expect(colunas(456)).toBe(2);
    expect(colunas(691)).toBe(2);
    expect(colunas(692)).toBe(3);
  });
  it('nunca passa do máximo e nunca é menos de uma', () => {
    expect(colunas(5000)).toBe(5);
    expect(colunas(0)).toBe(1);
  });
});
