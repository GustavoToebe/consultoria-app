import { colunasDosCampos, LARGURA_DO_BLOCO_DOS_CONTRATOS, prazoAoLado } from './arranjoDosContratos';

describe('arranjo de Configurações › Contratos', () => {
  test('o bloco é 1400 + 32 + 400', () => {
    expect(LARGURA_DO_BLOCO_DOS_CONTRATOS).toBe(1832);
  });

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
    // A largura útil do cartão no bloco cheio (1832 menos o recuo de 20 dos dois lados).
    expect(colunasDosCampos(1792, 16)).toBe(6);
  });
});
