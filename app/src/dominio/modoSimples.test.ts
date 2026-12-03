import type { Carga, ConteudoTreino, ExercicioPlano, Serie } from '../api/tipos';
import { LIMITE_SERIES, novaSerie, novaSerieDeCardio } from './editorTreino';
import { carga, exercicio, rir, rpe, serie, sessao, tecnica } from './exemplosDeTreino.apoioTeste';
import { CONFIGURACAO_PADRAO } from './metodologiaPadrao';
import {
  aplicarLinhaSimples,
  avancadosDoPlano,
  deOndeHerdar,
  herdarDoDeCima,
  lerReps,
  linhaSimples,
  motivosAvancados,
  OPCOES_DE_REPS,
  paraOSimples,
  sessaoPreenchidaCom,
  textoDeReps,
  textoDoAvisoDeVoltar,
  type LinhaSimples,
} from './modoSimples';
import { problemasDaSerie } from './validacaoDeSerie';
import { validarExercicio } from './validacaoDoTreino';

let mockContador = 0;
jest.mock('./uid', () => ({ novoUid: () => `uid-${++mockContador}` }));

const CONFIG = CONFIGURACAO_PADRAO;
/** A linha do exercício de força novo sem base acima (item 3 do plano). */
const INICIAL_FORCA: LinhaSimples = { natureza: 'FORCA', quantidade: 3, repsTexto: '10 a 12', descansoSegundos: 60, cargaKg: null, rir: null, duracaoMin: null };

/** N séries de trabalho iguais: 8 a 10, 90 s. */
const iguais = (n: number, extra: Partial<Serie> = {}): Serie[] =>
  Array.from({ length: n }, (_, i) => serie(`s${i + 1}`, { repsMin: 8, repsMax: 10, descansoSegundos: 90, ...extra }));

const supino = (series: Serie[] = iguais(4), extra: Partial<ExercicioPlano> = {}) => exercicio('e1', { nome: 'Supino reto', series, ...extra });
const esperarLinha = (ex: ExercicioPlano): LinhaSimples => {
  const l = linhaSimples(ex, CONFIG);
  if (!l) throw new Error('era para ser simples');
  return l;
};
const aplicar = (ex: ExercicioPlano, linha: LinhaSimples) => {
  const r = aplicarLinhaSimples(ex, linha, CONFIG);
  if ('erro' in r) throw new Error(r.erro);
  return r.exercicio;
};

describe('lerReps e textoDeReps', () => {
  it('aceita número, faixa com "a", hífen e travessão, e AMRAP em qualquer caixa', () => {
    expect(lerReps('8')).toEqual({ repsMin: 8, repsMax: 8, amrap: false });
    expect(lerReps('15 a 20')).toEqual({ repsMin: 15, repsMax: 20, amrap: false });
    expect(lerReps('8-10')).toEqual({ repsMin: 8, repsMax: 10, amrap: false });
    expect(lerReps(' 8 – 10 ')).toEqual({ repsMin: 8, repsMax: 10, amrap: false });
    expect(lerReps('AMRAP')).toEqual({ repsMin: null, repsMax: null, amrap: true });
    expect(lerReps(' amrap ')).toEqual({ repsMin: null, repsMax: null, amrap: true });
  });

  it('recusa vazio, ilegível, mínimo maior que o máximo e fora de 1 a 500', () => {
    for (const t of ['', '   ', 'oito', '8 a', '8 a 10 a 12', '10 a 8', '0', '501', '8 a 600', '-5', '8,5']) expect('erro' in lerReps(t)).toBe(true);
  });

  it('o que o Simples aceita a publicação aceita (mesmos limites da validação de série)', () => {
    for (const t of ['1', '500', '1 a 500', '8 a 10', 'AMRAP']) {
      const r = lerReps(t);
      if ('erro' in r) throw new Error(t);
      expect(problemasDaSerie(serie('x', { ...r, amrap: r.amrap ? true : null }), false)).toEqual({});
    }
    expect(problemasDaSerie(serie('x', { repsMin: 1, repsMax: 501 }), false).repsMin).toBeDefined();
  });

  it('textoDeReps é o inverso, e as opções prontas voltam iguais', () => {
    expect(textoDeReps(serie('a', { repsMin: 8, repsMax: 10 }))).toBe('8 a 10');
    expect(textoDeReps(serie('a', { repsMin: 10, repsMax: 10 }))).toBe('10');
    expect(textoDeReps(serie('a', { repsMin: null, repsMax: null, amrap: true }))).toBe('AMRAP');
    expect(textoDeReps(serie('a', { repsMin: null, repsMax: null }))).toBe('');
    for (const o of OPCOES_DE_REPS) {
      const r = lerReps(o);
      if ('erro' in r) throw new Error(o);
      expect(textoDeReps({ repsMin: r.repsMin, repsMax: r.repsMax, amrap: r.amrap })).toBe(o);
    }
  });
});

describe('motivosAvancados e linhaSimples', () => {
  it('séries de trabalho iguais são simples; a linha traz quantidade, reps e descanso', () => {
    const ex = supino();
    expect(motivosAvancados(ex, CONFIG)).toEqual([]);
    expect(linhaSimples(ex, CONFIG)).toEqual({ natureza: 'FORCA', quantidade: 4, repsTexto: '8 a 10', descansoSegundos: 90, cargaKg: null, rir: null, duracaoMin: null });
  });

  it('sem séries é simples e vazio; campos do cartão não tornam avançado', () => {
    expect(linhaSimples(supino([]), CONFIG)).toEqual({ natureza: 'FORCA', quantidade: 0, repsTexto: '', descansoSegundos: null, cargaKg: null, rir: null, duracaoMin: null });
    const ex = supino(iguais(3), { cadencia: '3-1-1-0', isometriaSegundos: 2, observacao: 'Cotovelos fechados', progressao: false });
    expect(motivosAvancados(ex, CONFIG)).toEqual([]);
  });

  it('carga fixa igual vira cargaKg e continua simples (a linha mostra o valor)', () => {
    const ex = supino(iguais(3, { carga: { modo: 'CARGA_FIXA', percentualMin: null, percentualMax: null, valorKg: 40 } }));
    expect(linhaSimples(ex, CONFIG)).toMatchObject({ quantidade: 3, cargaKg: 40 });
  });

  it('RIR igual em todas as séries é simples e aparece na linha, inclusive o 0 (falha)', () => {
    const um = supino(iguais(4, { esforco: rir(1) }));
    expect(motivosAvancados(um, CONFIG)).toEqual([]);
    expect(linhaSimples(um, CONFIG)).toMatchObject({ quantidade: 4, rir: 1 });
    const falha = supino(iguais(3, { esforco: rir(0) }));
    expect(motivosAvancados(falha, CONFIG)).toEqual([]);
    expect(linhaSimples(falha, CONFIG)).toMatchObject({ rir: 0 });
    expect(linhaSimples(supino(iguais(3)), CONFIG)).toMatchObject({ rir: null });
  });

  it('RIR diferente (uma com e outra sem também conta), RPE e observação da série são Avançado (o Simples não esconde dado)', () => {
    const diferente = iguais(3, { esforco: rir(1) });
    diferente[1] = { ...diferente[1], esforco: rir(0) };
    expect(motivosAvancados(supino(diferente), CONFIG)).toEqual(['RIR diferente por série']);
    expect(linhaSimples(supino(diferente), CONFIG)).toBeNull();
    const umaComOutraSem = iguais(3);
    umaComOutraSem[2] = { ...umaComOutraSem[2], esforco: rir(2) };
    expect(motivosAvancados(supino(umaComOutraSem), CONFIG)).toEqual(['RIR diferente por série']);
    expect(motivosAvancados(supino(iguais(4, { esforco: rpe(8) })), CONFIG)).toEqual(['RPE']);
    expect(motivosAvancados(supino(iguais(4, { alvoExtra: 'devagar' })), CONFIG)).toEqual(['Observação da série']);
    // Observação em branco não conta.
    expect(motivosAvancados(supino(iguais(3, { alvoExtra: '   ' })), CONFIG)).toEqual([]);
    // RIR igual + observação: só a observação pesa.
    expect(motivosAvancados(supino(iguais(2, { esforco: rir(1), alvoExtra: 'nota' })), CONFIG)).toEqual(['Observação da série']);
    // RIR diferente, RPE e observação juntos, nessa ordem.
    const juntos = iguais(3, { esforco: rir(1), alvoExtra: 'nota' });
    juntos[1] = { ...juntos[1], esforco: rir(0) };
    juntos[2] = { ...juntos[2], esforco: rpe(8) };
    expect(motivosAvancados(supino(juntos), CONFIG)).toEqual(['RIR diferente por série', 'RPE', 'Observação da série']);
  });

  it('aquecimento antes da WS: avançado, com o motivo no singular e no plural', () => {
    const um = supino([serie('a', { tipo: 'WARM_UP', carga: null }), ...iguais(3)]);
    expect(motivosAvancados(um, CONFIG)).toEqual(['1 série de aquecimento']);
    expect(linhaSimples(um, CONFIG)).toBeNull();
    const dois = supino([serie('a', { tipo: 'WARM_UP' }), serie('b', { tipo: 'WARM_UP' }), ...iguais(3)]);
    expect(motivosAvancados(dois, CONFIG)).toEqual(['2 séries de aquecimento']);
  });

  it('feeder, back off e top set aparecem pelo nome do tipo da metodologia', () => {
    const ex = supino([serie('f', { tipo: 'FEEDER' }), ...iguais(2), serie('b', { tipo: 'BACK_OFF' }), serie('t', { tipo: 'TOP_SET' })]);
    expect(motivosAvancados(ex, CONFIG)).toEqual(['FS', 'Back off', 'Top set']);
  });

  it('técnica: pelo nome da técnica', () => {
    const ex = supino(iguais(3).map((s, i) => (i === 2 ? { ...s, tecnica: tecnica('REST_PAUSE') } : s)));
    expect(motivosAvancados(ex, CONFIG)).toEqual(['Rest pause']);
  });

  it('carga em %, carga diferente, reps e descanso diferentes', () => {
    expect(motivosAvancados(supino(iguais(3, { carga: carga('PERCENTUAL_WS', 80, 85) })), CONFIG)).toEqual(['Carga em %']);
    const outras = iguais(3);
    outras[1] = { ...outras[1], carga: { modo: 'CARGA_FIXA', percentualMin: null, percentualMax: null, valorKg: 30 } };
    expect(motivosAvancados(supino(outras), CONFIG)).toEqual(['Carga diferente por série']);
    const reps = iguais(3);
    reps[2] = { ...reps[2], repsMin: 6, repsMax: 8 };
    expect(motivosAvancados(supino(reps), CONFIG)).toEqual(['Repetições diferentes por série']);
    const desc = iguais(3);
    desc[0] = { ...desc[0], descansoSegundos: 60 };
    expect(motivosAvancados(supino(desc), CONFIG)).toEqual(['Descanso diferente por série']);
  });

  it('exercício em grupo', () => {
    expect(motivosAvancados(supino(iguais(3), { grupoUid: 'g1' }), CONFIG)).toEqual(['Em grupo (superset, circuito…)']);
  });

  it('agrega vários motivos na ordem: tipo, técnica, carga, repetições, grupo', () => {
    const series = [serie('a', { tipo: 'WARM_UP' }), serie('b', { tecnica: tecnica('DROP_SET'), carga: carga('PERCENTUAL_WS', 70) }), serie('c', { repsMin: 4, repsMax: 5 })];
    expect(motivosAvancados(supino(series, { grupoUid: 'g' }), CONFIG)).toEqual([
      '1 série de aquecimento',
      'Drop-set',
      'Carga em %',
      'Repetições diferentes por série',
      'Em grupo (superset, circuito…)',
    ]);
  });
});

describe('cardio', () => {
  const cardioSerie = (uid: string, c: Serie['cardio']): Serie => ({ ...novaSerieDeCardio(), uid, cardio: c });
  const corrida = (series: Serie[]) => exercicio('c1', { nome: 'Esteira', modalidade: 'CARDIO', series });

  it('só duração (igual) é simples; a linha mostra a duração', () => {
    const ex = corrida([cardioSerie('a', { duracaoMin: 20 }), cardioSerie('b', { duracaoMin: 20, modo: 'CONTINUO' })]);
    expect(linhaSimples(ex, CONFIG)).toEqual({ natureza: 'CARDIO', quantidade: 2, repsTexto: '', descansoSegundos: null, cargaKg: null, rir: null, duracaoMin: 20 });
  });

  it('com distância, ritmo ou intervalos é avançado; duração diferente também', () => {
    const comDistancia = corrida([cardioSerie('a', { duracaoMin: 20, distanciaKm: 3 })]);
    expect(motivosAvancados(comDistancia, CONFIG)).toEqual(['Cardio com distância, ritmo ou intervalos']);
    const intervalado = corrida([cardioSerie('a', { duracaoMin: 20, modo: 'INTERVALADO' })]);
    expect(linhaSimples(intervalado, CONFIG)).toBeNull();
    const diferentes = corrida([cardioSerie('a', { duracaoMin: 20 }), cardioSerie('b', { duracaoMin: 30 })]);
    expect(motivosAvancados(diferentes, CONFIG)).toEqual(['Duração diferente por série']);
  });

  it('aplica quantidade e duração em séries de cardio; a série nova sai da última', () => {
    const ex = corrida([cardioSerie('a', { duracaoMin: 20 })]);
    const novo = aplicar(ex, { ...esperarLinha(ex), quantidade: 3, duracaoMin: 30 });
    expect(novo.series).toHaveLength(3);
    expect(novo.series.map((s) => s.cardio?.duracaoMin)).toEqual([30, 30, 30]);
    expect(novo.series[0].uid).toBe('a');
    expect(novo.series.every((s) => s.tipo === null && s.carga === null)).toBe(true);
    expect('erro' in aplicarLinhaSimples(ex, { ...esperarLinha(ex), duracaoMin: 601 }, CONFIG)).toBe(true);
  });
});

describe('aplicarLinhaSimples', () => {
  it('ida e volta sem mudar nada: séries idênticas e mesmos uids', () => {
    for (const ex of [supino(), supino([]), supino(iguais(2, { carga: { modo: 'CARGA_FIXA', percentualMin: null, percentualMax: null, valorKg: 40 } }))]) {
      const novo = aplicar(ex, esperarLinha(ex));
      expect(novo).toEqual(ex);
      expect(novo.series.map((s) => s.uid)).toEqual(ex.series.map((s) => s.uid));
    }
  });

  it('de 4 para 3 tira do fim; para 6 soma clones da última com uid novo, preservando os 4 primeiros', () => {
    const ex = supino();
    const tres = aplicar(ex, { ...esperarLinha(ex), quantidade: 3 });
    expect(tres.series.map((s) => s.uid)).toEqual(['s1', 's2', 's3']);
    const seis = aplicar(ex, { ...esperarLinha(ex), quantidade: 6 });
    expect(seis.series.slice(0, 4)).toEqual(ex.series);
    const novas = seis.series.slice(4);
    expect(novas).toHaveLength(2);
    expect(new Set(seis.series.map((s) => s.uid)).size).toBe(6);
    for (const n of novas) expect({ ...n, uid: 's4' }).toEqual(ex.series[3]);
  });

  it('sem séries, a série nova nasce da metodologia e a linha vale para todas', () => {
    const r = aplicar(supino([]), { natureza: 'FORCA', quantidade: 3, repsTexto: '10 a 12', descansoSegundos: 60, cargaKg: null, rir: null, duracaoMin: null });
    expect(r.series).toHaveLength(3);
    expect(r.series.every((s) => s.tipo === 'WORKING' && s.repsMin === 10 && s.repsMax === 12 && s.descansoSegundos === 60)).toBe(true);
    expect(r.series[0].carga).toEqual(novaSerie(CONFIG).carga);
    // A metodologia padrão dá RIR 0 à WS; no Simples a série nasce sem ele, senão o exercício já nasceria Avançado.
    expect(novaSerie(CONFIG).esforco).not.toBeNull();
    expect(r.series.every((s) => s.esforco === null)).toBe(true);
    expect(motivosAvancados(r, CONFIG)).toEqual([]);
  });

  it('de 3 para 4 séries a nova clona os outros campos, inclusive o RIR', () => {
    const ex = supino(iguais(3, { esforco: rir(2), carga: { modo: 'CARGA_FIXA', percentualMin: null, percentualMax: null, valorKg: 40 } }));
    const quatro = aplicar(ex, { ...esperarLinha(ex), quantidade: 4 });
    expect(quatro.series).toHaveLength(4);
    expect(quatro.series[3]).toMatchObject({ tipo: 'WORKING', repsMin: 8, repsMax: 10, descansoSegundos: 90, esforco: { rir: 2 }, alvoExtra: null, carga: { modo: 'CARGA_FIXA', valorKg: 40 } });
    expect(motivosAvancados(quatro, CONFIG)).toEqual([]);
    expect(new Set(quatro.series.map((x) => x.uid)).size).toBe(4);
  });

  it('o RIR da linha vale para todas as séries; nulo tira de todas; fora de 0 a 10 dá erro', () => {
    const ex = supino(iguais(3));
    const com = aplicar(ex, { ...esperarLinha(ex), rir: 1 });
    expect(com.series.every((x) => x.esforco?.rir === 1 && x.esforco?.rpe === null)).toBe(true);
    expect(esperarLinha(com).rir).toBe(1);
    const falha = aplicar(com, { ...esperarLinha(com), rir: 0 });
    expect(falha.series.every((x) => x.esforco?.rir === 0)).toBe(true);
    const sem = aplicar(falha, { ...esperarLinha(falha), rir: null });
    expect(sem.series.every((x) => x.esforco === null)).toBe(true);
    expect(aplicar(sem, esperarLinha(sem)).series).toEqual(sem.series);
    for (const rirInvalido of [-1, 11, 1.5]) expect('erro' in aplicarLinhaSimples(ex, { ...esperarLinha(ex), rir: rirInvalido }, CONFIG)).toBe(true);
    // Mudar só repetições e descanso mantém o RIR de todas.
    const outras = aplicar(com, { ...esperarLinha(com), repsTexto: '6 a 8', descansoSegundos: 120 });
    expect(outras.series.every((x) => x.esforco?.rir === 1)).toBe(true);
    // O cardio ignora o RIR.
    const bike = exercicio('b', { modalidade: 'CARDIO', series: [{ ...novaSerieDeCardio(), uid: 'x', cardio: { duracaoMin: 20 } }] });
    expect(aplicar(bike, { ...esperarLinha(bike), rir: 2 }).series[0].esforco).toBeNull();
  });

  it('reps, AMRAP e descanso valem para todas; "Nenhum" volta a nulo; repetições em branco não mudam', () => {
    const ex = supino();
    const a = aplicar(ex, { ...esperarLinha(ex), repsTexto: '15 a 20', descansoSegundos: 45 });
    expect(a.series.every((s) => s.repsMin === 15 && s.repsMax === 20 && s.descansoSegundos === 45)).toBe(true);
    const b = aplicar(a, { ...esperarLinha(a), repsTexto: 'AMRAP', descansoSegundos: null });
    expect(b.series.every((s) => s.amrap === true && s.repsMin === null && s.repsMax === null && s.descansoSegundos === null)).toBe(true);
    const c = aplicar(b, { ...esperarLinha(b), repsTexto: '8-10' });
    expect(c.series.every((s) => s.amrap === null && s.repsMin === 8 && s.repsMax === 10)).toBe(true);
    const porTempo = supino(iguais(2, { repsMin: null, repsMax: null }));
    expect(aplicar(porTempo, { ...esperarLinha(porTempo), quantidade: 3 }).series.every((s) => s.repsMin === null)).toBe(true);
  });

  it('devolve erro para reps inválidas, descanso e quantidade fora da faixa, sem mexer no exercício', () => {
    const ex = supino();
    const base = esperarLinha(ex);
    for (const linha of [{ ...base, repsTexto: '10 a 8' }, { ...base, repsTexto: 'abc' }, { ...base, descansoSegundos: 3601 }, { ...base, descansoSegundos: -1 }, { ...base, quantidade: LIMITE_SERIES + 1 }, { ...base, quantidade: -1 }, { ...base, cargaKg: 0 }, { ...base, cargaKg: 1001 }]) {
      expect('erro' in aplicarLinhaSimples(ex, linha, CONFIG)).toBe(true);
    }
  });

  it('respeita o limite de 30 séries', () => {
    const ex = supino(iguais(29));
    expect(aplicar(ex, { ...esperarLinha(ex), quantidade: LIMITE_SERIES }).series).toHaveLength(LIMITE_SERIES);
    expect('erro' in aplicarLinhaSimples(ex, { ...esperarLinha(ex), quantidade: LIMITE_SERIES + 1 }, CONFIG)).toBe(true);
  });

  it('carga em kg vira carga fixa em todas; limpar volta à padrão só se era fixa', () => {
    const ex = supino();
    const fixa = aplicar(ex, { ...esperarLinha(ex), cargaKg: 22.5 });
    expect(fixa.series.every((s) => s.carga?.modo === 'CARGA_FIXA' && s.carga.valorKg === 22.5)).toBe(true);
    expect(esperarLinha(fixa).cargaKg).toBe(22.5);
    const volta = aplicar(fixa, { ...esperarLinha(fixa), cargaKg: null });
    expect(volta.series.every((s) => s.carga?.modo === 'CARGA_TRABALHO')).toBe(true);
    // carga de trabalho com cargaKg nulo fica como está
    expect(aplicar(ex, esperarLinha(ex)).series[0].carga).toEqual(ex.series[0].carga);
    expect(problemasDaSerie(fixa.series[0], false)).toEqual({});
  });

  it('nunca mexe em tipo nem técnica; RPE e observação da série fazem o exercício nem passar pela linha (Avançado)', () => {
    const ex = supino(iguais(2));
    const novo = aplicar(ex, { ...esperarLinha(ex), quantidade: 4, repsTexto: '6 a 8', descansoSegundos: 120, cargaKg: 50 });
    for (const s of novo.series) expect(s).toMatchObject({ tipo: 'WORKING', esforco: null, alvoExtra: null, tecnica: null });
    const linha = { natureza: 'FORCA' as const, quantidade: 4, repsTexto: '8', descansoSegundos: null, cargaKg: null, rir: null, duracaoMin: null };
    expect('erro' in aplicarLinhaSimples(supino(iguais(2, { esforco: rpe(8) })), linha, CONFIG)).toBe(true);
    expect('erro' in aplicarLinhaSimples(supino(iguais(2, { alvoExtra: 'devagar' })), linha, CONFIG)).toBe(true);
    expect('erro' in aplicarLinhaSimples(supino(iguais(2, { esforco: rir(1) })), linha, CONFIG)).toBe(false);
  });

  it('exercício avançado não é alterado pela linha', () => {
    const ex = supino([serie('a', { tipo: 'WARM_UP' }), ...iguais(2)]);
    expect('erro' in aplicarLinhaSimples(ex, { natureza: 'FORCA', quantidade: 1, repsTexto: '8', descansoSegundos: null, cargaKg: null, rir: null, duracaoMin: null }, CONFIG)).toBe(true);
  });
});

describe('herdarDoDeCima', () => {
  const novo = () => exercicio('novo', { nome: 'Crucifixo', series: [novaSerie(CONFIG)] });

  it('herda quantidade, repetições e descanso do de cima simples, com a carga padrão e sem RIR nem observação, sem tocá-lo', () => {
    const deCima = supino(iguais(4, { carga: { modo: 'CARGA_FIXA', percentualMin: null, percentualMax: null, valorKg: 40 } }));
    const antes = JSON.parse(JSON.stringify(deCima));
    const r = herdarDoDeCima(deCima, novo(), CONFIG);
    expect(deCima).toEqual(antes);
    expect(r.uid).toBe('novo');
    expect(r.nome).toBe('Crucifixo');
    expect(r.series).toHaveLength(4);
    for (const s of r.series) {
      expect(s).toMatchObject({ tipo: 'WORKING', repsMin: 8, repsMax: 10, descansoSegundos: 90, alvoExtra: null, esforco: null });
      expect(s.carga).toEqual(novaSerie(CONFIG).carga);
    }
    expect(r.series.some((s) => deCima.series.some((o) => o.uid === s.uid))).toBe(false);
    expect(new Set(r.series.map((s) => s.uid)).size).toBe(4);
  });

  it('o de cima com RIR (simples) é herdado sem o RIR: o exercício criado no Simples nasce sem RIR', () => {
    const deCima = supino(iguais(3, { esforco: rir(1) }));
    const r = herdarDoDeCima(deCima, novo(), CONFIG);
    expect(r.series).toHaveLength(3);
    for (const x of r.series) expect(x).toMatchObject({ repsMin: 8, repsMax: 10, descansoSegundos: 90, esforco: null, alvoExtra: null });
    expect(deCima.series.every((x) => x.esforco?.rir === 1)).toBe(true);
  });

  it('nunca herda carga, RIR nem observação (do exercício ou da série): só séries, repetições e descanso', () => {
    const deCima = supino(iguais(3, { esforco: rir(2), carga: { modo: 'CARGA_FIXA', percentualMin: null, percentualMax: null, valorKg: 60 }, repsMin: 6, repsMax: 8, descansoSegundos: 120 }), {
      observacao: 'Cotovelos fechados',
    });
    expect(motivosAvancados(deCima, CONFIG)).toEqual([]);
    const r = herdarDoDeCima(deCima, novo(), CONFIG);
    expect(r.observacao).toBeNull();
    expect(r.series).toHaveLength(3);
    for (const s of r.series) {
      expect(s).toMatchObject({ repsMin: 6, repsMax: 8, descansoSegundos: 120, esforco: null, alvoExtra: null });
      expect(s.carga).toEqual(novaSerie(CONFIG).carga);
    }
    expect(linhaSimples(r, CONFIG)).toMatchObject({ cargaKg: null, rir: null });
  });

  const semPendencia = (ex: ExercicioPlano) => {
    expect(ex.series.length).toBeGreaterThan(0);
    expect(motivosAvancados(ex, CONFIG)).toEqual([]);
    expect(validarExercicio(ex, CONFIG).erros).toEqual([]);
  };

  it('força sem base (nulo, vazio, avançado, grupo, cardio): 3 séries de trabalho, 10 a 12, 60 s, sem RIR, sem pendência', () => {
    const n = novo();
    expect(n.series[0].esforco).not.toBeNull();
    const cardio = exercicio('c', { modalidade: 'CARDIO', series: [{ ...novaSerieDeCardio(), cardio: { duracaoMin: 30 } }] });
    const bases = [null, supino([]), supino([serie('a', { tipo: 'WARM_UP' }), ...iguais(2)]), supino(iguais(2, { esforco: rpe(8) })), supino(iguais(2), { grupoUid: 'g' }), cardio];
    for (const base of bases) {
      const r = herdarDoDeCima(base, n, CONFIG);
      expect(r.uid).toBe('novo');
      expect(linhaSimples(r, CONFIG)).toEqual(INICIAL_FORCA);
      expect(r.series.every((s) => s.tipo === 'WORKING' && s.esforco === null && s.alvoExtra === null)).toBe(true);
      semPendencia(r);
    }
  });

  it('cardio sem base (nulo, avançado ou força acima): 1 bloco contínuo de 20 min, sem pendência', () => {
    const n = exercicio('c2', { nome: 'Esteira', modalidade: 'CARDIO', series: [] });
    const intervalado = exercicio('c', { modalidade: 'CARDIO', series: [{ ...novaSerieDeCardio(), cardio: { duracaoMin: 20, modo: 'INTERVALADO' } }] });
    for (const base of [null, supino(), intervalado]) {
      const r = herdarDoDeCima(base, n, CONFIG);
      expect(r.series).toHaveLength(1);
      expect(r.series[0].cardio).toEqual({ duracaoMin: 20, distanciaKm: null, ritmo: null, zona: null, intervalos: null });
      expect(linhaSimples(r, CONFIG)).toMatchObject({ natureza: 'CARDIO', quantidade: 1, duracaoMin: 20 });
      semPendencia(r);
    }
  });

  it('paraOSimples continua tirando RIR e observação da série', () => {
    const n = novo();
    expect(paraOSimples(n).series[0].esforco).toBeNull();
  });

  it('cardio herda de cardio simples (quantidade e duração)', () => {
    const deCima = exercicio('c', { modalidade: 'CARDIO', series: [{ ...novaSerieDeCardio(), uid: 'x', cardio: { duracaoMin: 20 } }, { ...novaSerieDeCardio(), uid: 'y', cardio: { duracaoMin: 20 } }] });
    const r = herdarDoDeCima(deCima, exercicio('c2', { modalidade: 'CARDIO', series: [novaSerieDeCardio()] }), CONFIG);
    expect(r.series.map((s) => s.cardio?.duracaoMin)).toEqual([20, 20]);
    expect(r.series.map((s) => s.uid)).not.toContain('x');
  });
});

describe('carga padrão que não cabe na linha', () => {
  const fixa = (valorKg: number | null): Carga => ({ modo: 'CARGA_FIXA', percentualMin: null, percentualMax: null, valorKg });
  // Metodologia personalizada: a WS nasce em % da WS ou em carga fixa sem valor.
  const comCargaDaWs = (cargaPadrao: Carga) => ({ ...CONFIG, tipos: CONFIG.tipos.map((t) => (t.codigo === 'WORKING' ? { ...t, cargaPadrao } : t)) });
  const configs = [comCargaDaWs({ modo: 'PERCENTUAL_WS', percentualMin: 70, percentualMax: 80 }), comCargaDaWs(fixa(null))];
  const semCargaNemPendencia = (ex: ExercicioPlano, config: typeof CONFIG) => {
    expect(ex.series.length).toBeGreaterThan(0);
    expect(motivosAvancados(ex, config)).toEqual([]);
    expect(validarExercicio(ex, config).erros).toEqual([]);
    expect(ex.series.every((s) => s.carga === null)).toBe(true);
  };

  it('o exercício novo nasce sem carga (sem base e herdando) e limpar a fixa não o deixa Avançado nem "Falta a carga"', () => {
    for (const config of configs) {
      expect(novaSerie(config).carga).not.toBeNull();
      const novo = exercicio('n', { nome: 'Crucifixo', series: [novaSerie(config)] });
      semCargaNemPendencia(herdarDoDeCima(null, novo, config), config);
      semCargaNemPendencia(herdarDoDeCima(supino(iguais(3)), novo, config), config);
      const com40 = supino(iguais(2, { carga: fixa(40) }));
      const limpo = aplicarLinhaSimples(com40, { ...linhaSimples(com40, config)!, cargaKg: null }, config);
      if ('erro' in limpo) throw new Error(limpo.erro);
      semCargaNemPendencia(limpo.exercicio, config);
    }
  });

});

describe('carga fixa sem valor (3.2: o Simples não muda o que o treinador não tocou)', () => {
  const fixa = (valorKg: number | null): Carga => ({ modo: 'CARGA_FIXA', percentualMin: null, percentualMax: null, valorKg });
  const linhaQualquer: LinhaSimples = { natureza: 'FORCA', quantidade: 3, repsTexto: '6 a 8', descansoSegundos: 120, cargaKg: null, rir: null, duracaoMin: null };

  it('é Avançado com o motivo "Falta a carga" (sem linha); a validação continua pedindo o valor e paraOSimples não a toca', () => {
    const semValor = supino(iguais(3, { carga: fixa(null) }));
    expect(motivosAvancados(semValor, CONFIG)).toEqual(['Falta a carga']);
    expect(linhaSimples(semValor, CONFIG)).toBeNull();
    expect(avancadosDoPlano({ sessoes: [sessao('s', [semValor])] }, CONFIG)).toEqual([{ sessaoUid: 's', exercicioUid: 'e1', nome: 'Supino reto', motivos: ['Falta a carga'] }]);
    expect(validarExercicio(semValor, CONFIG).erros.map((p) => p.caminho)).toContain('series[0].carga.valorKg');
    expect(paraOSimples(semValor).series.every((s) => s.carga?.modo === 'CARGA_FIXA' && s.carga.valorKg == null)).toBe(true);
    // Uma só sem valor já basta, mesmo com a fixa com valor nas outras.
    const uma = iguais(3, { carga: fixa(40) });
    uma[1] = { ...uma[1], carga: fixa(null) };
    expect(motivosAvancados(supino(uma), CONFIG)).toEqual(['Carga diferente por série', 'Falta a carga']);
  });

  it('a linha não serve de base ao exercício novo (pula para o simples acima)', () => {
    const semValor = exercicio('sv', { series: iguais(2, { carga: fixa(null) }) });
    expect(deOndeHerdar([supino(iguais(4)), semValor], exercicio('n'), CONFIG)?.uid).toBe('e1');
  });

  // Escolha: chamada por engano, devolve `{erro}` como qualquer avançado (a UI não chama); a função é pura, então o
  // exercício e a carga ficam intactos.
  it('aplicarLinhaSimples recusa e não mexe no exercício', () => {
    const semValor = supino(iguais(3, { carga: fixa(null) }));
    const antes = JSON.parse(JSON.stringify(semValor));
    for (const linha of [linhaQualquer, { ...linhaQualquer, cargaKg: 20 }]) expect('erro' in aplicarLinhaSimples(semValor, linha, CONFIG)).toBe(true);
    expect(semValor).toEqual(antes);
  });

  it('a fixa com valor continua simples e é preservada ao mudar repetições, descanso, RIR e séries', () => {
    const com40 = supino(iguais(3, { carga: fixa(40) }));
    expect(motivosAvancados(com40, CONFIG)).toEqual([]);
    const mudado = aplicar(com40, { ...esperarLinha(com40), repsTexto: '6 a 8', descansoSegundos: 120, rir: 2, quantidade: 5 });
    expect(mudado.series).toHaveLength(5);
    expect(mudado.series.every((s) => s.carga?.modo === 'CARGA_FIXA' && s.carga.valorKg === 40)).toBe(true);
    expect(aplicar(mudado, { ...esperarLinha(mudado), quantidade: 2 }).series.every((s) => s.carga?.valorKg === 40)).toBe(true);
  });

  it('"Carga (opcional)" segue igual: 20 kg vira fixa em todas (sobre a de 40 também); nulo volta à padrão', () => {
    const ex = supino(iguais(3));
    const vinte = aplicar(ex, { ...esperarLinha(ex), cargaKg: 20 });
    expect(vinte.series.every((s) => s.carga?.modo === 'CARGA_FIXA' && s.carga.valorKg === 20)).toBe(true);
    const de40 = supino(iguais(2, { carga: fixa(40) }));
    expect(aplicar(de40, { ...esperarLinha(de40), cargaKg: 20 }).series.every((s) => s.carga?.valorKg === 20)).toBe(true);
    const limpo = aplicar(vinte, { ...esperarLinha(vinte), cargaKg: null });
    expect(limpo.series.every((s) => s.carga?.modo === 'CARGA_TRABALHO')).toBe(true);
    expect(validarExercicio(limpo, CONFIG).erros).toEqual([]);
  });
});

describe('deOndeHerdar', () => {
  const forca = (uid: string, n: number, extra: Partial<ExercicioPlano> = {}) => exercicio(uid, { nome: uid, series: iguais(n), ...extra });
  const cardio = (uid: string, min: number) => exercicio(uid, { modalidade: 'CARDIO', series: [{ ...novaSerieDeCardio(), uid: `${uid}-1`, cardio: { duracaoMin: min } }] });
  const novoForca = exercicio('nf', { nome: 'Crucifixo' });
  const novoCardio = exercicio('nc', { modalidade: 'CARDIO' });

  it('procura para cima o simples do mesmo tipo, pulando avançados, grupos e o outro tipo', () => {
    const avancado = exercicio('av', { series: [serie('w', { tipo: 'WARM_UP' }), ...iguais(2)] });
    const acima = [forca('f1', 2), cardio('c1', 25), forca('g1', 4, { grupoUid: 'g' }), forca('g2', 4, { grupoUid: 'g' }), avancado, cardio('c2', 15)];
    const antes = JSON.parse(JSON.stringify(acima));
    expect(deOndeHerdar(acima, novoForca, CONFIG)?.uid).toBe('f1');
    expect(deOndeHerdar(acima, novoCardio, CONFIG)?.uid).toBe('c2');
    expect(deOndeHerdar(acima.slice(0, 5), novoCardio, CONFIG)?.uid).toBe('c1');
    // Nada muda na lista nem no grupo.
    expect(acima).toEqual(antes);
  });

  it('sem um do mesmo tipo acima: nulo, e o novo nasce com os valores iniciais', () => {
    expect(deOndeHerdar([], novoForca, CONFIG)).toBeNull();
    expect(deOndeHerdar([cardio('c1', 25), forca('g1', 4, { grupoUid: 'g' })], novoForca, CONFIG)).toBeNull();
    expect(deOndeHerdar([forca('f1', 3)], novoCardio, CONFIG)).toBeNull();
    expect(linhaSimples(herdarDoDeCima(deOndeHerdar([cardio('c1', 25)], novoForca, CONFIG), novoForca, CONFIG), CONFIG)).toEqual(INICIAL_FORCA);
  });

  it('cardio herda a duração do cardio simples acima, nunca de força', () => {
    const acima = [cardio('c1', 35), forca('f1', 3)];
    const r = herdarDoDeCima(deOndeHerdar(acima, novoCardio, CONFIG), novoCardio, CONFIG);
    expect(r.series.map((s) => s.cardio?.duracaoMin)).toEqual([35]);
    const f = herdarDoDeCima(deOndeHerdar(acima, novoForca, CONFIG), novoForca, CONFIG);
    expect(linhaSimples(f, CONFIG)).toMatchObject({ quantidade: 3, repsTexto: '8 a 10', descansoSegundos: 90 });
  });
});

describe('avancadosDoPlano e textoDoAvisoDeVoltar', () => {
  const conteudo = (): ConteudoTreino => ({
    objetivo: null,
    orientacoes: null,
    sessoes: [
      sessao('s1', [
        supino([serie('a', { tipo: 'WARM_UP', repsMin: 8, repsMax: 10, descansoSegundos: 90 }), ...iguais(2).map((x, i) => (i ? { ...x, tecnica: tecnica('REST_PAUSE') } : x))]),
        exercicio('e2', { nome: 'Remada', series: iguais(3) }),
      ]),
      sessao('s2', [exercicio('e3', { nome: '  ', series: iguais(2, { carga: carga('PERCENTUAL_WS', 80) }) })]),
    ],
  });

  it('lista só os avançados, com sessão, exercício e motivos', () => {
    const lista = avancadosDoPlano(conteudo(), CONFIG);
    expect(lista).toEqual([
      { sessaoUid: 's1', exercicioUid: 'e1', nome: 'Supino reto', motivos: ['1 série de aquecimento', 'Rest pause'] },
      { sessaoUid: 's2', exercicioUid: 'e3', nome: '  ', motivos: ['Carga em %'] },
    ]);
    expect(textoDoAvisoDeVoltar(lista)).toEqual(['Supino reto: 1 série de aquecimento, Rest pause', 'Exercício sem nome: Carga em %']);
  });

  it('plano todo simples não gera aviso', () => {
    expect(avancadosDoPlano({ sessoes: [sessao('s', [supino()])] }, CONFIG)).toEqual([]);
  });
});

describe('sessaoPreenchidaCom', () => {
  it('copia exercícios e grupos com uids novos, remapeia o grupo e mantém uid, nome e dia do destino', () => {
    const origem = sessao('o', [exercicio('e1', { grupoUid: 'g1', series: iguais(2) }), exercicio('e2')], [{ uid: 'g1', tecnica: 'SUPERSET', descansoAposSegundos: 60, voltas: null }], { nome: 'Peito' });
    const destino = sessao('d', [], [], { nome: 'Segunda', diaSemana: 1 });
    const r = sessaoPreenchidaCom(destino, origem);
    expect(r.uid).toBe('d');
    expect(r.nome).toBe('Segunda');
    expect(r.exercicios).toHaveLength(2);
    expect(r.exercicios[0].uid).not.toBe('e1');
    expect(r.exercicios[0].series.map((x) => x.uid)).not.toContain('s1');
    expect(r.grupos).toHaveLength(1);
    expect(r.grupos[0].uid).not.toBe('g1');
    expect(r.exercicios[0].grupoUid).toBe(r.grupos[0].uid);
    expect(origem.exercicios[0].uid).toBe('e1');
  });
});
