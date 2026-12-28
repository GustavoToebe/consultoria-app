import type { Cardio } from '../api/tipos';
import { padraoDoProtocolo } from './cardio';
import { cardiosPorFazer, metaDigitada, metaDoCronometro, tiposPorUso, ultimaVezDoTipo } from './cardioDoAluno';
import { exercicio, serie, sessao } from './exemplosDeTreino.apoioTeste';

const continuo: Cardio = { duracaoMin: 40, distanciaKm: null, ritmo: null, zona: null, intervalos: null };
const registro = (tipo: 'ESTEIRA' | 'BIKE' | 'REMO', data: string, extra = {}) => ({ tipo, data, alteradoEm: `${data}T12:00:00Z`, duracaoSeg: 1800, ...extra });

describe('cardio do treino de hoje', () => {
  const treino = sessao('s', [
    exercicio('supino', { modalidade: 'BARRA', series: [serie('m1')] }),
    exercicio('esteira', { nome: 'Esteira inclinada', exercicioId: 'cat', modalidade: 'CARDIO', series: [serie('c1', { cardio: continuo }), serie('c2', { cardio: padraoDoProtocolo('SIT') })] }),
    exercicio('corda', { nome: 'Corda naval', exercicioId: null, modalidade: 'CARDIO', series: [serie('c3', { cardio: null })] }),
  ], []);
  const opcoes = { feita: (uid: string) => uid === 'm1', ehCardio: (e: { modalidade: string | null }) => e.modalidade === 'CARDIO', tipos: { cat: 'ESTEIRA' as const } };

  it('um por bloco, na ordem, com o tipo do catálogo ou o nome do exercício', () => {
    expect(cardiosPorFazer(treino, opcoes).map((c) => [c.serieUid, c.tipo, c.texto])).toEqual([
      ['c1', 'ESTEIRA', 'Esteira · 40 min'],
      ['c2', 'ESTEIRA', 'Esteira · SIT · 6 × 30 s all-out / 3 min · ~25 min'],
      ['c3', null, 'Corda naval'],
    ]);
  });

  it('o feito sai; sem sessão, nada', () => {
    expect(cardiosPorFazer(treino, { ...opcoes, feita: (uid) => uid !== 'c2' }).map((c) => c.serieUid)).toEqual(['c2']);
    expect(cardiosPorFazer(null, opcoes)).toEqual([]);
  });
});

describe('escolha do tipo e atalhos', () => {
  it('mais usados primeiro e o último usado; na primeira vez, a ordem da lista e nenhum', () => {
    const uso = tiposPorUso([registro('REMO', '2026-12-01'), registro('REMO', '2026-12-02'), registro('BIKE', '2026-12-20')]);
    expect(uso.ordem.slice(0, 3)).toEqual(['REMO', 'BIKE', 'ESTEIRA']);
    expect(uso.ultimo).toBe('BIKE');
    expect(tiposPorUso([])).toMatchObject({ ultimo: null, ordem: expect.arrayContaining(['ESTEIRA']) });
    expect(tiposPorUso([]).ordem[0]).toBe('ESTEIRA');
  });

  it('a última vez de cada campo, só do mesmo tipo', () => {
    const textos = ultimaVezDoTipo([
      registro('ESTEIRA', '2026-12-01', { distanciaM: 4200, inclinacao: 1.5 }), registro('ESTEIRA', '2026-12-10', { duracaoSeg: 3700, distanciaM: null }), registro('BIKE', '2026-12-20', { distanciaM: 9000 }),
    ], 'ESTEIRA');
    expect(textos).toEqual({ duracao: '1:01:40', distancia: '4,2', inclinacao: '1,5' });
  });
});

describe('meta', () => {
  it('digitada: minutos inteiros de 1 a 600', () => {
    expect(['25', '600', '0', '601', '2,5', ''].map(metaDigitada)).toEqual([25, 600, null, null, null, null]);
  });

  it('a do aluno, o tempo pedido no contínuo ou nenhuma (intervalado, só distância, cronômetro antigo)', () => {
    expect(metaDoCronometro({ metaSeg: 1800 })).toBe(1800);
    expect(metaDoCronometro({ cardio: continuo })).toBe(2400);
    expect(metaDoCronometro({ cardio: padraoDoProtocolo('SIT') })).toBeNull();
    expect(metaDoCronometro({ cardio: { ...continuo, duracaoMin: null, distanciaKm: 5 } })).toBeNull();
    expect(metaDoCronometro({})).toBeNull();
  });
});
