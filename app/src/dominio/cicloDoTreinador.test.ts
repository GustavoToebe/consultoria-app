import type { CicloCompartilhado, DiaDeCicloApi } from '../api/tipos';
import {
  cicloNaAtualizacao, duracoesDoCiclo, faixaDasSemanas, leituraDoDia, linhasDoDia, resumoDeHoje, sintomasNoPeriodo, sintomasRecentes, textoDaFase, textoDoTrecho,
} from './cicloDoTreinador';
import type { ConfigDoCiclo } from './cicloMenstrual';

const HOJE = '2027-01-03';
/** O exemplo do plano: ciclos de 28, 30 e 28 dias. */
const REGISTROS = [['2026-10-01', '2026-10-05'], ['2026-10-29', '2026-11-02'], ['2026-11-28', '2026-12-02'], ['2026-12-26', '2026-12-30']]
  .map(([inicio, fim]) => ({ inicio, fim }));
const dia = (data: string, resto: Partial<DiaDeCicloApi>): DiaDeCicloApi => ({ id: data, data, fluxo: null, colica: null, sintomas: [], observacao: null, ...resto });

const FASE: CicloCompartilhado = {
  situacao: 'COMPARTILHA', momento: { tipo: 'CICLO_NATURAL', inicio: '2026-09-20' }, duracaoHabitual: null, mostrarFases: true, registros: REGISTROS,
};
const TUDO: CicloCompartilhado = {
  ...FASE, momentos: [{ id: 'm1', tipo: 'CICLO_NATURAL', inicio: '2026-09-20' }],
  dias: [dia('2027-01-02', { colica: 'LEVE', sintomas: ['INCHACO'] }), dia('2026-12-28', { colica: 'LEVE', fluxo: 'MEDIO' }), dia('2026-12-27', { sintomas: ['ACNE'] })],
};
const config = (dados: CicloCompartilhado, hoje = HOJE): ConfigDoCiclo => ({
  momentos: dados.momentos ?? (dados.momento ? [dados.momento] : []), duracaoHabitual: dados.duracaoHabitual, mostrarFases: dados.mostrarFases, hoje,
});
const hojeDe = (dados: CicloCompartilhado, hoje?: string) => resumoDeHoje(dados, config(dados, hoje));

describe('a linha da ficha por nível', () => {
  it('dia, fase, momento e previsão', () => {
    expect(hojeDe(FASE)).toEqual({ valor: 'Dia 9 · Folicular, estimativa', notas: ['Ciclo natural · Menstruação prevista entre 23 e 25/01 (estimativa)'] });
    expect(hojeDe({ ...FASE, momento: null }).notas[0]).toMatch(/^Momento não informado · /);
  });
  it('na previsão e na menstruação registrada', () => {
    expect(hojeDe(FASE, '2027-01-24').valor).toBe('Dia 30 · Previsão da menstruação');
    expect(hojeDe(FASE, '2026-12-28').valor).toBe('Dia 3 · Menstrual');
  });
  it('sem registro recente diz isso no lugar do dia, uma vez só', () => {
    expect(hojeDe(FASE, '2027-04-01')).toEqual({ valor: 'Sem registro recente', notas: ['Ciclo natural'] });
  });
  it('fora do Ciclo natural, só o momento', () => {
    expect(hojeDe({ ...FASE, momento: { tipo: 'GESTANTE', inicio: '2026-10-10' }, registros: [] })).toEqual({ valor: 'Gestante', notas: ['Informado por ela, desde 10/10/2026'] });
    expect(hojeDe({ ...FASE, momento: { tipo: 'PREFIRO_NAO_DIZER', inicio: '2026-10-10' }, registros: [] })).toEqual({ valor: 'Momento não informado', notas: [] });
  });
  it('os sintomas só com os dias liberados: hoje e os seis dias antes', () => {
    expect(sintomasRecentes(FASE.dias, HOJE)).toBeNull();
    expect(sintomasRecentes(TUDO.dias, HOJE)).toBe('Últimos 7 dias: cólica leve, 2 dias · fluxo médio, 1 dia · inchaço, 1 dia');
    expect(sintomasRecentes([], HOJE)).toBe('Últimos 7 dias: nenhum sintoma registrado');
    const muitos = dia(HOJE, { fluxo: 'LEVE', sintomas: ['ACNE', 'INCHACO', 'NAUSEA', 'MAIS_FOME', 'CANSACO'] });
    expect(sintomasRecentes([muitos], HOJE)).toMatch(/ · e mais 2$/);
  });
});

describe('resumo e dia', () => {
  it('durações registradas, sem a que ela informou', () => {
    expect(duracoesDoCiclo(TUDO, config(TUDO))).toEqual({ ciclo: { media: 29, menor: 28, maior: 30, quantos: 3 }, menstruacao: 5 });
    const um = { ...TUDO, duracaoHabitual: 28, registros: REGISTROS.slice(-1) };
    expect(duracoesDoCiclo(um, config(um))).toEqual({ ciclo: null, menstruacao: 5 });
  });
  it('trocar de momento recomeça a conta, e fora do Ciclo natural não há', () => {
    const voltou: CicloCompartilhado = { ...TUDO, momentos: [
      { id: 'a', tipo: 'CICLO_NATURAL', inicio: '2026-09-20' }, { id: 'b', tipo: 'SEM_MENSTRUAR', inicio: '2026-11-05' }, { id: 'c', tipo: 'CICLO_NATURAL', inicio: '2026-11-20' }] };
    expect(duracoesDoCiclo(voltou, config(voltou))?.ciclo).toEqual({ media: 28, menor: 28, maior: 28, quantos: 1 });
    const gestante: CicloCompartilhado = { ...TUDO, momentos: [{ id: 'a', tipo: 'GESTANTE', inicio: '2027-01-01' }] };
    expect(duracoesDoCiclo(gestante, config(gestante))).toBeNull();
  });
  it('o dia lista só o que ela registrou, com energia, sono e humor quando vierem', () => {
    expect(linhasDoDia(undefined)).toEqual([]);
    expect(linhasDoDia(dia(HOJE, { observacao: '  ' }))).toEqual([]);
    expect(linhasDoDia({ ...dia(HOJE, { fluxo: 'MEDIO', colica: 'NENHUMA', sintomas: ['INCHACO', 'NAUSEA'], observacao: 'Texto fictício' }), energia: 'ALTA', sono: 'RUIM', humor: 'PARA_BAIXO' })).toEqual([
      { rotulo: 'Fluxo', valor: 'Médio' }, { rotulo: 'Cólica', valor: 'Sem cólica' }, { rotulo: 'Energia', valor: 'Alta' }, { rotulo: 'Sono', valor: 'Ruim' },
      { rotulo: 'Humor', valor: 'Para baixo' }, { rotulo: 'Sintomas', valor: 'Inchaço, Náusea' }, { rotulo: 'Observação', valor: 'Texto fictício' },
    ]);
    expect(leituraDoDia(TUDO, config(TUDO), '2026-12-27')).toBe('Dia 2 · Menstrual');
  });
});

describe('faixa das próximas semanas', () => {
  it('seis semanas a partir de hoje, com cada trecho na data', () => {
    const faixa = faixaDasSemanas(FASE, config(FASE));
    expect([faixa.de, faixa.ate]).toEqual(['2027-01-03', '2027-02-13']);
    expect(faixa.trechos.reduce((soma, t) => soma + t.dias, 0)).toBe(42);
    expect(faixa.trechos.filter((t) => t.fase || t.previsao).map((t) => textoDoTrecho(t, faixa))).toEqual([
      'Folicular, até 08/01', 'Ovulatória, 09 a 11/01', 'Lútea, 12 a 22/01', 'Previsão da menstruação, 23 a 25/01', 'Folicular, 30/01 a 05/02', 'Ovulatória, 06 a 10/02', 'Lútea, a partir de 11/02',
    ]);
  });
  it('diz até quando há estimativa', () => {
    // Pela duração informada (±3), só a primeira janela cabe na variação de 7 dias.
    const um = { ...FASE, duracaoHabitual: 28, registros: REGISTROS.slice(-1) };
    expect(faixaDasSemanas(um, config(um)).texto).toBe('Menstruação prevista entre 20 e 26/01 (estimativa), pela duração que ela informou. Sem estimativa depois de 26/01.');
  });
  it('sem o que estimar não há trilho, só o motivo', () => {
    const poucos = { ...FASE, registros: REGISTROS.slice(-1) };
    expect(faixaDasSemanas(poucos, config(poucos))).toMatchObject({ trechos: [], texto: 'Ainda sem ciclos suficientes para prever' });
    expect(faixaDasSemanas(FASE, config(FASE, '2027-04-01'))).toMatchObject({ trechos: [], texto: 'Sem registro recente' });
  });
  it('o texto da fase é o da consultoria, aparado', () => {
    const textos = { menstrual: null, folicular: null, ovulatoria: null, lutea: ' Texto fictício ' };
    expect(textoDaFase(textos, 'LUTEA')).toBe('Texto fictício');
    expect(textoDaFase(textos, 'MENSTRUAL')).toBeNull();
  });
});

describe('na atualização', () => {
  it('a fase ou o momento na data', () => {
    expect(cicloNaAtualizacao(FASE, config(FASE), HOJE)).toBe('Dia 9 · Folicular, estimativa');
    const gestante: CicloCompartilhado = { ...FASE, momento: { tipo: 'GESTANTE', inicio: '2026-12-01' }, registros: [] };
    expect(cicloNaAtualizacao(gestante, config(gestante), HOJE)).toBe('Momento informado: Gestante');
    // Antes do momento atual, o nível "Só o momento e a fase" não alcança: a tela não inventa nem diz que falta.
    expect(cicloNaAtualizacao(gestante, config(gestante), '2026-11-01')).toBeNull();
  });
  it('a contagem do período só com os dias liberados', () => {
    const pasta = { inicio: '2026-12-20', fim: '2027-01-10' };
    expect(sintomasNoPeriodo(FASE, pasta)).toBeNull();
    expect(sintomasNoPeriodo(TUDO, { inicio: null, fim: null })).toBeNull();
    expect(sintomasNoPeriodo(TUDO, pasta)).toBe('Cólica leve: 2 dias · Acne: 1 dia · Fluxo médio: 1 dia · Inchaço: 1 dia');
  });
});
