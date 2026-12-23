import { analisesEmUmaLinha, arranjoDosGrupos } from './colunasDeInteressados';

describe('arranjoDosGrupos', () => {
  it('15 numa linha, em duas, em três, ou empilhado, pela largura', () => {
    // 15 × 200 + 11 × 12 + 3 × 24 = 3204; 8 × 200 + 6 × 12 + 24 = 1696; 7 × 200 + 5 × 12 + 24 = 1484.
    expect(arranjoDosGrupos(3204)).toBe('umaLinha');
    expect(arranjoDosGrupos(3203)).toBe('duasLinhas');
    expect(arranjoDosGrupos(1696)).toBe('duasLinhas');
    expect(arranjoDosGrupos(1695)).toBe('tresLinhas');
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
