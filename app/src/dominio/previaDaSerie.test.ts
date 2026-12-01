import type { Serie } from '../api/tipos';
import { CONFIGURACAO_PADRAO } from './metodologiaPadrao';
import { wsDeReferenciaKg } from './previaDaSerie';

const ws = (uid: string, parte: Partial<Serie> = {}): Serie => ({
  uid, tipo: 'WORKING', repsMin: 6, repsMax: 8, amrap: null, carga: { modo: 'CARGA_TRABALHO' },
  esforco: null, descansoSegundos: 60, tecnica: null, cardio: null, alvoExtra: null, ...parte,
});

describe('wsDeReferenciaKg', () => {
  test('a carga fixa da série de trabalho', () => {
    const series = [ws('fs', { tipo: 'FEEDER', carga: { modo: 'CARGA_FIXA', valorKg: 40 } }), ws('w', { carga: { modo: 'CARGA_FIXA', valorKg: 90 } })];
    expect(wsDeReferenciaKg(series, CONFIGURACAO_PADRAO)).toBe(90);
  });
  test('sem WS fixa: null', () => {
    expect(wsDeReferenciaKg([ws('w')], CONFIGURACAO_PADRAO)).toBeNull();
    expect(wsDeReferenciaKg([ws('w', { carga: { modo: 'CARGA_FIXA', valorKg: null } })], CONFIGURACAO_PADRAO)).toBeNull();
    expect(wsDeReferenciaKg([ws('fs', { tipo: 'FEEDER', carga: { modo: 'CARGA_FIXA', valorKg: 40 } })], CONFIGURACAO_PADRAO)).toBeNull();
    expect(wsDeReferenciaKg([], CONFIGURACAO_PADRAO)).toBeNull();
  });
});
