import type { Cardio } from '../../api/tipos';
import { lerCampos } from '../../dominio/registroDeCardio';
import type { CardioEmAndamento, RegistroCardioLocal } from '../../offline/repositorioLocal';
import { alvoDoAndamento, alvoDoRegistro, chegouAoFim, linhaDoCardio, pedidoDosCampos, tempoDoCardio } from './alvoDoCardio';

const TIROS: Cardio = { intervalos: { trabalhoSeg: 30, descansoSeg: 30, voltas: 10 } };
const doPlano = { planoVersaoId: 'v1', sessaoUid: 's', exercicioUid: 'e', serieUid: 'b' };
const andamento = (extra: Partial<CardioEmAndamento> = {}): CardioEmAndamento => ({ data: '2026-10-19', tipo: 'ESTEIRA', timer: { inicioEm: 0, pausadoEm: null }, ...extra });
const registro = (extra: Partial<RegistroCardioLocal> = {}): RegistroCardioLocal => ({
  id: 'c1', data: '2026-10-19', tipo: 'ESTEIRA', planoVersaoId: null, sessaoUid: null, exercicioUid: null, serieUid: null, exercicioId: null, duracaoSeg: 2400, distanciaM: 5200,
  inclinacao: null, nivel: null, andares: null, esforco: 6, removido: false, alteradoEm: '2026-10-19T12:00:00.000Z', situacao: 'ENVIADO', motivo: null, ...extra,
});

describe('alvoDoCardio', () => {
  it('mostra horas a partir de 60 minutos', () => {
    expect([tempoDoCardio(0), tempoDoCardio(2400), tempoDoCardio(3599), tempoDoCardio(3905)]).toEqual(['0:00', '40:00', '59:59', '1:05:05']);
  });

  it('a linha só traz o que foi registrado', () => {
    expect(linhaDoCardio(registro())).toBe('40:00 · 5,2\u00a0km · 7:42\u00a0min/km · Esforço\u00a06');
    expect(linhaDoCardio(registro({ distanciaM: null, esforco: null }))).toBe('40:00');
  });

  it('o resumo do cronômetro volta inteiro pelo campo, também acima de 1 h', () => {
    const alvo = alvoDoAndamento(andamento({ timer: { inicioEm: 0, pausadoEm: 3_905_000 } }), 9_000_000);
    expect(alvo).toMatchObject({ data: '2026-10-19', dataEditavel: false, doCronometro: true, vinculo: null });
    expect(lerCampos('ESTEIRA', alvo.textos).valores?.duracaoSeg).toBe(3905);
  });

  it('o intervalado termina na soma das fases, sem o que foi pulado; o contínuo não termina sozinho', () => {
    const tiros = andamento({ cardio: TIROS, timer: { inicioEm: 0, pausadoEm: null, puladoMs: 20_000 } });
    expect(chegouAoFim(tiros, 500_000)).toBe(false);
    expect(chegouAoFim(tiros, 9_000_000)).toBe(true);
    expect(alvoDoAndamento(tiros, 9_000_000).textos.duracao).toBe('9:10');
    expect(chegouAoFim(andamento(), 9_000_000)).toBe(false);
  });

  it('corrigir: a data do plano fica travada e a do avulso, não', () => {
    expect(alvoDoRegistro(registro()).dataEditavel).toBe(true);
    expect(alvoDoRegistro(registro(doPlano))).toMatchObject({ dataEditavel: false, vinculo: { serieUid: 'b' } });
  });

  it('o pedido vira sugestão na unidade do tipo', () => {
    expect(pedidoDosCampos({ duracaoMin: 40, distanciaKm: 5 }, 'ESTEIRA')).toEqual({ duracao: { texto: '40 min', campo: '40:00' }, distancia: { texto: '5 km', campo: '5' } });
    expect(pedidoDosCampos({ duracaoMin: null, distanciaKm: 2 }, 'REMO')).toEqual({ distancia: { texto: '2000 m', campo: '2000' } });
    expect(pedidoDosCampos(null, 'ESTEIRA')).toEqual({});
  });
});
