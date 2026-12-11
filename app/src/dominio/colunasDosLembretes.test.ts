import { colunasDeQuemRecebe, colunasDoAtraso, colunasDosMomentos } from './colunasDosLembretes';

describe('colunas da aba Lembretes', () => {
  it('momentos: 3 colunas de 196 com os vãos de 24 (636), senão empilhados', () => {
    expect(colunasDosMomentos(0)).toBe(1);
    expect(colunasDosMomentos(635)).toBe(1);
    expect(colunasDosMomentos(636)).toBe(3);
    expect(colunasDosMomentos(650)).toBe(3); // Configurações a 1280: o corpo do cartão
    expect(colunasDosMomentos(2400)).toBe(3);
  });

  it('atraso: os dois cartões lado a lado a partir de 624', () => {
    expect(colunasDoAtraso(623)).toBe(1);
    expect(colunasDoAtraso(624)).toBe(2);
  });

  it('quem recebe: 4 colunas a partir de 1032, 2 a partir de 504, senão 1', () => {
    expect(colunasDeQuemRecebe(503)).toBe(1);
    expect(colunasDeQuemRecebe(504)).toBe(2);
    expect(colunasDeQuemRecebe(1031)).toBe(2);
    expect(colunasDeQuemRecebe(1032)).toBe(4);
  });
});
