import type { RegistroLocal } from '../offline/repositorioLocal';
import { datasFuturasComRegistro, registrosParaMoverParaHoje } from './moverTreinoParaHoje';

const HOJE = '2026-12-17';
const FUTURA = '2026-12-22';
const reg = (serieUid: string, data: string, extra: Partial<RegistroLocal> = {}): RegistroLocal => ({
  id: `r-${serieUid}-${data}`, planoVersaoId: 'v1', sessaoUid: 's1', exercicioUid: 'e1', serieUid, exercicioId: 'x', trabalho: true, data,
  carga: 50, repeticoes: 8, concluida: true, observacao: null, etapas: null, referenciaCarga: null, referenciaOrigem: null,
  placas: 10, pesoDaPlacaKg: 5, alteradoEm: '2026-12-17T10:00:00.000Z', situacao: 'LOCAL', motivo: null, ...extra,
});
const treino = { planoVersaoId: 'v1', sessaoUid: 's1', data: FUTURA };

describe('registrosParaMoverParaHoje', () => {
  it('leva cada série feita para hoje com os mesmos valores (placas incluídas) e desmarca a data futura', () => {
    const r = registrosParaMoverParaHoje([reg('a', FUTURA), reg('b', FUTURA, { alteradoEm: '2026-12-17T09:00:00.000Z' }), reg('c', FUTURA, { concluida: false })], treino, HOJE);
    expect(r.novos.map((n) => [n.serieUid, n.data, n.carga, n.placas, n.concluida])).toEqual([['a', HOJE, 50, 10, true], ['b', HOJE, 50, 10, true]]);
    expect(r.desmarcar.map((d) => [d.serieUid, d.data, d.concluida])).toEqual([['a', FUTURA, false], ['b', FUTURA, false]]);
    expect(r.inicioEm).toBe('2026-12-17T09:00:00.000Z');
  });

  it('série que já está feita hoje não é sobrescrita, mas sai da data futura', () => {
    const r = registrosParaMoverParaHoje([reg('a', FUTURA), reg('a', HOJE, { carga: 60 })], treino, HOJE);
    expect(r.novos).toEqual([]);
    expect(r.desmarcar.map((d) => d.serieUid)).toEqual(['a']);
  });

  it('não mexe em outra divisão nem em outra data', () => {
    const r = registrosParaMoverParaHoje([reg('a', FUTURA, { sessaoUid: 's2' }), reg('b', '2026-12-23')], treino, HOJE);
    expect(r.novos).toEqual([]);
    expect(r.desmarcar).toEqual([]);
  });
});

it('datasFuturasComRegistro: só da divisão, só depois de hoje, da mais próxima', () => {
  const rs = [reg('a', '2026-12-24'), reg('b', FUTURA), reg('c', HOJE), reg('d', FUTURA, { sessaoUid: 's2' }), reg('e', '2026-12-30', { concluida: false })];
  expect(datasFuturasComRegistro(rs, 'v1', 's1', HOJE)).toEqual([FUTURA, '2026-12-24']);
});
