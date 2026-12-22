import { arranjoDoMuralDaEquipe, AVISOS_MAXIMO, AVISOS_MINIMO, COLUNA_MINIMA, VAO_DO_MURAL } from './arranjoDoMuralDaEquipe';

// Área do mural (a janela menos o menu lateral e o respiro de cada lado) nas resoluções do teste-guarda.
const AREAS = {
  celular: 358, '1280 aberto': 968, '1366 aberto': 1054, '1280 recolhido': 1152, '1366 recolhido': 1238,
  '1920 aberto': 1608, '1920 recolhido': 1792, '2560 aberto': 2248, '2560 recolhido': 2392, '3440 aberto': 3088, '3440 recolhido': 3272,
} as const;

describe('arranjoDoMuralDaEquipe', () => {
  it('sem medida ainda, nenhum arranjo', () => {
    expect(arranjoDoMuralDaEquipe(null)).toBeNull();
    expect(arranjoDoMuralDaEquipe(0)).toBeNull();
  });

  it('celular: uma coluna na largura toda e os avisos em cima', () => {
    expect(arranjoDoMuralDaEquipe(AREAS.celular)).toEqual({ avisos: 'topo', larguraDosAvisos: 0, colunas: 1, larguraDaColuna: 358 });
  });

  it.each([['1366 aberto', 2], ['1366 recolhido', 2], ['1920 aberto', 2], ['1920 recolhido', 2],
    ['2560 aberto', 3], ['2560 recolhido', 3], ['3440 aberto', 3], ['3440 recolhido', 3]] as const)('%s: %i colunas e os avisos ao lado', (nome, colunas) => {
    expect(arranjoDoMuralDaEquipe(AREAS[nome])).toMatchObject({ avisos: 'lado', colunas });
  });

  it('de 1920 para cima a coluna de avisos tem 380 px', () => {
    for (const nome of ['1920 aberto', '2560 aberto', '3440 aberto'] as const) expect(arranjoDoMuralDaEquipe(AREAS[nome])?.larguraDosAvisos).toBe(AVISOS_MAXIMO);
  });

  it('em qualquer largura as colunas, os vãos e os avisos enchem a área, e só a coluna única fica abaixo do mínimo', () => {
    for (let area = 300; area <= 3400; area += 7) {
      const a = arranjoDoMuralDaEquipe(area)!;
      const usado = a.colunas * a.larguraDaColuna + (a.colunas - 1) * VAO_DO_MURAL + (a.avisos === 'lado' ? a.larguraDosAvisos + VAO_DO_MURAL : 0);
      expect(area - usado).toBeGreaterThanOrEqual(0);
      expect(area - usado).toBeLessThan(a.colunas);
      if (a.colunas > 1) expect(a.larguraDaColuna).toBeGreaterThanOrEqual(COLUNA_MINIMA - 1);
      if (a.avisos === 'lado') expect(a.larguraDosAvisos).toBeGreaterThanOrEqual(AVISOS_MINIMO);
    }
  });
});
