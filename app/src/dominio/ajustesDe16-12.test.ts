import type { Configuracao, Serie } from '../api/tipos';
import { avisoDeRepeticoes } from './avisoDeRepeticoes';
import { avaliarProgressaoDaWs, calcularProgressaoDeTrabalho } from './cargas';
import { ehSerieSomenteGuia } from './metodologia';
import { exercicioConcluido } from './semana';
import { ESQUECIDO_APOS_MS, treinoEsquecido, treinoIniciado } from './treinoEmAndamento';

const ws = (parcial: Partial<Serie> = {}): Serie => ({ uid: 'ws', tipo: 'WS', repsMin: 6, repsMax: 8, carga: { modo: 'CARGA_TRABALHO' }, ...parcial }) as unknown as Serie;
const feeder = (uid = 'f'): Serie => ({ uid, tipo: 'FEEDER', repsMin: 3, repsMax: 3, carga: { modo: 'PERCENTUAL_WS' } }) as unknown as Serie;
const metodologia = (extra: Partial<Configuracao> = {}, somenteGuia?: boolean | null): Configuracao => ({
  tipos: [
    { codigo: 'WS', nome: 'WS', papel: 'TRABALHO', somenteGuia: null },
    { codigo: 'FEEDER', nome: 'Feeder', papel: 'PREPARACAO', somenteGuia },
    { codigo: 'AQ', nome: 'Aquecimento', papel: 'AQUECIMENTO' },
  ],
  tecnicas: [], combinacoes: [], arredondamentoKg: 2.5, instrucoesTreino: null, rodapePdf: null, ...extra,
}) as unknown as Configuracao;

describe('avaliarProgressaoDaWs', () => {
  const ultima = { carga: 40 };
  it('ATINGIR_TOPO sobe no topo; ULTRAPASSAR_FAIXA so acima', () => {
    expect(avaliarProgressaoDaWs({ serie: ws(), carga: 40, repeticoes: 8, ultima, regra: 'ATINGIR_TOPO' })).toBe(true);
    expect(avaliarProgressaoDaWs({ serie: ws(), carga: 40, repeticoes: 8, ultima })).toBe(true);
    expect(avaliarProgressaoDaWs({ serie: ws(), carga: 40, repeticoes: 8, ultima, regra: 'ULTRAPASSAR_FAIXA' })).toBe(false);
    expect(avaliarProgressaoDaWs({ serie: ws(), carga: 40, repeticoes: 9, ultima, regra: 'ULTRAPASSAR_FAIXA' })).toBe(true);
  });
  it('SUPERAR_VOLUME compara carga x reps com a carga anterior x topo', () => {
    expect(avaliarProgressaoDaWs({ serie: ws(), carga: 45, repeticoes: 8, ultima, regra: 'SUPERAR_VOLUME' })).toBe(true);
    expect(avaliarProgressaoDaWs({ serie: ws(), carga: 40, repeticoes: 8, ultima, regra: 'SUPERAR_VOLUME' })).toBe(false);
    expect(avaliarProgressaoDaWs({ serie: ws(), carga: 40, repeticoes: 9, ultima: null, regra: 'SUPERAR_VOLUME' })).toBe(true);
  });
  it('calcularProgressaoDeTrabalho respeita a regra', () => {
    expect(calcularProgressaoDeTrabalho(ws(), { carga: 40, repeticoes: 8 }, 2.5, 'kg', 'ULTRAPASSAR_FAIXA')?.progressao).toBe('BUSCAR_REPS');
    expect(calcularProgressaoDeTrabalho(ws(), { carga: 40, repeticoes: 8 }, 2.5)?.progressao).toBe('SUBIR_CARGA');
  });
});

describe('avisoDeRepeticoes com regra e evolucao', () => {
  it('mensagem por regra', () => {
    expect(avisoDeRepeticoes(ws(), 9, metodologia({ regraDeProgressao: 'ULTRAPASSAR_FAIXA' }), 2.5, 'kg', { carga: 40, ultima: { carga: 40, repeticoes: 8 } })).toContain('Faixa superada (9 reps)');
    expect(avisoDeRepeticoes(ws(), 8, metodologia({ regraDeProgressao: 'SUPERAR_VOLUME' }), 2.5, 'kg', { carga: 45, ultima: { carga: 40, repeticoes: 8 } })).toContain('Volume superado');
    expect(avisoDeRepeticoes(ws(), 8, metodologia(), 2.5, 'kg')).toContain('Meta de 8 repetições atingida');
  });
  it('carga evoluida quando nao dispara aumento', () => {
    const m = metodologia({ regraDeProgressao: 'ULTRAPASSAR_FAIXA' });
    expect(avisoDeRepeticoes(ws(), 7, m, 2.5, 'kg', { carga: 42.5, ultima: { carga: 40, repeticoes: 8 } })).toMatch(/^Carga evoluída \(\+2,5 kg sobre o último treino\)!$/);
    expect(avisoDeRepeticoes(ws(), 5, m, 2.5, 'kg', { carga: 42.5, ultima: { carga: 40, repeticoes: 8 } })).toBeNull();
    expect(avisoDeRepeticoes(ws(), 7, m, 2.5, 'kg', { carga: 40, ultima: { carga: 40, repeticoes: 8 } })).toBeNull();
  });
});

describe('ehSerieSomenteGuia', () => {
  it('feeder e aquecimento sao guia por padrao, desde que haja serie registravel', () => {
    const e = { series: [feeder('f1'), ws()] };
    expect(ehSerieSomenteGuia(e.series[0]!, e, metodologia())).toBe(true);
    expect(ehSerieSomenteGuia(e.series[0]!, e, metodologia({}, true))).toBe(true);
    // 23/12: o `somenteGuia` antigo do tipo é lido e ignorado (o interruptor é da consultoria e do aluno).
    expect(ehSerieSomenteGuia(e.series[0]!, e, metodologia({}, false))).toBe(true);
    expect(ehSerieSomenteGuia(e.series[1]!, e, metodologia())).toBe(false);
  });
  it('exercicio so de aquecimento continua registravel; tecnica e cardio nunca sao guia', () => {
    const so = { series: [feeder('f1')] };
    expect(ehSerieSomenteGuia(so.series[0]!, so, metodologia())).toBe(false);
    const comTecnica = { series: [{ ...feeder('f2'), tecnica: { tipo: 'REST_PAUSE' } } as unknown as Serie, ws()] };
    expect(ehSerieSomenteGuia(comTecnica.series[0]!, comTecnica, metodologia())).toBe(false);
  });
});

describe('exercicioConcluido', () => {
  it('usa a contagem da D6 (aquecimento fora)', () => {
    const e = { series: [{ uid: 'a', tipo: 'AQ' }, { uid: 'w1', tipo: 'WS' }, { uid: 'w2', tipo: 'WS' }] as unknown as Serie[] };
    const m = metodologia();
    expect(exercicioConcluido(e, (u) => u === 'w1' || u === 'w2', m)).toBe(true);
    expect(exercicioConcluido(e, (u) => u === 'a' || u === 'w1', m)).toBe(false);
  });
  it('so aquecimento: concluido quando todas marcadas', () => {
    const e = { series: [{ uid: 'a', tipo: 'AQ' }] as unknown as Serie[] };
    expect(exercicioConcluido(e, () => false, metodologia())).toBe(false);
    expect(exercicioConcluido(e, () => true, metodologia())).toBe(true);
  });
});

describe('treino esquecido', () => {
  it('90 minutos', () => {
    expect(ESQUECIDO_APOS_MS).toBe(90 * 60 * 1000);
    expect(treinoEsquecido({ inicio: null, ultimaSerieEm: '2026-12-16T10:00:00.000Z' }, new Date('2026-12-16T11:31:00.000Z'))).toBe(true);
    expect(treinoEsquecido({ inicio: null, ultimaSerieEm: '2026-12-16T10:00:00.000Z' }, new Date('2026-12-16T11:20:00.000Z'))).toBe(false);
  });
  it('serie concluida de ontem sem conclusao mantem o treino em andamento', () => {
    const sessao = { uid: 's1', exercicios: [] } as unknown as Parameters<typeof treinoIniciado>[0]['sessoes'][number];
    const t = treinoIniciado({
      versaoId: 'v1', sessoes: [sessao], hoje: '2026-12-16', inicios: {}, concluida: () => false,
      registros: [{ planoVersaoId: 'v1', sessaoUid: 's1', data: '2026-12-15', concluida: true, alteradoEm: '2026-12-15T20:00:00.000Z' }],
    });
    expect(t?.data).toBe('2026-12-15');
  });
});
