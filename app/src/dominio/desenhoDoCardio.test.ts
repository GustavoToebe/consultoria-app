import type { Cardio, ProtocoloDeCardio } from '../api/tipos';
import { blocoContinuo, fasesDoBloco, padraoDoProtocolo, tempoTotalDoBloco } from './cardio';
import { barrasDoCardio, MENOR_BARRA, VAO_DAS_BARRAS } from './desenhoDoCardio';

const soma = (c: Cardio, largura: number) => barrasDoCardio(c, largura).reduce((t, b) => t + b.segundos, 0);
const intervalado = (trabalhoSeg: number, descansoSeg: number | null, voltas: number): Cardio =>
  ({ ...padraoDoProtocolo('PERSONALIZADO'), aquecimentoSeg: 300, desaquecimentoSeg: 300, intervalos: { trabalhoSeg, descansoSeg, voltas } });

describe('barrasDoCardio', () => {
  it('uma barra por fase do timer, na ordem, quando cabe', () => {
    for (const p of ['CURTO', 'LONGO', 'SIT'] as ProtocoloDeCardio[]) {
      const c = padraoDoProtocolo(p);
      expect(barrasDoCardio(c, 480)).toEqual(fasesDoBloco(c).map(({ fase, segundos }) => ({ fase, segundos })));
    }
  });

  it('a soma das barras é o tempo total em qualquer largura, agrupado ou não', () => {
    const casos = [padraoDoProtocolo('RST'), padraoDoProtocolo('SIT'), intervalado(20, 10, 8), intervalado(30, 30, 100), intervalado(1, 3600, 100), intervalado(30, null, 7)];
    for (const c of casos) for (const largura of [0, 240, 320, 560, 900]) expect(soma(c, largura)).toBe(tempoTotalDoBloco(c));
    expect(soma({ ...blocoContinuo(), duracaoMin: 30 }, 320)).toBe(1800);
  });

  it('com muitos intervalos junta voltas: nenhum tiro nem recuperação abaixo da menor barra', () => {
    for (const c of [padraoDoProtocolo('RST'), intervalado(30, 30, 100), intervalado(10, 10, 60)]) {
      for (const largura of [240, 320, 560]) {
        const barras = barrasDoCardio(c, largura);
        const util = largura - VAO_DAS_BARRAS * (barras.length - 1);
        const total = barras.reduce((t, b) => t + b.segundos, 0);
        expect(barras.length).toBeLessThan(fasesDoBloco(c).length);
        for (const b of barras) if (b.fase === 'ESTIMULO' || b.fase === 'RECUPERACAO') expect((b.segundos / total) * util).toBeGreaterThanOrEqual(MENOR_BARRA);
        // Agrupado, o desenho ainda alterna: aquece, tiro, recuperação, tiro… e desaquece.
        expect([barras[0].fase, barras[1].fase, barras[2].fase, barras[barras.length - 1].fase]).toEqual(['AQUECIMENTO', 'ESTIMULO', 'RECUPERACAO', 'DESAQUECIMENTO']);
      }
    }
  });

  it('contínuo é uma barra só; só com distância, vazio ou sem o tiro, nenhuma', () => {
    expect(barrasDoCardio({ ...blocoContinuo(), duracaoMin: 45, distanciaKm: 8 }, 320)).toEqual([{ fase: 'CONTINUO', segundos: 2700 }]);
    expect(barrasDoCardio({ ...blocoContinuo(), distanciaKm: 5 }, 320)).toEqual([]);
    expect(barrasDoCardio(blocoContinuo(), 320)).toEqual([]);
    expect(barrasDoCardio(padraoDoProtocolo('PERSONALIZADO'), 320)).toEqual([]);
  });

  it('dado antigo sem `modo`: o intervalado desenha as fases do timer e o contínuo, a duração', () => {
    const antigo: Cardio = { ...blocoContinuo(), intervalos: { trabalhoSeg: 30, descansoSeg: 60, voltas: 8 } };
    expect(barrasDoCardio(antigo, 480)).toHaveLength(15);
    expect(soma(antigo, 480)).toBe(tempoTotalDoBloco(antigo));
    // Com a duração escrita junto (formato antigo), o texto usa a duração; o desenho continua o do timer.
    expect(soma({ ...antigo, duracaoMin: 20 }, 480)).toBe(8 * 30 + 7 * 60);
  });
});
