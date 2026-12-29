import { analisesEmUmaLinha, arranjoDosGrupos } from './colunasDeInteressados';

describe('arranjoDosGrupos', () => {
  it('16 numa linha, em duas, em três, ou empilhado, pela largura', () => {
    // 16 × 200 + 12 × 12 + 3 × 24 = 3416; 9 × 200 + 7 × 12 + 24 = 1908; 7 × 200 + 5 × 12 + 24 = 1484.
    expect(arranjoDosGrupos(3416)).toBe('umaLinha');
    expect(arranjoDosGrupos(3415)).toBe('duasLinhas');
    expect(arranjoDosGrupos(1908)).toBe('duasLinhas');
    expect(arranjoDosGrupos(1907)).toBe('tresLinhas');
    expect(arranjoDosGrupos(1484)).toBe('tresLinhas');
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
