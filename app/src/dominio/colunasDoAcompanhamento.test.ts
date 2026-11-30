import {
  AREA_DAS_DUAS_COLUNAS, AREA_DAS_TRES_COLUNAS, colunasDoAcompanhamento, PREVIA_MAXIMA, PREVIA_MINIMA,
} from './colunasDoAcompanhamento';

describe('colunasDoAcompanhamento', () => {
  it('abaixo de 900, sem medida ou sem o ciclo: uma coluna', () => {
    expect(colunasDoAcompanhamento(708, true)).toEqual({ tipo: 'uma' });
    expect(colunasDoAcompanhamento(899, true)).toEqual({ tipo: 'uma' });
    expect(colunasDoAcompanhamento(0, true)).toEqual({ tipo: 'uma' });
    expect(colunasDoAcompanhamento(2800, false)).toEqual({ tipo: 'uma' });
  });

  it('de 900 a 1439: Atualização e Peso em 460 e o ciclo no resto', () => {
    expect(colunasDoAcompanhamento(900, true)).toEqual({ tipo: 'duas', esquerda: 460 });
    expect(colunasDoAcompanhamento(1348, true)).toEqual({ tipo: 'duas', esquerda: 460 });
    expect(colunasDoAcompanhamento(1439, true)).toEqual({ tipo: 'duas', esquerda: 460 });
  });

  it('a partir de 1440: três colunas; a prévia fica em 360 enquanto um quarto do resto não passa disso', () => {
    expect(colunasDoAcompanhamento(1440, true)).toEqual({ tipo: 'tres', esquerda: 460, ciclo: 572, previa: 360 });
    expect(colunasDoAcompanhamento(1800, true)).toEqual({ tipo: 'tres', esquerda: 460, ciclo: 932, previa: 360 });
  });

  it('sem teto: a prévia cresce até 440 e o ciclo leva todo o resto, também na área ultralarga', () => {
    expect(colunasDoAcompanhamento(2208, true)).toEqual({ tipo: 'tres', esquerda: 460, ciclo: 1275, previa: 425 });
    expect(colunasDoAcompanhamento(2804, true)).toEqual({ tipo: 'tres', esquerda: 460, ciclo: 1856, previa: PREVIA_MAXIMA });
    expect(colunasDoAcompanhamento(3340, true)).toEqual({ tipo: 'tres', esquerda: 460, ciclo: 2392, previa: PREVIA_MAXIMA });
  });

  it('varredura: o tipo segue os limites e as três colunas com os vãos fecham na largura da área', () => {
    for (let l = 600; l <= 3400; l += 7) {
      const c = colunasDoAcompanhamento(l, true);
      expect(c.tipo).toBe(l < AREA_DAS_DUAS_COLUNAS ? 'uma' : l < AREA_DAS_TRES_COLUNAS ? 'duas' : 'tres');
      if (c.tipo !== 'tres') continue;
      expect(c.previa).toBeGreaterThanOrEqual(PREVIA_MINIMA);
      expect(c.previa).toBeLessThanOrEqual(PREVIA_MAXIMA);
      expect(c.ciclo).toBeGreaterThan(c.previa);
      expect(c.esquerda + c.ciclo + c.previa + 48).toBe(l);
    }
  });
});
