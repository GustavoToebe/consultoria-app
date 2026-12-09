import { quantasColunasNaLista } from './listaEmColunas';
import { colunasDosCampos, minimoDaColunaDosModelos, prazoAoLado } from './arranjoDosContratos';

describe('arranjo de Configurações › Contratos', () => {
  test('prazo ao lado dos campos a partir de 1280 de área', () => {
    expect(prazoAoLado(0)).toBe(false);
    expect(prazoAoLado(1279)).toBe(false);
    expect(prazoAoLado(1280)).toBe(true);
    expect(prazoAoLado(2400)).toBe(true);
  });

  test('modelos em colunas só nas telas largas: abaixo de 1280 de área, sempre uma coluna', () => {
    const colunas = (area: number, lista: number) => quantasColunasNaLista(lista, minimoDaColunaDosModelos(area), 24);
    // 1280 e 1366 de janela (área de ~990 e ~1080): a lista de sempre.
    expect(colunas(992, 952)).toBe(1);
    expect(colunas(1078, 1038)).toBe(1);
    // 1920 (área de ~1632, lista de ~1592): três colunas de pelo menos 480; em 3440 o teto continua três.
    expect(colunas(1632, 1592)).toBe(3);
    expect(colunas(1280, 1240)).toBe(2);
    expect(colunas(3088, 3048)).toBe(3);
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
