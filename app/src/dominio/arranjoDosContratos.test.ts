import { colunasDosCampos, prazoAoLado } from './arranjoDosContratos';

describe('arranjo de Configurações › Contratos', () => {
  test('prazo ao lado dos modelos a partir de 1280 de área', () => {
    expect(prazoAoLado(0)).toBe(false);
    expect(prazoAoLado(1279)).toBe(false);
    expect(prazoAoLado(1280)).toBe(true);
    expect(prazoAoLado(2400)).toBe(true);
  });

  test('grade dos campos: auto-fill com célula mínima de 280', () => {
    expect(colunasDosCampos(0, 16)).toBe(1);
    expect(colunasDosCampos(279, 16)).toBe(1);
    expect(colunasDosCampos(280, 16)).toBe(1);
    expect(colunasDosCampos(575, 16)).toBe(1);
    expect(colunasDosCampos(576, 16)).toBe(2);
    expect(colunasDosCampos(568, 8)).toBe(2);
    expect(colunasDosCampos(567, 8)).toBe(1);
    // Sem teto: a grade acompanha a área (1792 de cartão = 6 colunas; 2424, na área de 2560 da ultralarga = 8).
    expect(colunasDosCampos(1792, 16)).toBe(6);
    expect(colunasDosCampos(2424, 16)).toBe(8);
  });
});
