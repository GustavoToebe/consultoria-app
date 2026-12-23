import type { PatenteDoAluno } from '../api/gamificacaoTipos';
import {
  ALTURA_BASE_DA_FAIXA, alturaDaFaixa, AREA_PARA_A_LATERAL, arranjoDoMural, estadoDosNumeros, LARGURA_DA_LATERAL,
  LARGURA_DO_BLOCO_DO_MURAL, LARGURA_DO_FEED, rotuloEmbaixo, TEXTO_NUMEROS_INDISPONIVEIS, VAO_DA_LATERAL,
} from './arranjoDoMural';

describe('arranjoDoMural', () => {
  it('sem medida ainda, espera (a coluna não nasce no topo para pular para o lado)', () => {
    expect(arranjoDoMural(null, true)).toBe('medindo');
    expect(arranjoDoMural(0, true)).toBe('medindo');
  });

  it('abaixo de 1280 de área, no topo do feed; a partir de 1280, ao lado', () => {
    expect(arranjoDoMural(358, true)).toBe('topo');
    expect(arranjoDoMural(AREA_PARA_A_LATERAL - 1, true)).toBe('topo');
    expect(arranjoDoMural(AREA_PARA_A_LATERAL, true)).toBe('lado');
    expect(arranjoDoMural(3100, true)).toBe('lado');
  });

  it('coluna vazia não ocupa lugar, em qualquer largura e antes da medida', () => {
    expect(arranjoDoMural(null, false)).toBe('sem');
    expect(arranjoDoMural(390, false)).toBe('sem');
    expect(arranjoDoMural(2000, false)).toBe('sem');
  });

  it('o feed, o vão e a coluna cabem na área em que a coluna abre', () => {
    expect(LARGURA_DO_FEED + VAO_DA_LATERAL + LARGURA_DA_LATERAL).toBeLessThanOrEqual(AREA_PARA_A_LATERAL);
  });

  it('com o limite do bloco do aluno (1092), a coluna abre assim que o bloco cabe; o padrão continua 1280', () => {
    expect(LARGURA_DO_BLOCO_DO_MURAL).toBe(1092);
    expect(arranjoDoMural(1091, true, LARGURA_DO_BLOCO_DO_MURAL)).toBe('topo');
    expect(arranjoDoMural(1091.6, true, LARGURA_DO_BLOCO_DO_MURAL)).toBe('lado');
    expect(arranjoDoMural(1092, true, LARGURA_DO_BLOCO_DO_MURAL)).toBe('lado');
    expect(arranjoDoMural(1092, true)).toBe('topo');
    expect(arranjoDoMural(null, true, LARGURA_DO_BLOCO_DO_MURAL)).toBe('medindo');
    expect(arranjoDoMural(1500, false, LARGURA_DO_BLOCO_DO_MURAL)).toBe('sem');
  });
});

describe('estadoDosNumeros (a faixa da patente)', () => {
  const patente: PatenteDoAluno = { codigo: 'BRONZE', nome: 'Bronze', divisao: 2, inicio: 410, proximo: 580 };
  const erro = new Error('rede');

  it('com dado, a patente e o XP, mesmo sem rede', () => {
    const com = { tipo: 'com', texto: 'Bronze II · 420 XP' };
    expect(estadoDosNumeros({ dados: { patente, xp: 420 } })).toEqual(com);
    expect(estadoDosNumeros({ dados: { patente, xp: 420 } }, false)).toEqual(com);
  });
  it('sem dado: carregando até responder; falha ou sem rede diz que está indisponível', () => {
    expect(estadoDosNumeros({})).toEqual({ tipo: 'carregando' });
    expect(estadoDosNumeros({ erro })).toEqual({ tipo: 'sem', texto: TEXTO_NUMEROS_INDISPONIVEIS });
    expect(estadoDosNumeros({}, false)).toEqual({ tipo: 'sem', texto: TEXTO_NUMEROS_INDISPONIVEIS });
  });
});

describe('alturaDaFaixa', () => {
  it('56 × escala, arredondado', () => {
    expect(alturaDaFaixa(1)).toBe(56);
    expect(alturaDaFaixa(1.15)).toBe(64); // 64,4
    expect(alturaDaFaixa(1.3)).toBe(73); // 72,8
    expect(alturaDaFaixa(1.4)).toBe(78); // Extra: 78,4
    expect(alturaDaFaixa(1.4 * 1.5)).toBe(118); // Extra com a fonte do sistema no teto do `Texto`: 117,6
    expect(alturaDaFaixa(0.9)).toBe(50); // Pequeno: 50,4
  });
  it('nunca abaixo do alvo de toque: Pequeno com a fonte do sistema reduzida', () => {
    expect(alturaDaFaixa(0.9 * 0.85)).toBe(44); // 42,8
  });
  it('cabe sempre as duas linhas do texto (altura de linha 21, arredondada como no `Texto`) e a borda', () => {
    for (const escala of [0.9 * 0.85, 0.9, 1, 1.12, 1.15, 1.25, 1.3, 1.4, 1.5, 1.4 * 1.5]) {
      expect(alturaDaFaixa(escala)).toBeGreaterThanOrEqual(2 * Math.round(21 * escala) + 2);
    }
    expect(ALTURA_BASE_DA_FAIXA).toBe(56);
  });
});

describe('rotuloEmbaixo', () => {
  it('"Ver conquistas" desce para a linha de baixo só quando a faixa é estreita para a escala', () => {
    expect(rotuloEmbaixo(358, 1)).toBe(false); // 390 px, padrão: ao lado
    expect(rotuloEmbaixo(358, 1.25)).toBe(true); // 390 px, Grande
    expect(rotuloEmbaixo(358, 1.4)).toBe(true); // 390 px, Extra
    expect(rotuloEmbaixo(720, 1.4)).toBe(false); // feed de 720, Extra: ao lado
  });
});
