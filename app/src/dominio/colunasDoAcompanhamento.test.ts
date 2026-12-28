import {
  AREA_DAS_DUAS_COLUNAS, AREA_DAS_TRES_COLUNAS, CICLO_MINIMO, colunasDoAcompanhamento, fasesPorLinha, LARGURA_DA_PREVIA, previaDeTodasAsFases, previaNaEsquerda,
} from './colunasDoAcompanhamento';

describe('colunasDoAcompanhamento', () => {
  it('abaixo de 680, sem medida ou sem o ciclo: uma coluna', () => {
    expect(colunasDoAcompanhamento(679, true)).toEqual({ tipo: 'uma' });
    expect(colunasDoAcompanhamento(0, true)).toEqual({ tipo: 'uma' });
    expect(colunasDoAcompanhamento(2800, false)).toEqual({ tipo: 'uma' });
  });

  it('de 680 a 899 (1280 de janela mede 708): duas colunas iguais e a prévia na esquerda; de 900 em diante, na direita', () => {
    expect(colunasDoAcompanhamento(680, true)).toEqual({ tipo: 'duas', esquerda: 328 });
    expect(colunasDoAcompanhamento(708, true)).toEqual({ tipo: 'duas', esquerda: 342 });
    expect(colunasDoAcompanhamento(899, true)).toEqual({ tipo: 'duas', esquerda: 437 });
    expect(previaNaEsquerda(colunasDoAcompanhamento(708, true))).toBe(true);
    expect(previaNaEsquerda(colunasDoAcompanhamento(900, true))).toBe(false);
    expect(previaNaEsquerda(colunasDoAcompanhamento(1308, true))).toBe(false);
  });

  it('de 900 a 1307: Atualização e Peso em 460 e o ciclo no resto', () => {
    expect(AREA_DAS_TRES_COLUNAS).toBe(1308);
    expect(colunasDoAcompanhamento(900, true)).toEqual({ tipo: 'duas', esquerda: 460 });
    expect(colunasDoAcompanhamento(1188, true)).toEqual({ tipo: 'duas', esquerda: 460 });
    expect(colunasDoAcompanhamento(1307, true)).toEqual({ tipo: 'duas', esquerda: 460 });
  });

  it('a partir de 1308 (1920 dentro de Configurações mede ~1348): três colunas, a prévia sempre em 440 e o ciclo com o resto', () => {
    expect(colunasDoAcompanhamento(1308, true)).toEqual({ tipo: 'tres', esquerda: 460, ciclo: 360, previa: 440 });
    expect(colunasDoAcompanhamento(1348, true)).toEqual({ tipo: 'tres', esquerda: 460, ciclo: 400, previa: 440 });
    expect(colunasDoAcompanhamento(1800, true)).toEqual({ tipo: 'tres', esquerda: 460, ciclo: 852, previa: 440 });
    expect(colunasDoAcompanhamento(2804, true)).toEqual({ tipo: 'tres', esquerda: 460, ciclo: 1856, previa: LARGURA_DA_PREVIA });
  });

  it('varredura: o tipo segue os limites e as três colunas com os vãos fecham na largura da área', () => {
    for (let l = 600; l <= 3400; l += 7) {
      const c = colunasDoAcompanhamento(l, true);
      expect(c.tipo).toBe(l < AREA_DAS_DUAS_COLUNAS ? 'uma' : l < AREA_DAS_TRES_COLUNAS ? 'duas' : 'tres');
      if (c.tipo !== 'tres') continue;
      expect(c.previa).toBe(LARGURA_DA_PREVIA);
      expect(c.ciclo).toBeGreaterThanOrEqual(CICLO_MINIMO);
      expect(c.esquerda + c.ciclo + c.previa + 48).toBe(l);
    }
  });
});

describe('previaDeTodasAsFases', () => {
  it('só nas três colunas com o ciclo de uma fase por linha (de 1308 a 1511 de área): as quatro fases na prévia', () => {
    expect(previaDeTodasAsFases(colunasDoAcompanhamento(708, true))).toBe(false);
    expect(previaDeTodasAsFases(colunasDoAcompanhamento(1307, true))).toBe(false);
    expect(previaDeTodasAsFases(colunasDoAcompanhamento(1308, true))).toBe(true);
    // 1920 de janela dentro de Configurações (~1332 com o menu aberto, ~1500 recolhido).
    expect(previaDeTodasAsFases(colunasDoAcompanhamento(1332, true))).toBe(true);
    expect(previaDeTodasAsFases(colunasDoAcompanhamento(1500, true))).toBe(true);
    expect(previaDeTodasAsFases(colunasDoAcompanhamento(1511, true))).toBe(true);
    // Ciclo de 564: a grade de 520 já põe as fases 2 × 2 e o cartão fica baixo.
    expect(previaDeTodasAsFases(colunasDoAcompanhamento(1512, true))).toBe(false);
    expect(previaDeTodasAsFases(colunasDoAcompanhamento(1940, true))).toBe(false);
    expect(previaDeTodasAsFases(colunasDoAcompanhamento(2788, true))).toBe(false);
  });
});

describe('fasesPorLinha', () => {
  it('uma por linha no estreito, 2 × 2 a partir de 520 e as quatro numa linha a partir de 1060 (nenhuma caixa enorme)', () => {
    expect(fasesPorLinha(0)).toBe(1);
    expect(fasesPorLinha(519)).toBe(1);
    expect(fasesPorLinha(520)).toBe(2);
    expect(fasesPorLinha(1059)).toBe(2);
    expect(fasesPorLinha(1060)).toBe(4);
    expect(fasesPorLinha(1852)).toBe(4);
  });

  it('cada caixa fica entre ~250 e ~930 px em qualquer grade de 520 a 3400 (16 de vão)', () => {
    for (let l = 520; l <= 3400; l += 9) {
      const n = fasesPorLinha(l);
      const caixa = (l - 16 * (n - 1)) / n;
      expect(caixa).toBeGreaterThanOrEqual(250);
      expect(caixa).toBeLessThanOrEqual(930);
    }
  });

  it('o ciclo mínimo das três colunas (360, grade de 320) põe uma fase por linha', () => {
    expect(fasesPorLinha(CICLO_MINIMO - 2 * 20)).toBe(1);
  });
});
