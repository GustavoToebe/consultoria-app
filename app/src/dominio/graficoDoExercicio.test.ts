import type { DiaDeTreino, SerieFeita } from '../api/tipos';
import { rotulosQueCabem } from './grafico';
import { metricaInicial, metricasDoExercicio, mudancasDePasta, pontosDaMetrica, textoDoVolume } from './graficoDoExercicio';
import { exerciciosDaEvolucao } from './tendenciaDoExercicio';

const serie = (carga: number | null, repeticoes: number | null, extra: Partial<SerieFeita> = {}): SerieFeita => ({
  id: 's', serieUid: 'u', tipo: 'WS', trabalho: true, carga, unidade: carga === null ? 'nenhuma' : 'kg', repeticoes, concluida: true, observacao: null, ...extra,
});
const dias = (...lista: [string, SerieFeita[]][]): DiaDeTreino[] => lista.map(([data, series]) => ({
  data, sessoes: [{ sessaoUid: 'a', sessao: 'Treino A', planoVersaoId: 'v', exercicios: [{ exercicioUid: 'e', exercicioId: 'ex', nome: 'Supino', grupoMuscular: 'Peito', series }] }],
}));
const exercicio = (...lista: [string, SerieFeita[]][]) => exerciciosDaEvolucao(dias(...lista))[0];

describe('gráfico do exercício', () => {
  it('em Carga cada ponto diz carga e repetições; Reps e Volume, o próprio valor', () => {
    const e = exercicio(['2026-12-09', [serie(35, 20), serie(35, 16)]], ['2026-12-21', [serie(35, 12)]]);
    expect(pontosDaMetrica(e, 'CARGA', 'kg').map((p) => p.texto)).toEqual(['35 kg × 20', '35 kg × 12']);
    expect(pontosDaMetrica(e, 'REPS', 'kg').map((p) => [p.valor, p.texto])).toEqual([[20, '20 reps'], [12, '12 reps']]);
    expect(pontosDaMetrica(e, 'VOLUME', 'kg').map((p) => p.texto)).toEqual(['1.260 kg', '420 kg']);
    expect(textoDoVolume(null, 'kg')).toBeNull();
  });

  it('peso do corpo abre em Reps e diz por que não há Carga nem Volume', () => {
    const e = exercicio(['2026-12-09', [serie(null, 10)]]);
    expect(metricaInicial(e)).toBe('REPS');
    expect(metricasDoExercicio(e).map((m) => m.desabilitada)).toEqual([true, false, true]);
    expect(pontosDaMetrica(e, 'CARGA', 'kg')).toEqual([]);
  });

  it('placas: o texto em placas, o eixo em kg', () => {
    const e = exercicio(['2026-12-09', [serie(30, 12, { placas: 6, pesoDaPlacaKg: 5 })]]);
    expect(metricaInicial(e)).toBe('CARGA');
    expect(pontosDaMetrica(e, 'CARGA', 'kg')).toEqual([{ data: '2026-12-09', valor: 30, texto: '6 placas × 12' }]);
  });

  it('a pasta que já valia no primeiro registro não vira linha; as que começaram no meio, sim', () => {
    const pastas = [{ titulo: 'Maio', inicio: '2026-05-01' }, { titulo: 'Junho', inicio: '2026-06-01' }, { titulo: 'Sem data', inicio: null }, { titulo: 'Julho', inicio: '2026-07-01' }];
    expect(mudancasDePasta(pastas, ['2026-05-10', '2026-06-01', '2026-06-20'])).toEqual([{ data: '2026-06-01', rotulo: 'Junho' }]);
    expect(mudancasDePasta(pastas, ['2026-05-10'])).toEqual([]);
  });

  it('com muitos pontos só os rótulos que cabem aparecem, e o último e o primeiro sempre', () => {
    const pontos = Array.from({ length: 30 }, (_, i) => ({ x: i * 10, largura: 60 }));
    const r = rotulosQueCabem(pontos, 0, 300);
    expect(r[29]).toBe(270);
    expect(r[0]).toBe(30);
    const visiveis = r.filter((x): x is number => x !== null);
    expect(visiveis.length).toBeGreaterThanOrEqual(3);
    expect([...visiveis].sort((a, b) => a - b).every((x, i, l) => i === 0 || x - l[i - 1] >= 66)).toBe(true);
    expect(rotulosQueCabem([], 0, 100)).toEqual([]);
  });

  it('rótulo que encostaria no troféu de outro ponto sai; longe dele (na altura ou na largura), fica', () => {
    const pontos = [{ x: 50, largura: 60, y: 100 }, { x: 200, largura: 60, y: 100 }];
    expect(rotulosQueCabem(pontos, 0, 300, 6, [{ x: 70, y: 98 }])).toEqual([null, 200]);
    expect(rotulosQueCabem(pontos, 0, 300, 6, [{ x: 70, y: 70 }, { x: 120, y: 100 }])).toEqual([50, 200]);
  });
});
