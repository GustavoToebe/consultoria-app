import type { ExercicioPlano, Serie } from '../api/tipos';
import { CONFIGURACAO_PADRAO } from './metodologiaPadrao';
import { ajustarCarga, arredondar, calcularCargasDoExercicio, calcularProgressaoDeTrabalho, cargaQueContaComoReferencia, ehSerieDeTrabalho, melhorUltimaCarga, metaDaSerie, passoDaCarga, seriesSeguintesDependemDesta, textoDaOrigem, usaCargaDeTrabalho } from './cargas';
import { kgParaTela, passoNaTela, telaParaKg } from './unidadeDeCarga';
import { carga, exercicio as exercicioDeTeste, rir, serie as serieDeTeste, tecnica } from './exemplosDeTreino.apoioTeste';

const serie = (uid: string, tipo: string | null, extra: Partial<Serie>): Serie => serieDeTeste(uid, { tipo, repsMin: 3, repsMax: 3, carga: null, ...extra });
const fs = (uid: string, p: number) => serie(uid, 'FEEDER', { carga: carga('PERCENTUAL_WS', p) });
const ws = (uid: string) => serie(uid, 'WORKING', { repsMax: 6, carga: carga('CARGA_TRABALHO') });
const backOff = (uid: string, p: number) => serie(uid, 'BACK_OFF', { repsMin: 6, repsMax: 8, carga: carga('PERCENTUAL_WS', p) });

const exercicio = (series: Serie[], extra: Partial<ExercicioPlano> = {}): ExercicioPlano => exercicioDeTeste('e', { exercicioId: 'x', nome: 'Remada', modalidade: 'MAQUINA', series, ...extra });

const CONFIG = { arredondamentoKg: 0.5, tipoTrabalho: 'WS' };

describe('cargas do aluno', () => {
  it('FS 50/70/85 com base 30 → 15/21/25,5', () => {
    const r = calcularCargasDoExercicio(exercicio([fs('a', 50), fs('b', 70), fs('c', 85), ws('d')]), 30, {}, CONFIG);
    expect(r.map((x) => x.sugestao)).toEqual([15, 21, 25.5, 30]);
  });

  it('back off 90% depois de WS registrada em 32 → 29 (28,8 arredondado)', () => {
    const r = calcularCargasDoExercicio(exercicio([ws('d'), backOff('e', 90)]), 30, { d: 32 }, CONFIG);
    expect(r[1].sugestao).toBe(29);
  });

  it('WS não registrada: back off usa a base', () => {
    const r = calcularCargasDoExercicio(exercicio([ws('d'), backOff('e', 90)]), 30, {}, CONFIG);
    expect(r[1].sugestao).toBe(27);
  });

  it('arredondamento de 0,25', () => {
    expect(arredondar(28.8, 0.25)).toBe(28.75);
    expect(arredondar(25.5, 2.5)).toBe(25);
    expect(arredondar(10.2, 0)).toBe(10.2);
  });

  it('sem base nem registro não há sugestão (não inventa)', () => {
    const r = calcularCargasDoExercicio(exercicio([fs('a', 50), ws('d')]), null, {}, CONFIG);
    expect(r.map((x) => x.sugestao)).toEqual([null, null]);
  });

  it('sem carga (elástico) não sugere nada', () => {
    const r = calcularCargasDoExercicio(exercicio([ws('d')], { unidade: 'nenhuma' }), 30, {}, CONFIG);
    expect(r[0].sugestao).toBeNull();
    expect(r[0].meta).toBe('Meta: 3 a 6 reps');
  });

  it('meta em texto, sem parse de faixa', () => {
    expect(metaDaSerie(fs('a', 50), 'WS')).toBe('Meta: 3 reps · 50% da WS');
    expect(metaDaSerie(ws('d'), 'WS')).toBe('Meta: 3 a 6 reps · carga de trabalho');
    expect(metaDaSerie(serie('r', 'WORKING', { repsMin: 8, repsMax: 12, esforco: rir(1) }), 'WS')).toBe('Meta: 8 a 12 reps · 1 RIR');
    expect(metaDaSerie(serie('c', null, { repsMin: null, repsMax: null }), 'WS')).toBe('Meta: — reps');
  });

  it('AMRAP e alvo extra entram na meta', () => {
    const s = serie('a', 'WORKING', { repsMin: null, repsMax: null, amrap: true, carga: carga('CARGA_TRABALHO'), esforco: rir(0), alvoExtra: 'Sem pausa' });
    expect(metaDaSerie(s, 'WS')).toBe('Meta: AMRAP · carga de trabalho · até a falha · Sem pausa');
  });

  it('WS → Top set → Back off 80%: o Back off parte da WS; o Top set (sem forma de carga) não é série de trabalho nem referência', () => {
    const topSet = serie('t', 'TOP_SET', { repsMin: 6, repsMax: 8, carga: carga('NENHUMA') });
    const sequencia = exercicio([ws('d'), topSet, backOff('e', 80)]);
    // WS registrada em 100 e Top set em 110 (mais pesado): o Back off é 80% da WS (80), nunca do Top set (88).
    const r = calcularCargasDoExercicio(sequencia, 90, { d: 100, t: 110 }, CONFIG);
    // O Top set parte da WS registrada: 100 + 5% (máquina) = 105.
    expect(r.map((x) => x.sugestao)).toEqual([90, 105, 80]);
    expect(r[2].referencia).toEqual({ valor: 100, origem: 'WS_ANTERIOR' });
    // Sem a WS registrada, o Back off parte da base do dia, não da carga do Top set.
    const semWs = calcularCargasDoExercicio(sequencia, 90, { t: 110 }, CONFIG);
    expect(semWs[2].sugestao).toBe(72);
    expect(semWs[2].referencia).toEqual({ valor: 90, origem: 'BASE_DO_DIA' });
    // Só a WS conta como série de trabalho ("última carga" e `serie_trabalho`).
    expect(r[1].referencia).toBeNull();
    expect(sequencia.series.filter(ehSerieDeTrabalho).map((x) => x.uid)).toEqual(['d']);
  });

  describe('% acima da série imediatamente anterior (Top set, 07/12)', () => {
    /** Top set antigo: gravado sem forma de carga, antes do modo existir. */
    const topSet = (uid: string) => serie(uid, 'TOP_SET', { repsMin: 6, repsMax: 8, carga: carga('NENHUMA') });
    const acima = (uid: string, min: number | null = null, max: number | null = null) => serie(uid, 'TOP_SET', { repsMin: 6, repsMax: 8, carga: carga('ACIMA_DA_ANTERIOR', min, max) });

    it('automático em máquina: +5% sobre a carga registrada hoje na anterior, para cima pelo passo', () => {
      const r = calcularCargasDoExercicio(exercicio([ws('d'), acima('t')]), 90, { d: 101 }, CONFIG);
      expect(r[1].sugestao).toBe(106.5); // 106,05 → 106,5
    });

    it('automático em livre (e modalidade desconhecida): +1%, e o para cima não deixa a sugestão igual à base', () => {
      const livre = { modalidade: 'LIVRE' };
      expect(calcularCargasDoExercicio(exercicio([ws('d'), acima('t')], livre), 90, { d: 100 }, CONFIG)[1].sugestao).toBe(101);
      expect(calcularCargasDoExercicio(exercicio([ws('d'), acima('t')], { modalidade: null }), 90, { d: 100 }, CONFIG)[1].sugestao).toBe(101);
      expect(calcularCargasDoExercicio(exercicio([ws('d'), acima('t')], livre), 90, { d: 20 }, CONFIG)[1].sugestao).toBe(20.5); // 20,2
      expect(calcularCargasDoExercicio(exercicio([ws('d'), acima('t')], livre), 90, { d: 100 }, { ...CONFIG, arredondamentoKg: 2.5 })[1].sugestao).toBe(102.5);
    });

    it('conta exata não pula um passo', () => {
      expect(calcularCargasDoExercicio(exercicio([ws('d'), acima('t')]), 90, { d: 100 }, CONFIG)[1].sugestao).toBe(105);
      expect(calcularCargasDoExercicio(exercicio([ws('d'), acima('t', 10, 20)]), 90, { d: 30 }, { ...CONFIG, arredondamentoKg: 0.25 })[1].sugestao).toBe(33);
    });

    it('faixa escrita pelo treinador: usa o mínimo dela, em qualquer modalidade', () => {
      expect(calcularCargasDoExercicio(exercicio([ws('d'), acima('t', 3, 6)]), 90, { d: 100 }, CONFIG)[1].sugestao).toBe(103);
      expect(calcularCargasDoExercicio(exercicio([ws('d'), acima('t', 3, 6)], { modalidade: 'LIVRE' }), 90, { d: 100 }, CONFIG)[1].sugestao).toBe(103);
    });

    it('Top set antigo sem forma de carga: o mesmo automático', () => {
      expect(calcularCargasDoExercicio(exercicio([ws('d'), topSet('t')]), 90, { d: 100 }, CONFIG)[1].sugestao).toBe(105);
      expect(calcularCargasDoExercicio(exercicio([ws('d'), topSet('t')], { modalidade: 'LIVRE' }), 90, { d: 100 }, CONFIG)[1].sugestao).toBe(101);
    });

    it('anterior sem registro: parte da sugestão dela (a base do dia, ou a progressão)', () => {
      const r = calcularCargasDoExercicio(exercicio([ws('d'), acima('t')]), 80, {}, CONFIG);
      expect(r[1].sugestao).toBe(84);
      const comProgressao = calcularCargasDoExercicio(exercicio([ws('d'), acima('t')]), 80, {}, { ...CONFIG, ultima: { carga: 80, repeticoes: 6 } });
      expect(comProgressao[0].sugestao).toBe(80.5);
      expect(comProgressao[1].sugestao).toBe(85); // 84,525 → 85
    });

    it('parte da série imediatamente anterior, não da WS: depois de um Back off, do Back off', () => {
      const r = calcularCargasDoExercicio(exercicio([ws('d'), backOff('b', 80), acima('t')]), 100, { d: 100 }, CONFIG);
      expect(r.map((x) => x.sugestao)).toEqual([100, 80, 84]);
    });

    it('sem base não sugere: primeira série, ou anterior sem registro e sem sugestão', () => {
      expect(calcularCargasDoExercicio(exercicio([acima('t'), ws('d')]), 100, {}, CONFIG)[0].sugestao).toBeNull();
      const aquecimento = serie('a', 'WARM_UP', { carga: carga('NENHUMA') });
      expect(calcularCargasDoExercicio(exercicio([aquecimento, acima('t')]), 100, {}, CONFIG)[1].sugestao).toBeNull();
      expect(calcularCargasDoExercicio(exercicio([ws('d'), topSet('t')]), null, {}, CONFIG)[1].sugestao).toBeNull();
    });

    it('não é série de trabalho nem referência; outra forma no Top set vale; exercício sem carga não sugere', () => {
      expect(ehSerieDeTrabalho(acima('t'))).toBe(false);
      const r = calcularCargasDoExercicio(exercicio([ws('d'), acima('t'), backOff('b', 80)]), 100, { d: 100, t: 110 }, CONFIG);
      expect(r[1].referencia).toBeNull();
      expect(r[2].sugestao).toBe(80);
      const emPercentual = serie('t', 'TOP_SET', { carga: carga('PERCENTUAL_WS', 105) });
      expect(calcularCargasDoExercicio(exercicio([ws('d'), emPercentual]), 100, {}, CONFIG)[1].sugestao).toBe(105);
      expect(calcularCargasDoExercicio(exercicio([ws('d'), acima('t')], { unidade: 'nenhuma' }), 100, { d: 100 }, CONFIG)[1].sugestao).toBeNull();
    });

    it('a meta diz a faixa; a série logo antes avisa que só conta depois do ✓', () => {
      expect(metaDaSerie(acima('t', 5, 10), 'WS')).toBe('Meta: 6 a 8 reps · 5% a 10% acima da série anterior');
      const aquecimento = serie('a', 'WARM_UP', { carga: carga('NENHUMA') });
      expect(seriesSeguintesDependemDesta([aquecimento, acima('t')], 0)).toBe(true);
      expect(seriesSeguintesDependemDesta([aquecimento, topSet('t')], 0)).toBe(true);
      expect(seriesSeguintesDependemDesta([ws('d'), acima('t')], 1)).toBe(false);
    });
  });

  it('série de trabalho é a de carga de trabalho, não a de tipo com o nome do rótulo', () => {
    expect(ehSerieDeTrabalho(ws('a'))).toBe(true);
    expect(ehSerieDeTrabalho(serie('b', 'WS', { carga: carga('PERCENTUAL_WS', 85) }))).toBe(false);
    expect(ehSerieDeTrabalho(serie('c', 'WORKING', { carga: null }))).toBe(false);
  });
});

describe('arredondamento da sugestão', () => {
  it('"cima" e "baixo" não repetem a carga de referência; múltiplo exato fica como está', () => {
    expect(arredondar(20.2, 0.5, 'cima')).toBe(20.5);
    expect(arredondar(20.295, 0.5, 'baixo')).toBe(20);
    expect(arredondar(42, 0.5, 'cima')).toBe(42);
    expect(arredondar(100.000000001, 2.5, 'cima')).toBe(100); // resto de ponto flutuante não sobe um passo
  });
});

describe('números da análise de 26/10 (T07)', () => {
  it('base do dia 40 e WS anterior 42, passo 0,5: a WS fica em 40, 100% da WS dá 42 e 80% dá 33,5', () => {
    const e = exercicio([ws('w1'), fs('a', 100), fs('b', 80)]);
    const r = calcularCargasDoExercicio(e, 40, { w1: 42 }, CONFIG);
    expect(r.map((x) => x.sugestao)).toEqual([40, 42, 33.5]);
    expect(r.map((x) => x.referencia?.origem)).toEqual(['BASE_DO_DIA', 'WS_ANTERIOR', 'WS_ANTERIOR']);
  });
});

describe('cardio', () => {
  it('não sugere carga e a meta é a prescrição de cardio', () => {
    const c = serie('c', null, { repsMin: null, repsMax: null, cardio: { duracaoMin: 20, zona: 2 } });
    const [r] = calcularCargasDoExercicio(exercicio([c], { modalidade: 'CARDIO', unidade: 'nenhuma' }), 30, {}, CONFIG);
    expect(r.sugestao).toBeNull();
    expect(r.meta).toBe('Meta: 20 min · zona 2');
    expect(usaCargaDeTrabalho(exercicio([c], { modalidade: 'CARDIO' }))).toBe(false);
  });
});

describe('drop-set', () => {
  it('a sugestão é a carga de começo da série; a redução fica só no texto, sem calcular a carga das quedas', () => {
    const drop = serie('d', 'WORKING', {
      repsMax: 6,
      carga: carga('CARGA_TRABALHO'),
      tecnica: { tipo: 'DROP_SET', quedas: 2, reducaoPercentual: 20 },
    });
    const [r] = calcularCargasDoExercicio(exercicio([drop]), 30, {}, CONFIG);
    expect(r.sugestao).toBe(30);
    expect(r.meta).toBe('Meta: 3 a 6 reps · carga de trabalho · Drop-set 2× −20%');
  });
});

describe('botões + e − da carga', () => {
  it('o passo é o arredondamento da metodologia; sem carga ou passo inválido, sem botões', () => {
    expect(passoDaCarga({ unidade: 'kg' }, 2.5)).toBe(2.5);
    expect(passoDaCarga({ unidade: 'nenhuma' }, 2.5)).toBeNull();
    expect(passoDaCarga({ unidade: 'kg' }, 0)).toBeNull();
    expect(passoDaCarga({ unidade: 'kg' }, -1)).toBeNull();
    expect(passoDaCarga({ unidade: 'kg' }, Number.NaN)).toBeNull();
  });

  it('anda de passo em passo a partir do digitado, da sugestão ou do zero, sem erro de ponto flutuante', () => {
    expect(ajustarCarga(20, null, 2.5, 1)).toBe(22.5);
    expect(ajustarCarga(20, 40, 2.5, -1)).toBe(17.5);
    expect(ajustarCarga(null, 40, 2.5, 1)).toBe(42.5);
    expect(ajustarCarga(null, null, 0.25, 1)).toBe(0.25);
    expect(ajustarCarga(0.1, null, 0.2, 1)).toBe(0.3);
  });

  it('nunca fica abaixo de zero', () => {
    expect(ajustarCarga(1, null, 2.5, -1)).toBe(0);
    expect(ajustarCarga(0, null, 0.5, -1)).toBe(0);
  });
});

describe('modos de carga do formato novo', () => {
  it('% da WS usa a última WS registrada, e não a maior; sem registro usa a base', () => {
    const e = exercicio([ws('a'), ws('b'), fs('c', 100)]);
    expect(calcularCargasDoExercicio(e, 30, { a: 50, b: 40 }, CONFIG)[2].sugestao).toBe(40);
    expect(calcularCargasDoExercicio(e, 30, {}, CONFIG)[2].sugestao).toBe(30);
    expect(calcularCargasDoExercicio(e, null, {}, CONFIG)[2].sugestao).toBeNull();
    expect(usaCargaDeTrabalho(exercicio([fs('c', 100)]))).toBe(true);
  });
  it('percentual em faixa usa o mínimo, arredonda e não inventa carga sem referência', () => {
    const faixa = serie('c', 'FEEDER', { carga: carga('PERCENTUAL_WS', 85, 90), esforco: rir(0) });
    expect(calcularCargasDoExercicio(exercicio([faixa]), 31, {}, CONFIG)[0].sugestao).toBe(26.5);
    expect(metaDaSerie(faixa, 'WS')).toBe('Meta: 3 reps · 85% a 90% da WS · até a falha');
    expect(calcularCargasDoExercicio(exercicio([faixa]), null, {}, CONFIG)[0].sugestao).toBeNull();
  });
  it('carga de trabalho e sem carga (nula ou NENHUMA) não calculam percentual', () => {
    const semCarga = serie('n', 'WARM_UP', { carga: null });
    const nenhuma = serie('m', 'WARM_UP', { carga: carga('NENHUMA') });
    expect(calcularCargasDoExercicio(exercicio([semCarga, nenhuma]), 30, {}, CONFIG).map((x) => x.sugestao)).toEqual([null, null]);
  });
});

describe('B1 · a sugestão depois da WS (fórmula intocada; reunião de 30/10, N15)', () => {
  const e = () => exercicio([ws('w'), backOff('b', 80)]);

  it('base 40, WS registrada em 42, Back off 80%, passo 0,5: a WS fica em 40 e o Back off sai de 42 → 33,5', () => {
    const r = calcularCargasDoExercicio(e(), 40, { w: 42 }, CONFIG);
    expect(r.map((x) => x.sugestao)).toEqual([40, 33.5]);
    expect(r[1].referencia).toEqual({ valor: 42, origem: 'WS_ANTERIOR' });
  });

  it('WS ainda não registrada (a caixa pode ter 42 digitado, mas o domínio só vê o registro): o Back off sai da base do dia', () => {
    for (const registro of [{}, { w: null }, { w: undefined }]) {
      const r = calcularCargasDoExercicio(e(), 40, registro, CONFIG);
      expect(r[1].sugestao).toBe(32);
      expect(r[1].referencia).toEqual({ valor: 40, origem: 'BASE_DO_DIA' });
    }
  });

  it('o Back off segue a WS registrada a cada edição, e voltar a esvaziá-la devolve a base do dia', () => {
    const sugestoes = [42, 50, null].map((w) => calcularCargasDoExercicio(e(), 40, { w }, CONFIG)[1].sugestao);
    expect(sugestoes).toEqual([33.5, 40, 32]);
  });

  it('mudar a base do dia só mexe no Back off enquanto não há WS registrada', () => {
    expect(calcularCargasDoExercicio(e(), 45, {}, CONFIG).map((x) => x.sugestao)).toEqual([45, 36]);
    expect(calcularCargasDoExercicio(e(), 45, { w: 42 }, CONFIG).map((x) => x.sugestao)).toEqual([45, 33.5]);
  });

  it('exercício sem base: nada sugerido; com a WS registrada, o Back off aparece mesmo assim', () => {
    expect(calcularCargasDoExercicio(e(), null, {}, CONFIG).map((x) => x.sugestao)).toEqual([null, null]);
    expect(calcularCargasDoExercicio(e(), null, { w: 42 }, CONFIG).map((x) => x.sugestao)).toEqual([null, 33.5]);
  });

  it('Cluster em carga de trabalho continua saindo da base do dia, mesmo com uma WS registrada antes', () => {
    const cluster = serie('c', 'WORKING', { repsMin: 6, repsMax: 6, carga: carga('CARGA_TRABALHO'), tecnica: tecnica('CLUSTER', { blocos: [4, 2], pausaSegundos: 15 }) });
    const r = calcularCargasDoExercicio(exercicio([ws('w'), cluster]), 40, { w: 42 }, CONFIG);
    expect(r.map((x) => x.sugestao)).toEqual([40, 40]);
    expect(r[1].referencia).toEqual({ valor: 40, origem: 'BASE_DO_DIA' });
  });
});

describe('texto da origem da carga (clareza para o aluno, sem mudar a conta)', () => {
  const nomes = { tipoTrabalho: 'WS', metodologia: CONFIGURACAO_PADRAO };
  const origem = (series: Serie[], base: number | null, registradas: Record<string, number | null>, indice: number, n: Parameters<typeof textoDaOrigem>[1] = nomes) =>
    textoDaOrigem(calcularCargasDoExercicio(exercicio(series), base, registradas, CONFIG)[indice], n);

  it('Back off com a WS registrada: "80% da WS registrada nesta sessão" (a sugestão continua 33,5)', () => {
    const series = [ws('w'), backOff('b', 80)];
    const calculadas = calcularCargasDoExercicio(exercicio(series), 40, { w: 42 }, CONFIG);
    expect(calculadas[1].sugestao).toBe(33.5);
    expect(textoDaOrigem(calculadas[1], nomes)).toBe('80% da WS registrada nesta sessão');
  });

  it('Back off sem WS registrada: "80% da base do dia" (a sugestão continua 32)', () => {
    const series = [ws('w'), backOff('b', 80)];
    const calculadas = calcularCargasDoExercicio(exercicio(series), 40, {}, CONFIG);
    expect(calculadas[1].sugestao).toBe(32);
    expect(textoDaOrigem(calculadas[1], nomes)).toBe('80% da base do dia');
  });

  it('baseDaUltimaVez: com a caixa da base vazia o texto diz "última vez", sem mexer na sugestão', () => {
    const series = [ws('w'), backOff('b', 80), fs('m', 100)];
    const calculadas = calcularCargasDoExercicio(exercicio(series), 40, {}, CONFIG);
    const daUltima = { ...nomes, baseDaUltimaVez: true };
    expect(textoDaOrigem(calculadas[0], daUltima)).toBe('carga da última vez');
    expect(textoDaOrigem(calculadas[1], daUltima)).toBe('80% da última vez');
    expect(textoDaOrigem(calculadas[2], daUltima)).toBe('100% da última vez');
    expect(textoDaOrigem(calculadas[1], nomes)).toBe('80% da base do dia');
    // A WS registrada nesta sessão não é "última vez".
    const comWs = calcularCargasDoExercicio(exercicio(series), 40, { w: 42 }, CONFIG);
    expect(textoDaOrigem(comWs[1], daUltima)).toBe('80% da WS registrada nesta sessão');
  });

  it('o nome da WS vem da metodologia; sem ela, do nome informado; sem nenhum, "carga de trabalho"', () => {
    const series = [ws('w'), backOff('b', 80)];
    const renomeada = { ...CONFIGURACAO_PADRAO, tipos: CONFIGURACAO_PADRAO.tipos.map((t) => (t.papel === 'TRABALHO' ? { ...t, nome: 'Trabalho' } : t)) };
    expect(origem(series, 40, { w: 42 }, 1, { tipoTrabalho: 'WS', metodologia: renomeada })).toBe('80% da Trabalho registrada nesta sessão');
    expect(origem(series, 40, { w: 42 }, 1, { tipoTrabalho: 'WS', metodologia: undefined })).toBe('80% da WS registrada nesta sessão');
    expect(origem(series, 40, { w: 42 }, 1, { tipoTrabalho: '  ', metodologia: undefined })).toBe('80% da carga de trabalho registrada nesta sessão');
    expect(textoDaOrigem(calcularCargasDoExercicio(exercicio(series), 40, { w: 42 }, CONFIG)[1])).toBe('80% da carga de trabalho registrada nesta sessão');
  });

  it('faixa em % usa o mínimo, como a conta, e diz isso', () => {
    const series = [ws('w'), serie('f', 'FEEDER', { carga: carga('PERCENTUAL_WS', 85, 90) })];
    expect(origem(series, 31, {}, 1)).toBe('85% da base do dia, mínimo da faixa');
  });

  it('Cluster em carga de trabalho sai da base do dia, mesmo com WS registrada antes', () => {
    const cluster = serie('c', 'WORKING', { repsMin: 6, repsMax: 6, carga: carga('CARGA_TRABALHO'), tecnica: tecnica('CLUSTER', { blocos: [4, 2], pausaSegundos: 15 }) });
    expect(origem([ws('w'), cluster], 40, { w: 42 }, 1)).toBe('carga da base do dia');
  });

  it('sem sugestão ou sem referência o texto é nulo (sem base, referência sem registro, sem carga, nenhuma, cardio)', () => {
    expect(origem([ws('w'), backOff('b', 80)], null, {}, 1)).toBeNull();
    expect(origem([ws('w'), backOff('b', 80)], null, {}, 0)).toBeNull();
    expect(origem([serie('n', 'WARM_UP', { carga: carga('NENHUMA') })], 40, {}, 0)).toBeNull();
    expect(origem([serie('x', 'WARM_UP', { carga: null })], 40, {}, 0)).toBeNull();
    const semCarga = calcularCargasDoExercicio(exercicio([ws('w'), backOff('b', 80)], { unidade: 'nenhuma' }), 40, { w: 42 }, CONFIG);
    expect(textoDaOrigem(semCarga[1], nomes)).toBeNull();
    const cardio = serie('k', null, { repsMin: null, repsMax: null, carga: null, cardio: { duracaoMin: 20, distanciaKm: null, ritmo: null, zona: 2, intervalos: null } });
    expect(origem([cardio], 40, {}, 0)).toBeNull();
  });
});

describe('as séries seguintes dependem desta? (dica do ✓, A9; só lê a regra da conta)', () => {
  const depende = (series: Serie[], i: number) => seriesSeguintesDependemDesta(series, i);

  it('WS com Back off em % depois dela: sim; o Back off em si, não', () => {
    expect(depende([ws('w'), backOff('b', 80)], 0)).toBe(true);
    expect(depende([ws('w'), backOff('b', 80)], 1)).toBe(false);
  });

  it('a série em % antes da WS não depende dela (sai da base do dia)', () => {
    expect(depende([fs('f', 50), ws('w')], 1)).toBe(false);
    expect(depende([fs('f', 50), ws('w')], 0)).toBe(false);
  });

  it('outra WS no meio passa a ser a referência: a primeira não manda mais no Back off', () => {
    expect(depende([ws('w1'), ws('w2'), backOff('b', 80)], 0)).toBe(false);
    expect(depende([ws('w1'), ws('w2'), backOff('b', 80)], 1)).toBe(true);
  });

  it('sem carga, cardio ou última série: não', () => {
    expect(depende([serie('n', 'WARM_UP', { carga: carga('NENHUMA') }), backOff('b', 80)], 0)).toBe(false);
    expect(depende([ws('w')], 0)).toBe(false);
    expect(depende([], 0)).toBe(false);
  });
});

describe('cargaQueContaComoReferencia (desmarcar tira da conta, 31/10)', () => {
  it('só série feita, ou com etapa feita, empresta a carga', () => {
    expect(cargaQueContaComoReferencia({ carga: 42, concluida: true })).toBe(42);
    expect(cargaQueContaComoReferencia({ carga: 42, concluida: false })).toBeNull();
    expect(cargaQueContaComoReferencia({ carga: 42, concluida: false, etapas: [{ situacao: 'FEITA' }] })).toBe(42);
    expect(cargaQueContaComoReferencia({ carga: 42, concluida: false, etapas: [{ situacao: 'NAO_REALIZADA' }] })).toBeNull();
    expect(cargaQueContaComoReferencia({ carga: null, concluida: true })).toBeNull();
    expect(cargaQueContaComoReferencia(undefined)).toBeNull();
  });
});

describe('dupla progressão da série de trabalho (N16)', () => {
  const ultima = { carga: 75, repeticoes: 5, data: '2026-11-02' };
  const comUltima = (series: Serie[], passo: number, unidade: 'kg' | 'lb' = 'kg', manual = false) =>
    calcularCargasDoExercicio(exercicio(series), 75, {}, { arredondamentoKg: passo, tipoTrabalho: 'WS', ultima, cargaManual: manual, unidade });

  it('meta exata batida: sobe 1 passo (0,25, 0,5, 1 e 2,5 kg) e volta ao piso das repetições', () => {
    const serie5 = serie('w', 'WORKING', { repsMin: 5, repsMax: 5, carga: carga('CARGA_TRABALHO') });
    const faixa = serie('w', 'WORKING', { repsMin: 4, repsMax: 5, carga: carga('CARGA_TRABALHO') });
    for (const passo of [0.25, 0.5, 1, 2.5]) {
      const [exata] = comUltima([serie5], passo);
      expect(exata.sugestao).toBe(arredondar(75 + passo, passo));
      expect(exata.sugestaoReps).toBe(5);
      expect(exata.progressao).toBe('SUBIR_CARGA');
      expect(exata.incrementoKg).toBeCloseTo(passo, 5);
      const [deFaixa] = comUltima([faixa], passo);
      expect(deFaixa.sugestao).toBe(arredondar(75 + passo, passo));
      expect(deFaixa.sugestaoReps).toBe(4);
    }
  });

  it('meta 6 a 8 ainda não batida: mantém 75 kg e sugere a próxima repetição, sem passar do topo', () => {
    const faixa = (feita: number) => calcularProgressaoDeTrabalho(
      serie('w', 'WORKING', { repsMin: 6, repsMax: 8, carga: carga('CARGA_TRABALHO') }),
      { carga: 75, repeticoes: feita }, 2.5);
    expect(faixa(5)).toMatchObject({ sugestaoKg: 75, incrementoKg: 0, sugestaoReps: 6, progressao: 'BUSCAR_REPS' });
    expect(faixa(6)).toMatchObject({ sugestaoReps: 7 });
    expect(faixa(7)).toMatchObject({ sugestaoReps: 8 });
    expect(faixa(8)).toMatchObject({ sugestaoKg: 77.5, sugestaoReps: 6, progressao: 'SUBIR_CARGA' });
  });

  it('sem última carga, com base digitada, AMRAP ou técnica: não sobe sozinho', () => {
    const ws5 = serie('w', 'WORKING', { repsMin: 5, repsMax: 5, carga: carga('CARGA_TRABALHO') });
    expect(calcularCargasDoExercicio(exercicio([ws5]), null, {}, CONFIG)[0].sugestao).toBeNull();
    expect(comUltima([ws5], 2.5, 'kg', true)[0]).toMatchObject({ sugestao: 75, progressao: null, sugestaoReps: null });
    const amrap = serie('a', 'WORKING', { repsMin: null, repsMax: null, amrap: true, carga: carga('CARGA_TRABALHO') });
    expect(calcularProgressaoDeTrabalho(amrap, ultima, 2.5)).toBeNull();
    const cluster = serie('c', 'WORKING', { repsMin: 6, repsMax: 8, carga: carga('CARGA_TRABALHO'), tecnica: tecnica('CLUSTER', { blocos: [4, 2], pausaSegundos: 15 }) });
    expect(calcularProgressaoDeTrabalho(cluster, ultima, 2.5)).toBeNull();
  });

  it('em libras sobe 1 passo da tela e a diferença volta a kg', () => {
    const [r] = comUltima([serie('w', 'WORKING', { repsMin: 5, repsMax: 5, carga: carga('CARGA_TRABALHO') })], 2.5, 'lb');
    const esperado = telaParaKg((kgParaTela(75, 'lb') as number) + passoNaTela(2.5, 'lb'), 'lb');
    expect(r.sugestao).toBe(esperado);
    expect(r.sugestaoReps).toBe(5);
    expect(r.progressao).toBe('SUBIR_CARGA');
  });

  it('o % da WS antes do ✓ continua na última carga, sem o incremento', () => {
    const series = [
      serie('w', 'WORKING', { repsMin: 5, repsMax: 5, carga: carga('CARGA_TRABALHO') }),
      backOff('b', 80),
    ];
    const r = comUltima(series, 2.5);
    expect(r[0].sugestao).toBe(77.5);
    expect(r[1].sugestao).toBe(60);
    expect(r[1].referencia).toEqual({ valor: 75, origem: 'BASE_DO_DIA' });
    expect(textoDaOrigem(r[0], { baseDaUltimaVez: true, arredondamentoKg: 2.5 })).toBe('meta batida na última vez (+2,5 kg pelo arredondamento da metodologia)');
    const buscando = calcularCargasDoExercicio(exercicio([
      serie('w', 'WORKING', { repsMin: 6, repsMax: 8, carga: carga('CARGA_TRABALHO') }),
    ]), 75, {}, { arredondamentoKg: 2.5, tipoTrabalho: 'WS', ultima, unidade: 'kg' });
    expect(textoDaOrigem(buscando[0], { baseDaUltimaVez: true })).toBe('mesma carga da última vez · busque atingir a meta de repetições');
  });

  it('no mesmo dia, a maior carga vence e, no empate, mais repetições', () => {
    const dia = '2026-11-02';
    const base = { carga: 75, repeticoes: 4, data: dia };
    expect(melhorUltimaCarga(base, { carga: 75, repeticoes: 6, data: dia }).repeticoes).toBe(6);
    expect(melhorUltimaCarga({ carga: 75, repeticoes: 6, data: dia }, base).repeticoes).toBe(6);
    expect(melhorUltimaCarga(base, { carga: 80, repeticoes: 2, data: dia }).carga).toBe(80);
    expect(melhorUltimaCarga(base, { carga: 70, repeticoes: 12, data: dia }).carga).toBe(75);
    expect(melhorUltimaCarga(base, { carga: 60, repeticoes: 10, data: '2026-11-09' }).data).toBe('2026-11-09');
  });
});
