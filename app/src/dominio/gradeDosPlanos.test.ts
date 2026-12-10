import { colunasDosPlanos, ultimaLinhaDosPlanos } from './gradeDosPlanos';

// financeiro em tela larga (23/11)
describe('colunasDosPlanos', () => {
  it('o teto vem da régua: 1, 2, 3 e 4 colunas', () => {
    expect(colunasDosPlanos(390, 8)).toBe(1);
    expect(colunasDosPlanos(800, 8)).toBe(2);
    expect(colunasDosPlanos(1200, 9)).toBe(3);
    expect(colunasDosPlanos(1900, 8)).toBe(4);
  });

  it('com menos planos que o teto, as colunas ficam (sem esticar o cartão)', () => {
    expect(colunasDosPlanos(1900, 1)).toBe(4);
    expect(colunasDosPlanos(1900, 2)).toBe(4);
    expect(colunasDosPlanos(3000, 2)).toBe(6);
  });

  it('sem cartão sozinho na última linha quando dá', () => {
    expect(colunasDosPlanos(1589, 5)).toBe(3);
    expect(colunasDosPlanos(1589, 9)).toBe(3);
    expect(colunasDosPlanos(1040, 4)).toBe(2);
    expect(colunasDosPlanos(800, 3)).toBe(2);
    expect(colunasDosPlanos(1900, 6)).toBe(4);
  });

  // tela larga: revisão (24/11)
  it('5 colunas a partir de 2000 px e 6 a partir de 2400, sem cartão sozinho', () => {
    expect(colunasDosPlanos(1999, 8)).toBe(4);
    expect(colunasDosPlanos(2256, 8)).toBe(5);
    expect(colunasDosPlanos(2256, 9)).toBe(5);
    expect(colunasDosPlanos(3070, 8)).toBe(6);
    expect(colunasDosPlanos(3070, 13)).toBe(6);
  });

  it('antes da primeira medida (0 px), uma coluna', () => {
    expect(colunasDosPlanos(0, 3)).toBe(1);
  });
});

// 10/12: o cartão não passa de ~520 px (em 3440, 8 planos eram 4 + 4 de ~750)
describe('largura máxima do cartão', () => {
  it('não desce de colunas por causa de cartão sozinho se a célula passaria do limite', () => {
    expect(colunasDosPlanos(3044, 7)).toBe(6);
    expect(colunasDosPlanos(2256, 11)).toBe(5);
    expect(colunasDosPlanos(1589, 5)).toBe(3);
  });
});

describe('ultimaLinhaDosPlanos', () => {
  it('com mais planos que colunas, as linhas equilibram e esticam; numa linha só, as colunas ficam', () => {
    expect(ultimaLinhaDosPlanos(700, 4)).toBe('esticar');
    expect(ultimaLinhaDosPlanos(1200, 9)).toBe('esticar');
    expect(ultimaLinhaDosPlanos(3070, 6)).toBe('igual');
    expect(ultimaLinhaDosPlanos(1900, 2)).toBe('igual');
    expect(ultimaLinhaDosPlanos(0, 3)).toBe('esticar');
  });

  it('sem esticar o cartão além de 520 px: a última linha fica à esquerda', () => {
    expect(ultimaLinhaDosPlanos(3044, 8)).toBe('igual'); // 6 + 2: esticado, 2 cartões de ~1500; 4 + 4 de ~750
    expect(ultimaLinhaDosPlanos(2256, 8)).toBe('igual'); // 5 + 3 em vez de 4 + 4 de ~550
    expect(ultimaLinhaDosPlanos(1589, 8)).toBe('igual'); // 3 + 3 + 2 (o 1920 do painel), não 3 + 3 + 2 de ~790
  });
});
