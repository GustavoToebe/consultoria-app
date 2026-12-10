import type { Carga, ExercicioPlano, Serie } from '../api/tipos';
import { rotulosDaFaixa } from '../treinador/treino/opcoesDoEditor';
import { agrupar, textoCarga } from './agrupamento';
import { cargaERirIguais, kgAcimaEmTodas } from './camposDaSerie';
import { calcularCargasDoExercicio, metaDaSerie } from './cargas';
import { alterarKgAcima, alterarPercentuais, duplicarSerie } from './editorTreino';
import { carga, exercicio as exercicioDeTeste, serie as serieDeTeste } from './exemplosDeTreino.apoioTeste';
import { mensagemDoMaximoEmKg, mensagemDoMinimoEmKg, problemasDaCarga } from './validacaoDeSerie';

/** "Acima da série anterior" do Top set com a faixa em kg (Gustavo, 09/12): validação, sugestão, textos e editor. */

const emKg = (kgMin: number | null, kgMax: number | null): Carga => ({ modo: 'ACIMA_DA_ANTERIOR', percentualMin: null, percentualMax: null, kgMin, kgMax });
const serie = (uid: string, tipo: string, c: Carga | null): Serie => serieDeTeste(uid, { tipo, repsMin: 6, repsMax: 8, carga: c });
const ws = (uid: string) => serie(uid, 'WS', carga('CARGA_TRABALHO'));
const exercicio = (series: Serie[], extra: Partial<ExercicioPlano> = {}): ExercicioPlano =>
  exercicioDeTeste('e', { exercicioId: 'x', nome: 'Remada', modalidade: 'MAQUINA', series, ...extra });
const CONFIG = { arredondamentoKg: 0.5, tipoTrabalho: 'WS' };

describe('validação da faixa em kg (as mesmas chaves e mensagens da API)', () => {
  it('aceita os dois valores (até 100, 2 casas) ou nenhum', () => {
    expect(problemasDaCarga(emKg(2.5, 5))).toEqual({});
    expect(problemasDaCarga(emKg(2, 2))).toEqual({});
    expect(problemasDaCarga(emKg(0.25, 100))).toEqual({});
    expect(problemasDaCarga(emKg(null, null))).toEqual({});
  });

  it('recusa um valor só, zero, mais de 2 casas, máximo menor ou acima de 100', () => {
    const umSo = { kgMin: 'Acima da anterior: informe o mínimo e o máximo em kg, ou nenhum.' };
    expect(problemasDaCarga(emKg(5, null))).toEqual(umSo);
    expect(problemasDaCarga(emKg(null, 5))).toEqual(umSo);
    const minimo = { kgMin: 'Acima da anterior: mínimo em kg maior que zero, com até 2 casas.' };
    expect(problemasDaCarga(emKg(0, 5))).toEqual(minimo);
    expect(problemasDaCarga(emKg(-1, 5))).toEqual(minimo);
    expect(problemasDaCarga(emKg(2.555, 5))).toEqual(minimo);
    const maximo = { kgMax: 'Máximo em kg entre o mínimo e 100, com até 2 casas.' };
    expect(problemasDaCarga(emKg(5, 2))).toEqual(maximo);
    expect(problemasDaCarga(emKg(2, 100.01))).toEqual(maximo);
    expect(problemasDaCarga(emKg(2, 4.005))).toEqual(maximo);
  });

  it('percentual e kg juntos não valem, e a faixa em kg é só do acima da anterior', () => {
    expect(problemasDaCarga({ ...emKg(1, 10), percentualMin: 5, percentualMax: 10 })).toEqual({ kgMin: 'Acima da anterior: use percentual ou kg, não os dois.' });
    for (const modo of ['CARGA_TRABALHO', 'PERCENTUAL_WS', 'NENHUMA'] as const) {
      expect(problemasDaCarga({ ...carga(modo, modo === 'PERCENTUAL_WS' ? 80 : null), kgMin: 1, kgMax: 10 })).toEqual({ kgMin: 'Só o acima da anterior leva faixa em kg.' });
    }
  });

  it('em libra, o teto e as mensagens do mínimo saem na unidade que a pessoa lê', () => {
    expect(mensagemDoMaximoEmKg('lb')).toBe('Máximo em lb entre o mínimo e 220,5.');
    expect(mensagemDoMinimoEmKg('falta', 'lb')).toBe('Acima da anterior: informe o mínimo e o máximo em lb, ou nenhum.');
    expect(mensagemDoMinimoEmKg('valor', 'lb')).toBe('Acima da anterior: mínimo em lb maior que zero.');
    expect(mensagemDoMinimoEmKg('juntos', 'lb')).toBe('Acima da anterior: use percentual ou lb, não os dois.');
  });
});

describe('sugestão do aluno com a faixa em kg', () => {
  it('base + o mínimo em kg, arredondado para cima pelo passo; a modalidade não muda nada', () => {
    expect(calcularCargasDoExercicio(exercicio([ws('d'), serie('t', 'TOP_SET', emKg(2, 5))]), 90, { d: 100 }, CONFIG)[1].sugestao).toBe(102);
    expect(calcularCargasDoExercicio(exercicio([ws('d'), serie('t', 'TOP_SET', emKg(1.2, 3))], { modalidade: 'LIVRE' }), 90, { d: 100 }, CONFIG)[1].sugestao).toBe(101.5);
  });

  it('sem registro na série anterior, parte da sugestão dela; sem base, nada', () => {
    expect(calcularCargasDoExercicio(exercicio([ws('d'), serie('t', 'TOP_SET', emKg(2.5, 5))]), 90, {}, CONFIG)[1].sugestao).toBe(92.5);
    expect(calcularCargasDoExercicio(exercicio([serie('t', 'TOP_SET', emKg(2.5, 5)), ws('d')]), 90, {}, CONFIG)[0].sugestao).toBeNull();
  });
});

describe('textos da faixa em kg', () => {
  it('carga, meta e padrão do tipo: "(+2 a 5 kg)" e "(+2 kg)", na unidade de quem lê', () => {
    expect(textoCarga(emKg(2, 5), 'WS')).toBe('acima da série anterior (+2 a 5 kg)');
    expect(textoCarga(emKg(2.5, 2.5), 'WS')).toBe('acima da série anterior (+2,5 kg)');
    expect(textoCarga(emKg(2.5, 5), 'WS', 'lb')).toBe('acima da série anterior (+5,5 a 11 lb)');
    expect(metaDaSerie(serie('t', 'TOP_SET', emKg(2, 5)), 'WS')).toBe('Meta: 6 a 8 reps · acima da série anterior (+2 a 5 kg)');
    // O percentual e o automático não mudam.
    expect(textoCarga(carga('ACIMA_DA_ANTERIOR', 5, 10))).toBe('5% a 10% acima da série anterior');
    expect(textoCarga(carga('ACIMA_DA_ANTERIOR'))).toBe('acima da série anterior (máquina 5% a 10%, livre 1% a 5%)');
  });

  it('a ajuda do campo acompanha a unidade', () => {
    expect(rotulosDaFaixa('ACIMA_DA_ANTERIOR', null)?.ajuda).toMatch(/^Percentual acima da carga da série anterior/);
    expect(rotulosDaFaixa('ACIMA_DA_ANTERIOR', null, 'kg')?.ajuda).toMatch(/^Quanto somar, em kg, à carga da série anterior; o aluno recebe o mínimo/);
  });
});

describe('editor: faixa em kg', () => {
  const acima = (uid: string, c: Carga) => serie(uid, 'TOP_SET', c);

  it('kg tira o percentual, percentual tira o kg (nunca as duas)', () => {
    const series = [acima('a', carga('ACIMA_DA_ANTERIOR', 5, 10))];
    expect(alterarKgAcima(series, 0, 2, 5)[0].carga).toEqual(emKg(2, 5));
    const voltou = alterarPercentuais(alterarKgAcima(series, 0, 2, 5), 0, 3, 6)[0].carga;
    expect(voltou).toEqual(carga('ACIMA_DA_ANTERIOR', 3, 6));
    expect(problemasDaCarga(voltou)).toEqual({});
  });

  it('"Mesmo valor para todas" em kg e a igualdade do grupo olham os kg', () => {
    const series = [acima('a', emKg(2, 5)), acima('b', emKg(2, 5))];
    const g = { inicio: 0, series };
    expect(cargaERirIguais(g)).toBe(true);
    expect(cargaERirIguais({ inicio: 0, series: [series[0], acima('b', emKg(3, 5))] })).toBe(false);
    expect(kgAcimaEmTodas(series, g, 1, 4).map((s) => s.carga)).toEqual([emKg(1, 4), emKg(1, 4)]);
  });

  it('duplicar a série leva a faixa em kg', () => {
    expect(duplicarSerie([acima('a', emKg(2, 5))], 0)[1].carga).toEqual(emKg(2, 5));
  });

  it('a faixa fica fora da chave do grupo, como o percentual: preencher o kg de uma série só não parte o grupo', () => {
    expect(agrupar([acima('a', emKg(2, 5)), acima('b', carga('ACIMA_DA_ANTERIOR'))])).toHaveLength(1);
    expect(agrupar([acima('a', emKg(2, 5)), acima('b', emKg(3, 6))])).toHaveLength(1);
  });
});
