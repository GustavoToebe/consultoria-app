import type { CodigoDaPatente } from './comemoracaoDaPatente';
import {
  barrasDoNumero, chamas, cintilacoes, CRISTAIS, ESTRELAS_DO_OURO, facetas, LOURO, macia, ORIGEM_DA_ASA, parte, pedacos, penas, pontosDaPatente,
  pontosDeLuz, pulo, raioDeDentro, riscos, saindo,
} from './desenhoDaPatente';

const CODIGOS: CodigoDaPatente[] = ['FERRO', 'BRONZE', 'PRATA', 'OURO', 'PLATINA', 'DIAMANTE', 'MESTRE', 'LENDA'];

describe('desenho da patente', () => {
  it('cada patente tem a sua forma, com cada vez mais pontas', () => {
    expect(CODIGOS.map((c) => pontosDaPatente(c).length)).toEqual([4, 5, 6, 12, 14, 16, 20, 28]);
    for (const c of CODIGOS) {
      expect(pontosDaPatente(c)[0][1]).toBeCloseTo(-48);
      expect(facetas(c)).toHaveLength(pontosDaPatente(c).length);
      expect(raioDeDentro(c)).toBeLessThan(48);
    }
  });

  it('o número são barras, centradas', () => {
    expect(barrasDoNumero(1)).toEqual([-2.4]);
    expect(barrasDoNumero(3)[1]).toBeCloseTo(-2.4);
    expect(barrasDoNumero(3)).toHaveLength(3);
  });

  it('nenhum enfeite passa da meia largura da tela de 390 com o símbolo em 1,62', () => {
    const meia = 195 / 1.62;
    for (const quantas of [4, 5, 6, 7]) {
      for (const p of penas(quantas)) expect(ORIGEM_DA_ASA[0] + p.comprimento * Math.cos(p.angulo)).toBeLessThan(meia);
    }
    for (const [x, , r] of [...CRISTAIS, ...ESTRELAS_DO_OURO]) expect(Math.abs(x) + r).toBeLessThan(meia);
    for (const { x } of LOURO) expect(x + 19).toBeLessThan(meia);
  });

  it('os pedaços ficam em 20 e a cena é sempre a mesma', () => {
    // A Lenda não quebra: nada vem depois dela.
    for (const c of CODIGOS.slice(0, -1)) expect(pedacos(c).length).toBeLessThanOrEqual(20);
    for (const f of [riscos, cintilacoes, pontosDeLuz, chamas]) {
      expect(f(6)).toHaveLength(6);
      expect(f(6)).toEqual(f(12).slice(0, 6));
    }
  });

  it('as curvas começam em 0, terminam em 1 e o pulo passa do ponto', () => {
    for (const curva of [saindo, macia, pulo]) {
      expect(curva(0)).toBeCloseTo(0);
      expect(curva(1)).toBeCloseTo(1);
    }
    expect(Math.max(...[0.5, 0.6, 0.7, 0.8].map(pulo))).toBeGreaterThan(1);
    expect(parte(1.1, 1, 0.2)).toBeCloseTo(0.5);
    expect(parte(9, 1, 0.2)).toBe(1);
  });
});
