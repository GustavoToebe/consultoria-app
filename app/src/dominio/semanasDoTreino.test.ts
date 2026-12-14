import type { ConteudoTreino, ExercicioPlano, Sessao } from '../api/tipos';
import { normalizarTreino } from './editorTreino';
import {
  comSemana, daSemana, MAXIMO_DE_SEMANAS, mapearSessoes, quantasSemanas, removerSemana, semanaDoCaminho, semanaDoUid,
  semanaSugerida, todasAsSessoes,
} from './semanasDoTreino';
import { adicionarSemana } from './adicionarSemana';

// O uid novo sai do expo-crypto, que no Jest não gera nada: contador no lugar.
jest.mock('./uid', () => {
  let n = 0;
  return { ...jest.requireActual('./uid'), novoUid: () => `novo-${++n}` };
});

const exercicio = (uid: string): ExercicioPlano => ({
  uid, exercicioId: null, nome: `Exercício ${uid}`, modalidade: 'LIVRE', videoUrl: null, observacao: null, progressao: false, unidade: 'kg',
  series: [{ uid: `${uid}-s`, tipo: 'WORKING', repsMin: 6, repsMax: 8 } as never],
});
const sessao = (uid: string, diaSemana: number | null = 1): Sessao => ({
  uid, nome: `Sessão ${uid}`, diaSemana, tipo: 'TREINO', frequenciaSemanal: null, observacao: null, cardio: null, grupos: [{ uid: `${uid}-g`, tecnica: 'SUPERSET' } as never],
  exercicios: [{ ...exercicio(`${uid}-e`), grupoUid: `${uid}-g` }],
});
const simples = (): ConteudoTreino => ({ objetivo: 'Objetivo fictício', orientacoes: null, sessoes: [sessao('a'), sessao('b', 3)] });

const uidsDe = (c: ConteudoTreino) => todasAsSessoes(c).flatMap((s) => [s.uid, ...s.grupos.map((g) => g.uid), ...s.exercicios.flatMap((e) => [e.uid, ...e.series.map((x) => x.uid)])]);

describe('semanasDoTreino', () => {
  test('sem semanas: a vista é o próprio conteúdo e todas as sessões são as da raiz', () => {
    const c = simples();
    expect(quantasSemanas(c)).toBe(1);
    expect(daSemana(c, 0)).toBe(c);
    expect(todasAsSessoes(c).map((s) => s.uid)).toEqual(['a', 'b']);
    const vista = { ...c, objetivo: 'Outro' };
    expect(comSemana(c, 0, vista)).toBe(vista);
  });

  test('"+ Adicionar semana" vira Semana 1 e clona a aberta com uids novos e grupos remapeados', () => {
    const duas = adicionarSemana(simples(), 0);
    expect(duas.sessoes).toEqual([]);
    expect(duas.semanas).toHaveLength(2);
    expect(duas.semanas![0].sessoes.map((s) => s.uid)).toEqual(['a', 'b']);
    const copia = duas.semanas![1].sessoes;
    expect(copia.map((s) => s.nome)).toEqual(['Sessão a', 'Sessão b']);
    expect(new Set(uidsDe(duas)).size).toBe(uidsDe(duas).length);
    expect(copia[0].exercicios[0].grupoUid).toBe(copia[0].grupos[0].uid);
    // A terceira copia a semana aberta (a 2), não a 1.
    const editada = comSemana(duas, 1, { ...daSemana(duas, 1), sessoes: [copia[0]] });
    expect(adicionarSemana(editada, 1).semanas![2].sessoes).toHaveLength(1);
  });

  test('até 8 semanas', () => {
    let c = simples();
    for (let i = 0; i < 10; i++) c = adicionarSemana(c, 0);
    expect(c.semanas).toHaveLength(MAXIMO_DE_SEMANAS);
  });

  test('vista de uma semana e gravação de volta mexem só nela', () => {
    const duas = adicionarSemana(simples(), 0);
    const vista = daSemana(duas, 1);
    expect(vista.semanas).toBeUndefined();
    expect(vista.sessoes).toBe(duas.semanas![1].sessoes);
    const gravada = comSemana(duas, 1, { ...vista, objetivo: 'Novo', sessoes: vista.sessoes.slice(0, 1) });
    expect(gravada.objetivo).toBe('Novo');
    expect(gravada.sessoes).toEqual([]);
    expect(gravada.semanas![0]).toBe(duas.semanas![0]);
    expect(gravada.semanas![1].sessoes).toHaveLength(1);
    // Semana fora da faixa (desfazer tirou semanas): vale a última.
    expect(daSemana(duas, 5).sessoes).toBe(duas.semanas![1].sessoes);
  });

  test('remover semana: sobrando uma, as sessões voltam à raiz', () => {
    const tres = adicionarSemana(adicionarSemana(simples(), 0), 0);
    const duas = removerSemana(tres, 1);
    expect(duas.semanas).toHaveLength(2);
    const uma = removerSemana(duas, 0);
    expect(uma.semanas).toBeUndefined();
    expect(uma.sessoes).toBe(duas.semanas![1].sessoes);
  });

  test('mapearSessoes passa por todas as semanas', () => {
    const duas = adicionarSemana(simples(), 0);
    const renomeado = mapearSessoes(duas, (s) => ({ ...s, nome: 'X' }));
    expect(todasAsSessoes(renomeado).every((s) => s.nome === 'X')).toBe(true);
    expect(renomeado.semanas).toHaveLength(2);
  });

  test('semana do caminho e do uid', () => {
    expect(semanaDoCaminho('semanas[2].sessoes[0].exercicios[1].nome')).toBe(2);
    expect(semanaDoCaminho('sessoes[0].nome')).toBeNull();
    const duas = adicionarSemana(simples(), 0);
    const serie = duas.semanas![1].sessoes[1].exercicios[0].series[0].uid;
    expect(semanaDoUid(duas, [serie])).toBe(1);
    expect(semanaDoUid(duas, ['a'])).toBe(0);
    expect(semanaDoUid(simples(), ['a'])).toBeNull();
  });

  test('semana sugerida pela data do início: blocos de 7 dias, recomeçando depois da última', () => {
    expect(semanaSugerida(1, '2026-12-01', '2026-12-20')).toBe(0);
    expect(semanaSugerida(4, null, '2026-12-20')).toBe(0);
    expect(semanaSugerida(4, '2026-12-10', '2026-12-01')).toBe(0);
    expect(semanaSugerida(4, '2026-12-01', '2026-12-07')).toBe(0);
    expect(semanaSugerida(4, '2026-12-01', '2026-12-08')).toBe(1);
    expect(semanaSugerida(4, '2026-12-01', '2026-12-29')).toBe(0);
    expect(semanaSugerida(2, '2026-12-01', '2026-12-15')).toBe(0);
    // Atravessa a mudança de mês e de ano.
    expect(semanaSugerida(8, '2026-12-28', '2027-01-04')).toBe(1);
  });

  test('normalizarTreino guarda as semanas (sem elas, sem a chave)', () => {
    const duas = adicionarSemana(simples(), 0);
    expect(normalizarTreino(JSON.parse(JSON.stringify(duas))).semanas).toHaveLength(2);
    expect('semanas' in normalizarTreino(simples())).toBe(false);
  });
});
