import { analisesEmUmaLinha, arranjoDosGrupos } from './colunasDeInteressados';

describe('arranjoDosGrupos', () => {
  it('12 numa linha, Funil e Saídas + Pagamento em duas, ou empilhado, pela largura', () => {
    // 12 × 200 + 9 × 12 + 2 × 24 = 2556; 7 × 200 + 5 × 12 + 24 = 1484.
    expect(arranjoDosGrupos(2556)).toBe('umaLinha');
    expect(arranjoDosGrupos(2555)).toBe('duasLinhas');
    expect(arranjoDosGrupos(1484)).toBe('duasLinhas');
    expect(arranjoDosGrupos(1483)).toBe('empilhado');
    expect(arranjoDosGrupos(0)).toBe('empilhado');
  });
  it('texto ampliado pede mais espaço', () => {
    expect(arranjoDosGrupos(1484, 1.4)).toBe('empilhado');
  });
});

describe('analisesEmUmaLinha', () => {
  it('as três análises numa linha a partir de 1112 px', () => {
    expect(analisesEmUmaLinha(1111)).toBe(false);
    expect(analisesEmUmaLinha(1112)).toBe(true);
  });
});
