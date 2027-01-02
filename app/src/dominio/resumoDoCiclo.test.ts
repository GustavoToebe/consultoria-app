import type { ConfigDoCiclo, DiaDeSintomas } from './cicloMenstrual';
import { resumoDoCiclo, textoDasContagens } from './resumoDoCiclo';

const HOJE = '2027-01-03';
/** Ciclos de 28, 30 e 28 dias, e o quarto ainda aberto. */
const REGISTROS = [['2026-10-01', '2026-10-05'], ['2026-10-29', '2026-11-02'], ['2026-11-28', '2026-12-02'], ['2026-12-26', '2026-12-30']]
  .map(([inicio, fim]) => ({ inicio, fim }));
const CONFIG: ConfigDoCiclo = { momentos: [], duracaoHabitual: null, mostrarFases: true, hoje: HOJE };
const DIAS: DiaDeSintomas[] = [
  { data: '2026-10-01', colica: 'FORTE', sintomas: ['INCHACO'], fluxo: 'MEDIO' },
  { data: '2026-10-29', colica: 'LEVE' },
  { data: '2026-10-30', colica: 'NENHUMA' },
  { data: '2026-11-25', sintomas: ['INCHACO', 'CANSACO'] },
  // O ciclo aberto não entra na contagem por fase: a estimativa dele ainda muda.
  { data: '2027-01-02', sintomas: ['ACNE'] },
];

describe('resumo do ciclo', () => {
  it('com menos de três ciclos não há resumo', () => {
    expect(resumoDoCiclo(REGISTROS.slice(-3), DIAS, CONFIG)).toEqual({ tipo: 'POUCOS_CICLOS' });
    expect(resumoDoCiclo([], DIAS, CONFIG)).toEqual({ tipo: 'POUCOS_CICLOS' });
  });

  it('durações, os últimos ciclos e a contagem por fase, com a cólica somada', () => {
    const resumo = resumoDoCiclo(REGISTROS, DIAS, CONFIG);
    if (resumo.tipo !== 'RESUMO') throw new Error('sem resumo');
    expect(resumo.ciclo).toEqual({ media: 29, menor: 28, maior: 30 });
    expect(resumo.menstruacao).toBe(5);
    expect(resumo.ciclos).toEqual([
      { inicio: '2026-10-01', dias: 28, menstruacao: 5 }, { inicio: '2026-10-29', dias: 30, menstruacao: 5 }, { inicio: '2026-11-28', dias: 28, menstruacao: 5 },
    ]);
    expect(resumo.grupos.map((g) => [g.fase, textoDasContagens(g.contagens)])).toEqual([
      ['MENSTRUAL', 'Cólica: 2 dias · Inchaço: 1 dia'],
      ['LUTEA', 'Cansaço: 1 dia · Inchaço: 1 dia'],
    ]);
  });

  it('só os seis últimos ciclos, e no máximo cinco sintomas por fase', () => {
    const muitos = Array.from({ length: 9 }, (_, i) => ({ inicio: new Date(Date.UTC(2026, 0, 1 + 28 * i)).toISOString().slice(0, 10), fim: null }));
    const dias = [{ data: muitos[3].inicio, sintomas: ['ACNE', 'INCHACO', 'NAUSEA', 'MAIS_FOME', 'DOR_LOMBAR', 'CANSACO'] }, { data: muitos[0].inicio, colica: 'FORTE' }];
    const resumo = resumoDoCiclo(muitos, dias, { ...CONFIG, hoje: '2026-09-10' });
    if (resumo.tipo !== 'RESUMO') throw new Error('sem resumo');
    expect(resumo.ciclos).toHaveLength(6);
    expect(resumo.ciclos[0]).toEqual({ inicio: muitos[2].inicio, dias: 28, menstruacao: null });
    expect(resumo.menstruacao).toBeNull();
    expect(resumo.grupos).toHaveLength(1);
    expect(resumo.grupos[0].contagens).toHaveLength(5);
    expect(resumo.grupos[0].contagens.map((c) => c.rotulo)).not.toContain('Cólica');
  });

  it('o dia sem fase estimada não some: vai para "Sem fase"', () => {
    const longos = ['2026-07-01', '2026-08-20', '2026-10-09', '2026-11-28'].map((inicio) => ({ inicio, fim: null }));
    const resumo = resumoDoCiclo(longos, [{ data: '2026-07-20', sintomas: ['ACNE'] }], CONFIG);
    expect(resumo).toMatchObject({ tipo: 'RESUMO', grupos: [{ fase: 'SEM_FASE', contagens: [{ rotulo: 'Acne', dias: 1 }] }] });
  });

  it('o ciclo aberto fica fora da contagem e da média da menstruação', () => {
    const aberto = [...REGISTROS.slice(0, 3), { inicio: '2026-12-26', fim: '2027-01-03' }];
    const resumo = resumoDoCiclo(aberto, [DIAS.at(-1)!], CONFIG);
    expect(resumo).toMatchObject({ tipo: 'RESUMO', menstruacao: 5, grupos: [] });
  });

  it('fase sem registro some, e sem sintoma nenhum não há grupo', () => {
    const resumo = resumoDoCiclo(REGISTROS, [], CONFIG);
    expect(resumo).toMatchObject({ tipo: 'RESUMO', grupos: [] });
  });

  it('com "Mostrar fases" desligado, a contagem sai sem fase', () => {
    const resumo = resumoDoCiclo(REGISTROS, DIAS, { ...CONFIG, mostrarFases: false });
    if (resumo.tipo !== 'RESUMO') throw new Error('sem resumo');
    expect(resumo.grupos.map((g) => [g.fase, textoDasContagens(g.contagens)])).toEqual([[null, 'Cólica: 2 dias · Inchaço: 2 dias · Cansaço: 1 dia']]);
  });

  it('trocar de momento recomeça a conta', () => {
    const momentos = [{ tipo: 'SEM_MENSTRUAR' as const, inicio: '2026-11-05' }, { tipo: 'CICLO_NATURAL' as const, inicio: '2026-11-20' }];
    expect(resumoDoCiclo(REGISTROS, DIAS, { ...CONFIG, momentos })).toEqual({ tipo: 'POUCOS_CICLOS' });
  });

  it('em momento sem fase, só os sintomas desde o início dele, sem duração', () => {
    const momentos = [{ tipo: 'GESTANTE' as const, inicio: '2026-11-01' }];
    expect(resumoDoCiclo(REGISTROS, DIAS, { ...CONFIG, momentos })).toEqual({
      tipo: 'RESUMO', ciclo: null, menstruacao: null, ciclos: [],
      grupos: [{ fase: null, contagens: [{ rotulo: 'Acne', dias: 1 }, { rotulo: 'Cansaço', dias: 1 }, { rotulo: 'Inchaço', dias: 1 }] }],
    });
  });
});
