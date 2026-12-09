import type { ExercicioPlano, Serie } from '../api/tipos';
import { perguntaDasPreenchidas, preenchidasSemMarcar, type ValoresDaSerie } from './salvarTreinoPreenchidasSemMarcar';

const serie = (uid: string, extra: Partial<Serie> = {}): Serie => ({
  uid, tipo: 'WS', repsMin: 8, repsMax: 12, carga: null, esforco: null, descansoSegundos: 90, ...extra,
});
const exercicio = (uid: string, series: Serie[], extra: Partial<ExercicioPlano> = {}): ExercicioPlano =>
  ({ uid, exercicioId: `bib-${uid}`, nome: uid, modalidade: 'MUSCULACAO', unidade: 'kg', series, ...extra }) as ExercicioPlano;

type Registro = ValoresDaSerie & { concluida: boolean };

describe('preenchidasSemMarcar', () => {
  const supino = exercicio('supino', [serie('s1'), serie('s2'), serie('s3')]);

  it('conta o rascunho com carga e repetições e o registro desmarcado com os dois', () => {
    const registros: Record<string, Registro> = {
      s1: { carga: 60, repeticoes: 10, concluida: true },
      s2: { carga: 60, repeticoes: 8, concluida: false },
    };
    const rascunhos: Record<string, ValoresDaSerie> = { s3: { carga: 62.5, repeticoes: 6 } };
    const r = preenchidasSemMarcar([supino], (uid) => registros[uid], (_e, uid) => rascunhos[uid] ?? null);
    expect(r.map((x) => [x.serie.uid, x.carga, x.repeticoes])).toEqual([['s2', 60, 8], ['s3', 62.5, 6]]);
    expect(r[0]!.exercicio).toBe(supino);
  });

  it('deixa de fora o que falta carga ou repetições, o cardio e a série com etapas', () => {
    const cluster = serie('c1', { tecnica: { tipo: 'CLUSTER', blocos: [4, 2], pausaSegundos: 15 } as Serie['tecnica'] });
    const esteira = exercicio('esteira', [serie('e1')], { modalidade: 'CARDIO' });
    const rascunhos: Record<string, ValoresDaSerie> = {
      s1: { carga: 60, repeticoes: null },
      s2: { carga: null, repeticoes: 10 },
      s3: { carga: 60, repeticoes: 0 },
      c1: { carga: 40, repeticoes: 6 },
      e1: { carga: 1, repeticoes: 1 },
    };
    const r = preenchidasSemMarcar([supino, exercicio('x', [cluster]), esteira], () => undefined, (_e, uid) => rascunhos[uid] ?? null);
    expect(r).toEqual([]);
  });

  it('feeder e aquecimento (dispensam carga) com repetições entram sem carga; a série de trabalho sem carga segue de fora', () => {
    const e = exercicio('agacho', [serie('f1', { tipo: 'FEEDER' }), serie('w1', { tipo: 'WARM_UP' }), serie('t1', { tipo: 'WORKING' })]);
    const rascunhos: Record<string, ValoresDaSerie> = { f1: { carga: null, repeticoes: 10 }, w1: { carga: null, repeticoes: 12 }, t1: { carga: null, repeticoes: 8 } };
    const dispensa = (s: Serie) => s.tipo === 'FEEDER' || s.tipo === 'WARM_UP';
    const r = preenchidasSemMarcar([e], () => undefined, (_e, uid) => rascunhos[uid] ?? null, dispensa);
    expect(r.map((x) => [x.serie.uid, x.carga, x.repeticoes])).toEqual([['f1', null, 10], ['w1', null, 12]]);
    // Sem o predicado a regra é a de antes: nenhuma das três tem carga.
    expect(preenchidasSemMarcar([e], () => undefined, (_e, uid) => rascunhos[uid] ?? null)).toEqual([]);
  });

  it('exercício sem carga só precisa das repetições', () => {
    const barra = exercicio('barra', [serie('b1')], { unidade: 'nenhuma' });
    const r = preenchidasSemMarcar([barra], () => undefined, () => ({ carga: null, repeticoes: 9 }));
    expect(r.map((x) => [x.serie.uid, x.carga, x.repeticoes])).toEqual([['b1', null, 9]]);
  });
});

describe('perguntaDasPreenchidas', () => {
  it('singular e plural', () => {
    expect(perguntaDasPreenchidas(1)).toBe('1 série preenchida não foi marcada. Marcar como feita?');
    expect(perguntaDasPreenchidas(3)).toBe('3 séries preenchidas não foram marcadas. Marcar como feitas?');
  });
});
