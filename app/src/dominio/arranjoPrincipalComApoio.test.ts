import {
  AREA_MINIMA_LADO_A_LADO, apoioGruda, arranjoPrincipalComApoio, colunasComPrevia, LARGURA_DO_APOIO, LARGURA_MINIMA_COM_PREVIA,
  larguraDoApoioDaFaixa, larguraDoApoioPorArea, PREVIA_MINIMA,
} from './arranjoPrincipalComApoio';

describe('arranjoPrincipalComApoio', () => {
  it('abre lado a lado a partir de 972 (560 + 32 + 380)', () => {
    expect(AREA_MINIMA_LADO_A_LADO).toBe(972);
  });

  it('empilha sem apoio, sem medida ou com medida inválida', () => {
    expect(arranjoPrincipalComApoio(2000, false)).toBe('empilhado');
    expect(arranjoPrincipalComApoio(null, true)).toBe('empilhado');
    expect(arranjoPrincipalComApoio(0, true)).toBe('empilhado');
    expect(arranjoPrincipalComApoio(Number.NaN, true)).toBe('empilhado');
  });

  it('põe lado a lado só quando a principal mantém o mínimo', () => {
    expect(arranjoPrincipalComApoio(AREA_MINIMA_LADO_A_LADO - 1, true)).toBe('empilhado');
    expect(arranjoPrincipalComApoio(AREA_MINIMA_LADO_A_LADO, true)).toBe('lado');
  });

  it('respeita uma largura de apoio própria', () => {
    expect(arranjoPrincipalComApoio(AREA_MINIMA_LADO_A_LADO, true, LARGURA_DO_APOIO + 100)).toBe('empilhado');
    expect(arranjoPrincipalComApoio(AREA_MINIMA_LADO_A_LADO + 100, true, LARGURA_DO_APOIO + 100)).toBe('lado');
  });

  it('o apoio segue as faixas da Tela (as do treinador): 380, 420 e 440', () => {
    expect((['compacta', 'normal', 'larga', 'ultralarga'] as const).map(larguraDoApoioDaFaixa)).toEqual([380, 380, 420, 440]);
    expect(larguraDoApoioPorArea(null)).toBe(380);
    expect(larguraDoApoioPorArea(1599)).toBe(380);
    expect(larguraDoApoioPorArea(1600)).toBe(420);
    expect(larguraDoApoioPorArea(2399)).toBe(420);
    expect(larguraDoApoioPorArea(2400)).toBe(440);
  });

  it('formulário com prévia (Configurações): uma coluna abaixo de 952 de largura útil, ou sem medida', () => {
    expect(LARGURA_MINIMA_COM_PREVIA).toBe(952);
    expect(colunasComPrevia(0)).toBeNull();
    expect(colunasComPrevia(Number.NaN)).toBeNull();
    expect(colunasComPrevia(951.9)).toBeNull();
    expect(colunasComPrevia(952)).toEqual({ principal: 560, previa: 360, bloco: 952 });
  });

  it('formulário com prévia: 1,2 para 1, prévia de 360 para cima, e o bloco é a largura toda (sem teto)', () => {
    expect(colunasComPrevia(1000)).toEqual({ principal: 560, previa: 408, bloco: 1000 });
    expect(colunasComPrevia(1180.6)).toEqual({ principal: 627, previa: 521, bloco: 1180 });
    // 1920 com o menu aberto (~1633 de área) e 3440 (~3089): a prévia cresce junto, nada sobra.
    expect(colunasComPrevia(1633)).toEqual({ principal: 874, previa: 727, bloco: 1633 });
    for (const l of [1633, 2273, 3089]) {
      const c = colunasComPrevia(l)!;
      expect(c.principal + 32 + c.previa).toBe(l);
      expect(Math.abs(c.principal / c.previa - 1.2)).toBeLessThan(0.02);
    }
    // Ao lado, a `PrincipalComApoio` concorda: a área do bloco sempre comporta a principal mínima com a prévia escolhida.
    for (const l of [952, 1000, 1180, 1500]) {
      const c = colunasComPrevia(l)!;
      expect(arranjoPrincipalComApoio(c.bloco, true, c.previa)).toBe('lado');
      expect(c.previa).toBeGreaterThanOrEqual(PREVIA_MINIMA);
    }
  });

  it('a coluna que gruda só se couber: gruda até a altura disponível', () => {
    expect(apoioGruda(0, 900)).toBe(true);
    expect(apoioGruda(900, 900)).toBe(true);
    expect(apoioGruda(901, 900)).toBe(false);
  });
});
