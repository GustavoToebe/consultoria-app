import type { ExercicioPlano, Serie } from '../api/tipos';
import { mensagemDasInvalidas, perguntaDasPreenchidas, preenchidasSemMarcar, seriesComNumeroInvalido, type ValoresDaSerie } from './salvarTreinoPreenchidasSemMarcar';

const serie = (uid: string, extra: Partial<Serie> = {}): Serie => ({
  uid, tipo: 'WS', repsMin: 8, repsMax: 12, carga: null, esforco: null, descansoSegundos: 90, ...extra,
});
const exercicio = (uid: string, series: Serie[], extra: Partial<ExercicioPlano> = {}): ExercicioPlano =>
  ({ uid, exercicioId: `bib-${uid}`, nome: uid, modalidade: 'MUSCULACAO', unidade: 'kg', series, ...extra }) as ExercicioPlano;

type Registro = ValoresDaSerie & { concluida: boolean };

describe('preenchidasSemMarcar', () => {
  const supino = exercicio('supino', [serie('s1'), serie('s2'), serie('s3')]);

  it('conta o rascunho com carga e repetições e o registro desmarcado com os dois; o rascunho vale mais que o registro', () => {
    const registros: Record<string, Registro> = {
      s1: { carga: 60, repeticoes: 10, concluida: true },
      s2: { carga: 60, repeticoes: 8, concluida: false },
    };
    const rascunhos: Record<string, ValoresDaSerie> = { s2: { carga: 61, repeticoes: 8 }, s3: { carga: 62.5, repeticoes: 6 } };
    const r = preenchidasSemMarcar([supino], (uid) => registros[uid], (_e, uid) => rascunhos[uid] ?? null);
    expect(r.map((x) => [x.serie.uid, x.carga, x.repeticoes])).toEqual([['s2', 61, 8], ['s3', 62.5, 6]]);
    expect(r[0]!.exercicio).toBe(supino);
  });

  it('só o peso entra sem repetições e só as repetições entram sem peso (28/12); ficam de fora o cardio, as etapas, a inválida e a vazia', () => {
    const cluster = serie('c1', { tecnica: { tipo: 'CLUSTER', blocos: [4, 2], pausaSegundos: 15 } as Serie['tecnica'] });
    const esteira = exercicio('esteira', [serie('e1')], { modalidade: 'CARDIO' });
    const rascunhos: Record<string, ValoresDaSerie> = {
      s1: { carga: 60, repeticoes: null },
      s2: { carga: null, repeticoes: 10 },
      s3: { carga: 60, repeticoes: 0 },
      i1: { carga: 40, repeticoes: 6, invalido: true },
      v1: { carga: null, repeticoes: null },
      c1: { carga: 40, repeticoes: 6 },
      e1: { carga: 1, repeticoes: 1 },
    };
    const r = preenchidasSemMarcar([supino, exercicio('y', [serie('i1'), serie('v1')]), exercicio('x', [cluster]), esteira], () => undefined, (_e, uid) => rascunhos[uid] ?? null);
    expect(r.map((x) => [x.serie.uid, x.carga, x.repeticoes])).toEqual([['s1', 60, null], ['s2', null, 10], ['s3', 60, null]]);
  });

  it('feeder e aquecimento (dispensam carga) só entram com repetições; só com o peso ajustado, não', () => {
    const e = exercicio('agacho', [serie('f1', { tipo: 'FEEDER' }), serie('w1', { tipo: 'WARM_UP' }), serie('t1', { tipo: 'WORKING' })]);
    const rascunhos: Record<string, ValoresDaSerie> = { f1: { carga: null, repeticoes: 10 }, w1: { carga: null, repeticoes: 12 }, t1: { carga: 50, repeticoes: null } };
    const dispensa = (s: Serie) => s.tipo === 'FEEDER' || s.tipo === 'WARM_UP';
    const r = preenchidasSemMarcar([e], () => undefined, (_e, uid) => rascunhos[uid] ?? null, dispensa);
    expect(r.map((x) => [x.serie.uid, x.carga, x.repeticoes])).toEqual([['f1', null, 10], ['w1', null, 12], ['t1', 50, null]]);
    expect(preenchidasSemMarcar([e], () => undefined, () => ({ carga: 20, repeticoes: null }), dispensa).map((x) => x.serie.uid)).toEqual(['t1']);
  });

  it('a preenchida pelo "Repetir" não se salva sozinha: entra na pergunta do fim (28/12)', () => {
    const r = preenchidasSemMarcar([supino], () => undefined, (_e, uid) => (uid === 's1' ? { carga: 60, repeticoes: 3, repetido: true } as ValoresDaSerie : null));
    expect(r.map((x) => [x.serie.uid, x.carga, x.repeticoes])).toEqual([['s1', 60, 3]]);
  });

  it('exercício sem carga só precisa das repetições', () => {
    const barra = exercicio('barra', [serie('b1')], { unidade: 'nenhuma' });
    const r = preenchidasSemMarcar([barra], () => undefined, () => ({ carga: null, repeticoes: 9 }));
    expect(r.map((x) => [x.serie.uid, x.carga, x.repeticoes])).toEqual([['b1', null, 9]]);
  });
});

describe('perguntaDasPreenchidas', () => {
  const e = exercicio('supino', []);
  const cheia = { exercicio: e, carga: 60, repeticoes: 10 };
  it('singular e plural', () => {
    expect(perguntaDasPreenchidas([cheia])).toBe('1 série preenchida não foi marcada. Marcar como feita?');
    expect(perguntaDasPreenchidas([cheia, cheia, cheia])).toBe('3 séries preenchidas não foram marcadas. Marcar como feitas?');
  });
  it('diz quantas ficam sem repetições e quantas ficam sem carga; nada é completado', () => {
    expect(perguntaDasPreenchidas([cheia, { ...cheia, repeticoes: null }, { ...cheia, repeticoes: null }]))
      .toBe('3 séries preenchidas não foram marcadas. 2 têm só o peso e ficam sem repetições. Marcar como feitas?');
    expect(perguntaDasPreenchidas([{ ...cheia, carga: null }])).toBe('1 série preenchida não foi marcada. 1 não tem peso e fica sem carga. Marcar como feita?');
    expect(perguntaDasPreenchidas([{ ...cheia, carga: null }], () => true)).toBe('1 série preenchida não foi marcada. Marcar como feita?');
  });
});

describe('seriesComNumeroInvalido', () => {
  const supino = exercicio('supino', [serie('s1'), serie('s2'), serie('s3')]);
  const cluster = serie('c1', { tecnica: { tipo: 'CLUSTER', blocos: [4, 2], pausaSegundos: 15 } as Serie['tecnica'] });
  const lista = (exercicios: ExercicioPlano[], rascunhos: Record<string, object>, registros: Record<string, Registro> = {}) =>
    seriesComNumeroInvalido(exercicios, (uid) => registros[uid], (_e, uid) => (rascunhos[uid] as ValoresDaSerie | undefined) ?? null);

  it('texto sozinho ou depois de um número, mais de 2000 kg, mais de 500 repetições e placas fora da faixa; 2000 e 500 valem', () => {
    const r = lista([supino, exercicio('y', [serie('a'), serie('b'), serie('c')])], {
      s1: { carga: null, repeticoes: null, invalido: true },
      s2: { carga: 40, repeticoes: 6, invalido: true },
      s3: { carga: 2001, repeticoes: 8 },
      a: { carga: 40, repeticoes: 501 },
      b: { carga: null, repeticoes: 8, placas: 90 },
      c: { carga: 2000, repeticoes: 500 },
    });
    expect(r.map((x) => [x.serie.uid, x.motivo])).toEqual([
      ['s1', 'há um campo com texto que não é número.'],
      ['s2', 'há um campo com texto que não é número.'],
      ['s3', 'A carga passa do limite de 2000 kg.'],
      ['a', 'Use até 500 repetições.'],
      ['b', 'confira o número de placas.'],
    ]);
  });

  it('nenhuma das inválidas entra na pergunta das preenchidas (não seria aceita)', () => {
    const rascunhos: Record<string, ValoresDaSerie> = { s1: { carga: 2001, repeticoes: 8 }, s2: { carga: 40, repeticoes: 501 }, s3: { carga: null, repeticoes: 8, placas: 90 } };
    expect(preenchidasSemMarcar([supino], () => undefined, (_e, uid) => rascunhos[uid] ?? null)).toEqual([]);
  });

  it('a etapa digitada inválida conta (menos a desfeita); série feita e cardio ficam de fora', () => {
    const e = exercicio('x', [cluster, serie('c2', { tecnica: cluster.tecnica }), serie('f')]);
    const esteira = exercicio('esteira', [serie('e1')], { modalidade: 'CARDIO' });
    const r = lista([e, esteira], {
      c1: { carga: null, repeticoes: null, etapas: [{ posicao: 1, repeticoes: 6, carga: 40 }, { posicao: 2, repeticoes: 600, carga: 40 }] },
      c2: { carga: null, repeticoes: null, etapas: [{ posicao: 1, repeticoes: 600, desfeita: true }] },
      f: { carga: 3000, repeticoes: 8 },
      e1: { carga: 3000, repeticoes: 8 },
    }, { f: { carga: 60, repeticoes: 8, concluida: true } });
    expect(r.map((x) => [x.serie.uid, x.motivo])).toEqual([['c1', 'Use até 500 repetições.']]);
  });

  it('a série ou etapa já feita e editada para acima do limite também conta, e não há como salvar sem ela', () => {
    const e = exercicio('x', [serie('s1'), serie('c1', { tecnica: cluster.tecnica })]);
    const registros = {
      s1: { carga: 2001, repeticoes: 8, concluida: true },
      c1: { carga: 40, repeticoes: 4, concluida: false, etapas: [{ carga: 40, repeticoes: 4 }, { carga: 2500, repeticoes: 2 }] },
    };
    expect(lista([e], {}, registros).map((x) => [x.serie.uid, x.motivo, x.gravada])).toEqual([
      ['s1', 'A carga passa do limite de 2000 kg.', true],
      ['c1', 'A carga passa do limite de 2000 kg.', true],
    ]);
  });

  it('a mensagem diz o exercício e o número da série, e resume o que passa de 4', () => {
    const e = exercicio('Supino', ['1', '2', '3', '4', '5', '6'].map((n) => serie(n)));
    const r = lista([e], Object.fromEntries(e.series.map((s) => [s.uid, { carga: 2001, repeticoes: 8 }])));
    const linhas = mensagemDasInvalidas(r).split('\n');
    expect(linhas[1]).toBe('Supino, série 1: A carga passa do limite de 2000 kg.');
    expect(linhas.slice(-1)).toEqual(['E mais 2.']);
    expect(linhas).toHaveLength(6);
  });
});
