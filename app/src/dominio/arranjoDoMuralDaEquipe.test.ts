import { LARGURA_DO_FEED } from './arranjoDoMural';
import {
  AREA_PARA_A_LATERAL_DA_EQUIPE, AREA_PARA_DOIS_MURAIS, arranjoDoMuralDaEquipe, colunasDePublicacoes, doisMurais, LARGURA_MAXIMA_DA_PUBLICACAO,
  LATERAL_MAXIMA_DA_EQUIPE, LATERAL_MINIMA_DA_EQUIPE, VAO_DO_MURAL,
} from './arranjoDoMuralDaEquipe';

// Área do mural (a janela menos o menu lateral e o respiro de cada lado: 28 px, 48 na faixa ultralarga) nas resoluções do teste-guarda.
const AREAS = {
  celular: 358, '1280 aberto': 968, '1366 aberto': 1054, '1280 recolhido': 1152, '1366 recolhido': 1238,
  '1920 aberto': 1608, '1920 recolhido': 1792, '2560 aberto': 2248, '2560 recolhido': 2392, '3440 aberto': 3088, '3440 recolhido': 3272,
} as const;

describe('arranjoDoMuralDaEquipe', () => {
  it('sem medida ainda: um mural e os destaques esperam (não nascem no topo para pular para o lado)', () => {
    expect(arranjoDoMuralDaEquipe(null, true)).toEqual({ murais: 1, destaques: 'medindo', lateral: 0, tetoDoMural: LARGURA_DO_FEED, colunas: 1 });
    expect(arranjoDoMuralDaEquipe(0, true).destaques).toBe('medindo');
    expect(arranjoDoMuralDaEquipe(null, false).destaques).toBe('sem');
  });

  it('celular e tablet: um mural de até 720 px com os destaques no topo, como sempre', () => {
    expect(arranjoDoMuralDaEquipe(AREAS.celular, true)).toEqual({ murais: 1, destaques: 'topo', lateral: 0, tetoDoMural: LARGURA_DO_FEED, colunas: 1 });
    expect(arranjoDoMuralDaEquipe(AREA_PARA_A_LATERAL_DA_EQUIPE - 1, true).destaques).toBe('topo');
    expect(arranjoDoMuralDaEquipe(AREAS.celular, false)).toEqual({ murais: 1, destaques: 'sem', lateral: 0, tetoDoMural: LARGURA_DO_FEED, colunas: 1 });
  });

  it('notebook: o mural da aba e a coluna de destaques à direita, que fica com o que o feed não usa', () => {
    expect(arranjoDoMuralDaEquipe(AREAS['1280 aberto'], true)).toEqual({ murais: 1, destaques: 'lado', lateral: LATERAL_MINIMA_DA_EQUIPE, tetoDoMural: null, colunas: 1 });
    expect(arranjoDoMuralDaEquipe(AREAS['1366 aberto'], true).lateral).toBe(LATERAL_MINIMA_DA_EQUIPE);
    expect(arranjoDoMuralDaEquipe(AREAS['1280 recolhido'], true).lateral).toBe(LATERAL_MINIMA_DA_EQUIPE);
    // 1366 com o menu recolhido: o feed para na largura de leitura (800) e a coluna cresce (414), sem sobra.
    const largo = arranjoDoMuralDaEquipe(AREAS['1366 recolhido'], true);
    expect(largo).toEqual({ murais: 1, destaques: 'lado', lateral: 414, tetoDoMural: null, colunas: 1 });
    expect(AREAS['1366 recolhido'] - VAO_DO_MURAL - largo.lateral).toBe(LARGURA_MAXIMA_DA_PUBLICACAO);
  });

  it('em nenhuma largura de notebook o feed ao lado da coluna passa da largura de leitura', () => {
    for (let area = AREA_PARA_A_LATERAL_DA_EQUIPE; area < AREA_PARA_DOIS_MURAIS; area += 1) {
      const a = arranjoDoMuralDaEquipe(area, true);
      expect(a.murais).toBe(1);
      expect(a.colunas).toBe(1);
      expect(a.lateral).toBeGreaterThanOrEqual(LATERAL_MINIMA_DA_EQUIPE);
      expect(a.lateral).toBeLessThanOrEqual(LATERAL_MAXIMA_DA_EQUIPE);
      expect(area - VAO_DO_MURAL - a.lateral).toBeLessThanOrEqual(LARGURA_MAXIMA_DA_PUBLICACAO);
    }
  });

  it('notebook sem destaques: o mural ocupa a área toda (e as publicações se dividem em colunas)', () => {
    expect(arranjoDoMuralDaEquipe(AREAS['1280 aberto'], false)).toEqual({ murais: 1, destaques: 'sem', lateral: 0, tetoDoMural: null, colunas: 2 });
  });

  it('tela larga: os dois murais lado a lado, com os destaques no topo do de Avisos (nunca numa coluna quase vazia)', () => {
    // Colunas de publicações em cada mural: 792 px (1), 884 (2 de 430), 1112 (2), 1184 (2), 1532 (2 de 754) e 1624 (3 de 525).
    const colunas = { '1920 aberto': 1, '1920 recolhido': 2, '2560 aberto': 2, '2560 recolhido': 2, '3440 aberto': 2, '3440 recolhido': 3 } as const;
    for (const nome of ['1920 aberto', '1920 recolhido', '2560 aberto', '2560 recolhido', '3440 aberto', '3440 recolhido'] as const) {
      expect(arranjoDoMuralDaEquipe(AREAS[nome], true)).toEqual({ murais: 2, destaques: 'topo', lateral: 0, tetoDoMural: null, colunas: colunas[nome] });
      expect(arranjoDoMuralDaEquipe(AREAS[nome], false)).toEqual({ murais: 2, destaques: 'sem', lateral: 0, tetoDoMural: null, colunas: colunas[nome] });
    }
  });

  it('os dois murais abrem quando um mural e a coluna de destaques, nos seus máximos, já não enchem a área', () => {
    expect(AREA_PARA_DOIS_MURAIS).toBe(LARGURA_MAXIMA_DA_PUBLICACAO + VAO_DO_MURAL + LATERAL_MAXIMA_DA_EQUIPE);
    expect(doisMurais(null)).toBe(false);
    expect(doisMurais(AREA_PARA_DOIS_MURAIS - 1)).toBe(false);
    expect(doisMurais(AREA_PARA_DOIS_MURAIS - 0.4)).toBe(true);
    expect(doisMurais(AREA_PARA_DOIS_MURAIS)).toBe(true);
    // Ter ou não destaques não troca as abas por colunas.
    expect(arranjoDoMuralDaEquipe(AREA_PARA_DOIS_MURAIS - 1, false).murais).toBe(1);
  });
});

describe('colunasDePublicacoes', () => {
  it('uma coluna até a largura de leitura; acima, o menor número que cabe nela', () => {
    expect(colunasDePublicacoes(0)).toBe(1);
    expect(colunasDePublicacoes(358)).toBe(1);
    expect(colunasDePublicacoes(LARGURA_MAXIMA_DA_PUBLICACAO)).toBe(1);
    expect(colunasDePublicacoes(LARGURA_MAXIMA_DA_PUBLICACAO + 0.4)).toBe(1);
    expect(colunasDePublicacoes(LARGURA_MAXIMA_DA_PUBLICACAO + 1)).toBe(2);
  });

  it('nenhuma publicação passa da largura de leitura, em nenhuma largura de mural', () => {
    for (let largura = 300; largura <= 2400; largura += 7) {
      expect(largura / colunasDePublicacoes(largura)).toBeLessThanOrEqual(LARGURA_MAXIMA_DA_PUBLICACAO + 0.5);
    }
  });
});
