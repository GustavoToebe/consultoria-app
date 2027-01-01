import { carga, serie as serieDeTeste } from './exemplosDeTreino.apoioTeste';
import { tecnicaVazia } from './editorTreino';
import type { Serie } from '../api/tipos';
import { mesmaPrescricao, repeticaoDaAnterior, repeticaoDaUltimaVez, usarNasProximas } from './repetirSerie';

const ws: Serie = serieDeTeste('a', { tipo: 'WORKING', repsMin: 6, repsMax: 8, carga: carga('CARGA_TRABALHO'), descansoSegundos: 90 });
const fs = (percentualMin: number): Serie => ({ ...ws, uid: `f${percentualMin}`, tipo: 'FEEDER', repsMin: 3, repsMax: 3, carga: carga('PERCENTUAL_WS', percentualMin) });

describe('repetir a série anterior', () => {
  it('só entre séries com a mesma prescrição', () => {
    expect(mesmaPrescricao(ws, { ...ws, uid: 'b' })).toBe(true);
    expect(mesmaPrescricao(fs(50), fs(70))).toBe(false);
    expect(mesmaPrescricao(fs(85), ws)).toBe(false);
    expect(mesmaPrescricao(ws, { ...ws, tecnica: { ...tecnicaVazia('CLUSTER'), blocos: [4, 4, 4], pausaSegundos: 20 } })).toBe(false);
  });

  it('carga, esforço, AMRAP, cardio e alvo extra também contam', () => {
    expect(mesmaPrescricao(ws, { ...ws, uid: 'b', esforco: { rir: 1, rpe: null } })).toBe(false);
    expect(mesmaPrescricao(ws, { ...ws, uid: 'b', amrap: true })).toBe(false);
    expect(mesmaPrescricao(ws, { ...ws, uid: 'b', alvoExtra: 'Sem pausa' })).toBe(false);
    expect(mesmaPrescricao(ws, { ...ws, uid: 'b', cardio: { duracaoMin: 10 } })).toBe(false);
  });

  it('carga nula, ausente e NENHUMA vazia são a mesma coisa; campo nulo é igual a ausente', () => {
    const semCarga = { ...ws, carga: null };
    expect(mesmaPrescricao(semCarga, { ...ws, carga: carga('NENHUMA') })).toBe(true);
    expect(mesmaPrescricao(semCarga, { ...semCarga, uid: 'z', esforco: null, tecnica: null })).toBe(true);
  });

  it('back off com o mesmo percentual é a mesma prescrição; com outro, não', () => {
    const b = (uid: string, pct: number): Serie => ({ ...ws, uid, tipo: 'BACK_OFF', carga: carga('PERCENTUAL_WS', pct, null) });
    expect(mesmaPrescricao(b('x', 85), b('y', 85))).toBe(true);
    expect(mesmaPrescricao(b('x', 85), b('y', 80))).toBe(false);
  });

  it('mostra os valores no rótulo e some sem nada registrado', () => {
    expect(repeticaoDaAnterior(ws, { ...ws, uid: 'b' }, { carga: 40, repeticoes: 6 }, false)).toEqual({ carga: 40, repeticoes: 6, placas: null, pesoDaPlacaKg: null, cargaExtra: null, montagem: null, rotulo: 'Repetir 40 kg × 6' });
    expect(repeticaoDaAnterior(ws, { ...ws, uid: 'b' }, { carga: 42.5, repeticoes: null }, false)?.rotulo).toBe('Repetir 42,5 kg');
    expect(repeticaoDaAnterior(ws, { ...ws, uid: 'b' }, { carga: 40, repeticoes: 12 }, true)).toEqual({ carga: null, repeticoes: 12, placas: null, pesoDaPlacaKg: null, cargaExtra: null, montagem: null, rotulo: 'Repetir 12 reps' });
    expect(repeticaoDaAnterior(ws, { ...ws, uid: 'b' }, { carga: null, repeticoes: null }, false)).toBeNull();
    expect(repeticaoDaAnterior(fs(85), ws, { carga: 40, repeticoes: 3 }, false)).toBeNull();
    expect(repeticaoDaAnterior(undefined, ws, { carga: 40, repeticoes: 3 }, false)).toBeNull();
  });

  it('em placas repete as placas e o peso da anterior; com o exercício em kg, só os kg', () => {
    const anterior = { carga: 37.5, repeticoes: 8, placas: 5, pesoDaPlacaKg: 7.5 };
    expect(repeticaoDaAnterior(ws, { ...ws, uid: 'b' }, anterior, false, 'kg', true))
      .toEqual({ carga: 37.5, repeticoes: 8, placas: 5, pesoDaPlacaKg: 7.5, cargaExtra: null, montagem: null, rotulo: 'Repetir 5 placas × 8' });
    expect(repeticaoDaAnterior(ws, { ...ws, uid: 'b' }, anterior, false, 'kg', false))
      .toEqual({ carga: 37.5, repeticoes: 8, placas: null, pesoDaPlacaKg: null, cargaExtra: null, montagem: null, rotulo: 'Repetir 37,5 kg × 8' });
    // Anterior em kg com o exercício já em placas: repete os kg (a série guarda o que foi).
    expect(repeticaoDaAnterior(ws, { ...ws, uid: 'b' }, { carga: 40, repeticoes: 6 }, false, 'kg', true)?.placas).toBeNull();
  });
});

describe('repetir a última vez no aquecimento e no feeder (só preenche)', () => {
  const ultima = { tipo: 'FEEDER', ordem: 1, carga: 60, repeticoes: 3, etapas: null };
  const nada = { placas: null, pesoDaPlacaKg: null, cargaExtra: null, montagem: null };
  it('em kg leva a carga e as repetições; sem carga, só as repetições', () => {
    expect(repeticaoDaUltimaVez(ultima, false, null)).toEqual({ carga: 60, repeticoes: 3, ...nada });
    expect(repeticaoDaUltimaVez(ultima, true, null)).toEqual({ carga: null, repeticoes: 3, ...nada });
    expect(repeticaoDaUltimaVez(null, false, null)).toBeNull();
  });
  it('em placas, só quando a carga fecha num número inteiro de placas', () => {
    expect(repeticaoDaUltimaVez(ultima, false, 5)).toEqual({ carga: 60, repeticoes: 3, ...nada, placas: 12, pesoDaPlacaKg: 5 });
    expect(repeticaoDaUltimaVez(ultima, false, 7)).toBeNull();
  });
});

describe('repetir a última vez em placas com carga extra', () => {
  const cargaExtra = { base: { valor: 30, unidade: 'kg' as const }, adicional: { valor: 5, unidade: 'kg' as const } };
  it('as placas são a base; o adicional vai junto, sem virar placa', () => {
    const r = repeticaoDaUltimaVez({ carga: 35, repeticoes: 6, cargaExtra } as never, false, 5);
    expect([r?.placas, r?.carga, r?.cargaExtra]).toEqual([6, 35, cargaExtra]);
  });
});

describe('repetir com carga extra', () => {
  const extra = { base: { valor: 230, unidade: 'lb' as const }, adicional: { valor: 2.5, unidade: 'kg' as const } };
  it('repete a montagem e mostra como foi digitada', () => {
    const r = repeticaoDaAnterior(ws, { ...ws, uid: 'b' }, { carga: 106.83, repeticoes: 6, cargaExtra: extra }, false);
    expect(r).toEqual({ carga: 106.83, repeticoes: 6, placas: null, pesoDaPlacaKg: null, cargaExtra: extra, montagem: null, rotulo: 'Repetir 230 lb + 2,5 kg × 6' });
  });
  it('soma que não bate com a carga fica só a carga', () => {
    expect(repeticaoDaAnterior(ws, { ...ws, uid: 'b' }, { carga: 100, repeticoes: 6, cargaExtra: extra }, false)?.cargaExtra).toBeNull();
  });
});

describe('Usar nas próximas', () => {
  const series = [ws, { ...ws, uid: 'b' }, { ...ws, uid: 'c' }, fs(50), { ...ws, uid: 'd' }];
  const origem = { carga: 40, repeticoes: 8 };
  const pedir = (i: number, valoresDe: Record<string, { carga: number | null; repeticoes: number | null; repetido?: boolean }> = {}, feita = ['x'], de = origem) =>
    usarNasProximas(series, i, de, { valoresDe: (uid) => valoresDe[uid], recebe: (s) => !feita.includes(s.uid), semCarga: false });
  const destinos = (r: ReturnType<typeof usarNasProximas>) => r.map((x) => [x.serie.uid, x.repeticao.carga, x.repeticao.repeticoes]);

  it('só as seguintes com a mesma prescrição, e o número de cada série', () => {
    expect(destinos(pedir(0))).toEqual([['b', 40, 8], ['c', 40, 8], ['d', 40, 8]]);
    expect(pedir(0).map((x) => x.numero)).toEqual([2, 3, 5]);
    expect(destinos(pedir(2))).toEqual([['d', 40, 8]]);
    expect(destinos(pedir(4))).toEqual([]);
  });

  it('não passa por cima do que o aluno digitou nem da feita; a cópia anterior se atualiza', () => {
    expect(destinos(pedir(0, { b: { carga: 30, repeticoes: null }, c: { carga: 35, repeticoes: 8, repetido: true } }, ['d']))).toEqual([['c', 40, 8]]);
    // Já igual: nada a fazer.
    expect(destinos(pedir(0, { b: { carga: 40, repeticoes: 8, repetido: true } }, ['c', 'd']))).toEqual([]);
  });

  it('sem nada digitado não copia; só o peso copia só o peso', () => {
    expect(pedir(0, {}, [], { carga: null as unknown as number, repeticoes: null as unknown as number })).toEqual([]);
    expect(destinos(pedir(2, {}, [], { carga: 40, repeticoes: null as unknown as number }))).toEqual([['d', 40, null]]);
  });
});
