import { colunasDasAcoes, colunasDosAssuntos, comColunaDasPerguntas, larguraDasPerguntas } from './colunasDaAjuda';

describe('comColunaDasPerguntas', () => {
  it('área (útil + recuo dos dois lados) a partir de 1900', () => {
    // 2560 de janela, menu aberto (240) e 15 de barra de rolagem: área 2305, útil 2249 com o recuo de 28.
    expect(comColunaDasPerguntas(2249, 28)).toBe(true);
    // 1920 de janela com o menu aberto: área ~1665, útil ~1609.
    expect(comColunaDasPerguntas(1609, 28)).toBe(false);
    expect(comColunaDasPerguntas(1844, 28)).toBe(true);
    expect(comColunaDasPerguntas(1843, 28)).toBe(false);
    // Limitada: a útil para em 1800 (mesmo com o recuo de 48 da ultralarga).
    expect(comColunaDasPerguntas(1800, 48)).toBe(false);
    // Antes da primeira medida, nunca.
    expect(comColunaDasPerguntas(0, 28)).toBe(false);
  });
});

describe('colunasDosAssuntos', () => {
  it('quantas células de 240 px cabem, sem teto', () => {
    expect(colunasDosAssuntos(0, 12)).toBe(1);
    expect(colunasDosAssuntos(239, 12)).toBe(1);
    expect(colunasDosAssuntos(492, 12)).toBe(2);
    expect(colunasDosAssuntos(491, 12)).toBe(1);
    // 2236 px de coluna principal (3440 com o menu aberto e as perguntas ao lado): 8 colunas, antes paravam em 4.
    expect(colunasDosAssuntos(2236, 12)).toBe(8);
  });
});

describe('colunasDasAcoes', () => {
  it('nunca mais colunas que cartões', () => {
    expect(colunasDasAcoes(1200, 3)).toBe(3);
    expect(colunasDasAcoes(1200, 2)).toBe(2);
    expect(colunasDasAcoes(700, 3)).toBe(2);
    expect(colunasDasAcoes(400, 3)).toBe(1);
    expect(colunasDasAcoes(1200, 0)).toBe(1);
  });
});

describe('larguraDasPerguntas', () => {
  it('18% da largura útil, entre 420 e 560', () => {
    expect(larguraDasPerguntas(1800)).toBe(420);
    expect(larguraDasPerguntas(2304)).toBe(420);
    expect(larguraDasPerguntas(2800)).toBe(504);
    expect(larguraDasPerguntas(3104)).toBe(559);
    expect(larguraDasPerguntas(5000)).toBe(560);
  });
});
