import { CONFIGURACAO_PADRAO } from './metodologiaPadrao';
import type { Configuracao, ConteudoTreino, ExercicioPlano, Serie } from '../api/tipos';
import { agrupar, descreverGrupo, descreverSeries, rotuloDoTipoDaSerie, tituloDoGrupoDeSeries } from './agrupamento';
import { composicaoDasSeries } from './receitasDeSeries';
import { previaDoGrupo } from './resumoDaSerie';
import { localizar, uidsComProblema } from './caminhos';
import { carga, exercicio, grupo, rir, serie as serieDeTeste, sessao as sessaoDeTeste } from './exemplosDeTreino.apoioTeste';
import {
  adicionarSerie,
  alterarBlocoDeCardio,
  alterarGrupo,
  alterarGrupoComANova,
  alterarPercentuais,
  alterarRirDaSerie,
  aplicarReceitaDePlano,
  cargaDoModo,
  comModalidade,
  comUidsNovos,
  duplicarSerie,
  exercicioComUidsNovos,
  LIMITE_SERIES,
  modosDeCarga,
  motivoParaAcrescentar,
  mover,
  moverExercicio,
  moverGrupo,
  mudarQuantidade,
  normalizarTreino,
  novaSerie,
  novaSerieDeCardio,
  novaSessao,
  novoExercicio,
  remover,
  removerExercicio,
  removerGrupo,
  resumoDaSessao,
  rotuloDaSessao,
  sessaoComUidsNovos,
  sessaoSelecionadaDepois,
  seriesComReceita,
  seriesDaReceita,
  seriesParaReceita,
  substituir,
  tecnicaVazia,
  trocaApagaSeries,
  unidadeDaModalidade,
} from './editorTreino';

let mockContador = 0;
jest.mock('./uid', () => ({ novoUid: () => `uid-${++mockContador}` }));

/** Metodologia padrão, sem o esforço da série de trabalho (os textos dos testes ficam sem " · 1 RIR"). */
const CONFIG: Configuracao = {
  ...CONFIGURACAO_PADRAO,
  tipos: CONFIGURACAO_PADRAO.tipos.map((t) => (t.codigo === 'WORKING' ? { ...t, esforcoPadrao: null } : t)),
};
const semFaixas: Configuracao = { ...CONFIG, tipos: CONFIG.tipos.map((t) => ({ ...t, repeticoes: null })) };
const serie = (uid: string, tipo: string | null, min: number | null, max: number | null, extra: Partial<Serie> = {}): Serie => serieDeTeste(uid, { tipo, repsMin: min, repsMax: max, carga: null, ...extra });
const fs = (uid: string, p: number, pMax: number | null = null) => serie(uid, 'FEEDER', 3, 3, { carga: carga('PERCENTUAL_WS', p, pMax) });
const ws = (uid: string) => serie(uid, 'WORKING', 3, 6, { carga: carga('CARGA_TRABALHO') });
const backOff = (uid: string) => serie(uid, 'BACK_OFF', 6, 8, { carga: carga('PERCENTUAL_WS', 85) });

const percentuais = (series: Serie[]) => series.map((s) => [s.carga?.percentualMin ?? null, s.carga?.percentualMax ?? null]);

beforeEach(() => {
  mockContador = 0;
});

describe('forma de carga no editor', () => {
  const valores = (papel?: Parameters<typeof modosDeCarga>[1]) => modosDeCarga(CONFIG, papel).map((o) => o.valor);

  it('o rótulo diz a base pelo nome da série de trabalho e a unidade da carga fixa', () => {
    const rotulo = (m: ReturnType<typeof modosDeCarga>, valor: string) => m.find((o) => o.valor === valor)?.rotulo;
    expect(rotulo(modosDeCarga(CONFIG), 'PERCENTUAL_WS')).toBe('% da WS');
    expect(rotulo(modosDeCarga(CONFIG), 'CARGA_TRABALHO')).toBe('Carga de trabalho (WS)');
    expect(rotulo(modosDeCarga(CONFIG), 'CARGA_FIXA')).toBe('Carga fixa (kg)');
    expect(rotulo(modosDeCarga(CONFIG, null, 'lb'), 'CARGA_FIXA')).toBe('Carga fixa (lb)');
    expect(rotulo(modosDeCarga(CONFIG), 'NENHUMA')).toBe('Sem sugestão de carga');
    expect(rotulo(modosDeCarga(null), 'PERCENTUAL_WS')).toBe('% da WS');
  });

  it('cada papel oferece só as formas dele, na ordem', () => {
    expect(valores('AQUECIMENTO')).toEqual(['PERCENTUAL_WS', 'CARGA_FIXA']);
    expect(valores('PREPARACAO')).toEqual(['PERCENTUAL_WS', 'CARGA_FIXA']);
    expect(valores('TRABALHO')).toEqual(['CARGA_TRABALHO', 'ACIMA_DA_ANTERIOR', 'CARGA_FIXA']);
    expect(valores('POS_TRABALHO')).toEqual(['PERCENTUAL_WS', 'CARGA_FIXA']);
  });

  it('papel "Outro" ou sem papel oferece as cinco formas, sem repetir', () => {
    for (const papel of [undefined, null, 'OUTRO'] as const) {
      expect(new Set(valores(papel))).toEqual(new Set(['CARGA_TRABALHO', 'PERCENTUAL_WS', 'ACIMA_DA_ANTERIOR', 'CARGA_FIXA', 'NENHUMA']));
      expect(valores(papel)).toHaveLength(5);
    }
  });

  it('cargaDoModo: sem carga é nulo; as outras formas nascem sem número', () => {
    expect(cargaDoModo('NENHUMA')).toBeNull();
    expect(cargaDoModo('PERCENTUAL_WS')).toEqual({ modo: 'PERCENTUAL_WS', percentualMin: null, percentualMax: null });
    expect(cargaDoModo('CARGA_FIXA')).toEqual({ modo: 'CARGA_FIXA', percentualMin: null, percentualMax: null, valorKg: null });
  });
});

describe('RIR de uma série (alterarRirDaSerie)', () => {
  const lista = () => [{ ...ws('a'), esforco: rir(2) }, { ...ws('b'), esforco: null }, novaSerieDeCardio()];

  it('põe o RIR na série escolhida, mesmo sem esforço antes, e não mexe nas outras', () => {
    const novas = alterarRirDaSerie(lista(), 1, 0);
    expect(novas[1].esforco).toEqual({ rir: 0, rpe: null });
    expect(novas[0].esforco).toEqual(rir(2));
  });

  it('troca o RPE que houvesse (RIR e RPE nunca juntos) e null tira o esforço', () => {
    const comRpe = [{ ...ws('a'), esforco: { rir: null, rpe: 8 } }];
    expect(alterarRirDaSerie(comRpe, 0, 1)[0].esforco).toEqual({ rir: 1, rpe: null });
    expect(alterarRirDaSerie(lista(), 0, null)[0].esforco).toBeNull();
  });

  it('índice fora da lista e série de cardio não mudam', () => {
    const l = lista();
    expect(alterarRirDaSerie(l, 9, 1)).toEqual(l);
    expect(alterarRirDaSerie(l, 2, 1)[2]).toEqual(l[2]);
  });
});

describe('agrupamento', () => {
  it('junta séries consecutivas iguais como no PDF', () => {
    const series = [fs('a', 50), fs('b', 70), fs('c', 85), ws('d'), backOff('e'), backOff('f')];
    expect(descreverSeries(series, CONFIG)).toEqual(['3x3 - FS 50% · 70% · 85% da WS', '1x3 a 6 - WS', '2x6 a 8 - Back off 85% da WS']);
    expect(agrupar(series).map((g) => g.inicio)).toEqual([0, 3, 4]);
  });

  it('série por tempo (sem repetições) fica sem faixa', () => {
    const tempo = serie('x', 'WARM_UP', null, null);
    expect(descreverGrupo(agrupar([tempo])[0], CONFIG)).toBe('1x - Aquecimento');
  });
});

describe('série nova', () => {
  it('sem tipo, é a de trabalho da metodologia, com repetições, carga e esforço do tipo', () => {
    const s = novaSerie(CONFIGURACAO_PADRAO);
    expect(s).toMatchObject({ tipo: 'WORKING', repsMin: 3, repsMax: 6, carga: { modo: 'CARGA_TRABALHO' }, esforco: { rir: 0 }, tecnica: null, cardio: null });
    expect(s.uid).toBe('uid-1');
  });

  it('sem metodologia usa a padrão; faixa só se o tipo tiver', () => {
    expect(novaSerie(null)).toMatchObject({ tipo: 'WORKING', repsMin: 3, repsMax: 6 });
    expect(novaSerie(semFaixas)).toMatchObject({ tipo: 'WORKING', repsMin: null, repsMax: null });
  });

  it('preparação nasce com a regra de 1 série; aquecimento nasce sem carga', () => {
    expect(novaSerie(CONFIG, 'FEEDER').carga).toMatchObject({ modo: 'PERCENTUAL_WS', percentualMin: 85, percentualMax: null });
    expect(novaSerie(CONFIG, 'WARM_UP')).toMatchObject({ carga: null, esforco: null, repsMin: 10, repsMax: 15 });
    expect(novaSerie(CONFIGURACAO_PADRAO, 'BACK_OFF')).toMatchObject({ repsMin: 6, repsMax: 8, carga: { modo: 'PERCENTUAL_WS', percentualMin: 85 }, esforco: { rir: 0 } });
  });

  it('tipo fora da metodologia nasce em carga de trabalho, sem inventar repetição', () => {
    expect(novaSerie(CONFIG, 'PIRAMIDE')).toMatchObject({ tipo: 'PIRAMIDE', repsMin: null, repsMax: null, carga: { modo: 'CARGA_TRABALHO' }, esforco: null });
  });

  it('a técnica nasce com o padrão da metodologia', () => {
    expect(novaSerie(CONFIG, 'WORKING', null, 'REST_PAUSE').tecnica).toMatchObject({ tipo: 'REST_PAUSE', pausaSegundos: 20, pausas: 1 });
    expect(novaSerie(CONFIG, 'WORKING', null, 'MYO_REPS').tecnica).toMatchObject({ tipo: 'MYO_REPS', pausaRespiracoes: 5 });
    expect(novaSerie(CONFIG, 'WORKING', null, 'PARTIAL_REPS').tecnica).toMatchObject({ regiao: 'LIVRE' });
  });

  it('exercício de cardio dá série de cardio, sem tipo, repetições, carga, esforço nem técnica', () => {
    expect(novaSerie(CONFIG, undefined, 'CARDIO')).toEqual({ ...novaSerieDeCardio(), uid: expect.any(String) });
    expect(novaSerieDeCardio()).toMatchObject({ tipo: null, repsMin: null, repsMax: null, carga: null, esforco: null, tecnica: null, cardio: { duracaoMin: null } });
  });

  it('tecnicaVazia tem os 13 campos', () => {
    expect(Object.keys(tecnicaVazia('CLUSTER')).sort()).toEqual(
      ['tipo', 'pausaSegundos', 'pausaRespiracoes', 'pausas', 'blocos', 'quedas', 'reducaoPercentual', 'repsPorQueda', 'miniSeries', 'repsPorMiniSerie', 'repsParciais', 'regiao', 'repsAssistidas'].sort(),
    );
  });
});

describe('editor de treino', () => {
  it('FS de 3 para 2 reaplica a regra da consultoria (70 e 85 a 90)', () => {
    const series = [fs('a', 50), fs('b', 70), fs('c', 85, 90), ws('d')];
    const novas = mudarQuantidade(series, agrupar(series)[0], 2, CONFIG);
    expect(percentuais(novas)).toEqual([[70, null], [85, 90], [null, null]]);
    expect(novas.map((s) => s.uid)).toEqual(['a', 'b', 'd']);
  });

  it('FS de 2 para 3 cria série com uid novo e aplica 50/70/85 a 90', () => {
    const series = [fs('a', 70), fs('b', 85, 90), ws('d')];
    const novas = mudarQuantidade(series, agrupar(series)[0], 3, CONFIG);
    expect(percentuais(novas)).toEqual([[50, null], [70, null], [85, 90], [null, null]]);
    expect(novas[2].uid).toBe('uid-1');
  });

  it('aumentar um grupo que não é de preparação só copia a última série', () => {
    const series = [ws('d')];
    const novas = mudarQuantidade(series, agrupar(series)[0], 2, CONFIG);
    expect(novas).toHaveLength(2);
    expect(novas[1]).toEqual({ ...ws('d'), uid: 'uid-1' });
  });

  it('mudar a faixa altera o grupo todo e não inventa repetição', () => {
    const series = [backOff('e'), backOff('f')];
    const novas = alterarGrupo(series, agrupar(series)[0], { repsMin: 8, repsMax: 10 }, CONFIG);
    expect(novas.map((s) => [s.repsMin, s.repsMax])).toEqual([[8, 10], [8, 10]]);
    expect(novas.map((s) => s.uid)).toEqual(['e', 'f']);
  });

  it('AMRAP tira as repetições, e informar repetições tira o AMRAP', () => {
    const series = [ws('a')];
    const amrap = alterarGrupo(series, agrupar(series)[0], { amrap: true }, CONFIG);
    expect(amrap[0]).toMatchObject({ amrap: true, repsMin: null, repsMax: null });
    const volta = alterarGrupo(amrap, agrupar(amrap)[0], { repsMin: 5, repsMax: 8 }, CONFIG);
    expect(volta[0]).toMatchObject({ amrap: null, repsMin: 5, repsMax: 8 });
    expect(alterarGrupo(amrap, agrupar(amrap)[0], { amrap: false }, CONFIG)[0].amrap).toBeNull();
  });

  it('trocar o tipo para o de preparação vira % da regra (e tira o esforço)', () => {
    const series = [ws('a'), ws('b')];
    const novas = alterarGrupo(series, agrupar(series)[0], { tipo: 'FEEDER' }, CONFIG);
    expect(novas.map((s) => s.tipo)).toEqual(['FEEDER', 'FEEDER']);
    expect(novas.map((s) => s.carga?.modo)).toEqual(['PERCENTUAL_WS', 'PERCENTUAL_WS']);
    expect(percentuais(novas)).toEqual([[70, null], [85, 90]]);
    expect(novas.map((s) => [s.repsMin, s.repsMax])).toEqual([[3, 5], [3, 5]]);
  });

  it('trocar o tipo preenche as repetições, a carga e o esforço do tipo novo; tipo sem faixa mantém as repetições', () => {
    const series = [{ ...ws('a'), esforco: rir(1) }];
    const grupoUnico = agrupar(series)[0];
    const backOffNovo = alterarGrupo(series, grupoUnico, { tipo: 'BACK_OFF' }, CONFIGURACAO_PADRAO)[0];
    expect(backOffNovo).toMatchObject({ tipo: 'BACK_OFF', repsMin: 6, repsMax: 8, esforco: { rir: 0 } });
    expect(backOffNovo.carga).toMatchObject({ modo: 'PERCENTUAL_WS', percentualMin: 85 });
    // Tipo fora da metodologia: só muda o código.
    expect(alterarGrupo(series, grupoUnico, { tipo: 'PIRAMIDE' }, CONFIG)[0]).toMatchObject({ tipo: 'PIRAMIDE', repsMin: 3, repsMax: 6, carga: { modo: 'CARGA_TRABALHO' } });
  });

  it('trocar a forma de carga parte do padrão do tipo quando ele é dessa forma', () => {
    const series = [backOff('a')];
    const trabalho = alterarGrupo(series, agrupar(series)[0], { modo: 'CARGA_TRABALHO' }, CONFIG);
    expect(trabalho[0].carga).toEqual({ modo: 'CARGA_TRABALHO', percentualMin: null, percentualMax: null });
    const devolta = alterarGrupo(trabalho, agrupar(trabalho)[0], { modo: 'PERCENTUAL_WS' }, CONFIG);
    expect(devolta[0].carga).toMatchObject({ modo: 'PERCENTUAL_WS', percentualMin: 85 });
    const sem = alterarGrupo(series, agrupar(series)[0], { modo: 'NENHUMA' }, CONFIG);
    expect(sem[0].carga).toBeNull();
  });

  it('pós-trabalho que vira % da WS sem padrão no tipo parte dos 85%', () => {
    const semPadrao: Configuracao = { ...CONFIG, tipos: CONFIG.tipos.map((t) => (t.codigo === 'BACK_OFF' ? { ...t, cargaPadrao: cargaDoModo('CARGA_TRABALHO')! } : t)) };
    const series = [backOff('a')];
    const fixa = alterarGrupo(series, agrupar(series)[0], { modo: 'CARGA_FIXA' }, semPadrao);
    const volta = alterarGrupo(fixa, agrupar(fixa)[0], { modo: 'PERCENTUAL_WS' }, semPadrao);
    expect(volta[0].carga).toMatchObject({ modo: 'PERCENTUAL_WS', percentualMin: 85 });
  });

  it('valores da carga do grupo e esforço (RIR ou RPE, nunca os dois)', () => {
    const series = [backOff('a'), backOff('b')];
    const g = agrupar(series)[0];
    const p = alterarGrupo(series, g, { carga: { percentualMin: 80, percentualMax: 90 } }, CONFIG);
    expect(percentuais(p)).toEqual([[80, 90], [80, 90]]);
    const e = alterarGrupo(series, g, { esforco: { rir: null, rpe: 8.5 } }, CONFIG);
    expect(e.map((s) => s.esforco)).toEqual([{ rir: null, rpe: 8.5 }, { rir: null, rpe: 8.5 }]);
    expect(alterarGrupo(e, agrupar(e)[0], { esforco: null }, CONFIG).map((s) => s.esforco)).toEqual([null, null]);
  });

  it('cluster mantém as repetições iguais à soma dos blocos', () => {
    const series = [ws('a')];
    const novas = alterarGrupo(series, agrupar(series)[0], { tecnica: { ...tecnicaVazia('CLUSTER'), blocos: [4, 2], pausaSegundos: 15 } }, CONFIG);
    expect(novas[0]).toMatchObject({ repsMin: 6, repsMax: 6, amrap: null });
  });

  it('cluster sem blocos válidos não guarda o total anterior', () => {
    const series = [ws('a')];
    const novas = alterarGrupo(series, agrupar(series)[0], { tecnica: { ...tecnicaVazia('CLUSTER'), blocos: null, pausaSegundos: 15 } }, CONFIG);
    expect(novas[0]).toMatchObject({ repsMin: null, repsMax: null, amrap: null });
  });

  it('prescrição de cardio e alvo extra', () => {
    const series = [novaSerieDeCardio()];
    const c = alterarGrupo(series, agrupar(series)[0], { cardio: { duracaoMin: 30, zona: 2 }, alvoExtra: 'Leve' }, CONFIG);
    expect(c[0]).toMatchObject({ cardio: { duracaoMin: 30, zona: 2, intervalos: null }, alvoExtra: 'Leve' });
    expect(alterarGrupo(c, agrupar(c)[0], { alvoExtra: '   ' }, CONFIG)[0].alvoExtra).toBeNull();
  });

  it('faixa de % de uma série só mantém o % ou vira % da série de trabalho', () => {
    const series = [backOff('x'), ws('w')];
    const a = alterarPercentuais(series, 0, 10, 20);
    expect(a[0].carga).toMatchObject({ modo: 'PERCENTUAL_WS', percentualMin: 10, percentualMax: 20 });
    const b = alterarPercentuais(series, 1, 70, null);
    expect(b[1].carga).toMatchObject({ modo: 'PERCENTUAL_WS', percentualMin: 70, percentualMax: null });
  });

  it('mover troca vizinhos e ignora os limites; substituir e remover não mexem nas outras posições', () => {
    expect(mover([1, 2, 3], 0, 1)).toEqual([2, 1, 3]);
    expect(mover([1, 2, 3], 0, -1)).toEqual([1, 2, 3]);
    expect(substituir([1, 2, 3], 1, 9)).toEqual([1, 9, 3]);
    expect(remover([1, 2, 3], 1)).toEqual([1, 3]);
  });
});

describe('adicionar e reordenar séries (reunião de 17/10)', () => {
  it('FS adicionado depois da WS fica num grupo próprio, com a regra de 1 série, e sobe para antes dela', () => {
    const comFs = adicionarSerie([ws('a')], CONFIG, 'FEEDER');
    expect(descreverSeries(comFs, CONFIG)).toEqual(['1x3 a 6 - WS', '1x3 a 5 - FS 85% da WS']);
    const reordenado = moverGrupo(comFs, 1, -1);
    expect(descreverSeries(reordenado, CONFIG)).toEqual(['1x3 a 5 - FS 85% da WS', '1x3 a 6 - WS']);
    expect(reordenado.map((s) => s.uid)).toEqual([comFs[1].uid, 'a']);
  });

  it('série igual ao último grupo soma a ele pelo mesmo caminho do "+", com a regra de preparação', () => {
    const resultado = adicionarSerie([fs('a', 70), fs('b', 85, 90)], CONFIG, 'FEEDER');
    expect(descreverSeries(resultado, CONFIG)).toEqual(['3x3 - FS 50% · 70% · 85% a 90% da WS']);
    expect(resultado.slice(0, 2).map((s) => s.uid)).toEqual(['a', 'b']);
  });

  it('"+ Nova série" somada ao bloco igual: trocar o tipo ou a técnica vale só para ela (27/11)', () => {
    const antes = [ws('a')];
    const comNova = adicionarSerie(antes, CONFIG);
    const [bloco] = agrupar(comNova);
    const nova = comNova[1].uid;
    expect(bloco.series).toHaveLength(2);
    const fsSo = alterarGrupoComANova(comNova, bloco, { tipo: 'FEEDER' }, CONFIG, nova);
    expect(fsSo.series[0]).toEqual(antes[0]);
    expect(fsSo.series[1]).toMatchObject({ uid: nova, tipo: 'FEEDER' });
    expect(fsSo.abrir).toBe(nova);
    const cluster = alterarGrupoComANova(comNova, bloco, { tecnica: { tipo: 'CLUSTER', blocos: [4, 4], pausaSegundos: 15 } }, CONFIG, nova);
    expect(cluster.series[0]).toEqual(antes[0]);
    expect(cluster.series[1].tecnica?.tipo).toBe('CLUSTER');
    // Repetições seguem o bloco; sem a nova (outro bloco aberto), o tipo também.
    expect(alterarGrupoComANova(comNova, bloco, { repsMin: 8, repsMax: 10 }, CONFIG, nova).series.map((x) => x.repsMax)).toEqual([10, 10]);
    const semNova = alterarGrupoComANova(comNova, bloco, { tipo: 'FEEDER' }, CONFIG, null);
    expect(semNova.series.map((x) => x.tipo)).toEqual(['FEEDER', 'FEEDER']);
    expect(semNova.abrir).toBe('a');
  });

  it('sem tipo, a série nova é a de trabalho', () => {
    expect(adicionarSerie([], CONFIG).map((s) => s.tipo)).toEqual(['WORKING']);
  });

  it('tipo fora da metodologia é aceito: a série nasce com ele', () => {
    const [nova] = adicionarSerie([], CONFIG, 'PIRAMIDE', null);
    expect(nova.tipo).toBe('PIRAMIDE');
  });

  it('exercício de cardio recebe série de cardio', () => {
    const [nova] = adicionarSerie([], CONFIG, undefined, null, 'CARDIO');
    expect(nova).toMatchObject({ tipo: null, cardio: expect.any(Object) });
  });

  it('o limite de séries vale para o exercício todo', () => {
    const muitas = Array.from({ length: LIMITE_SERIES - 1 }, (_, i) => ws(`w${i}`));
    const series = [fs('a', 85), ...muitas];
    expect(adicionarSerie(series, CONFIG, 'BACK_OFF')).toBe(series);
    expect(mudarQuantidade(series, agrupar(series)[0], 2, CONFIG)).toBe(series);
  });

  it('mover fora dos limites devolve a mesma lista', () => {
    const series = [fs('a', 85), ws('b')];
    expect(moverGrupo(series, 0, -1)).toBe(series);
    expect(moverGrupo(series, 1, 1)).toBe(series);
  });

  it('o descanso vale para todas as séries do grupo', () => {
    const series = [ws('a'), ws('b'), backOff('c')];
    const resultado = alterarGrupo(series, agrupar(series)[0], { descansoSegundos: 120 }, CONFIG);
    expect(resultado.map((s) => s.descansoSegundos)).toEqual([120, 120, null]);
  });
});

describe('receita num exercício que já tem séries (C81)', () => {
  const daReceita = () => seriesDaReceita({ series: [{ tipo: 'WORKING', repsMin: 3, repsMax: 6 }, { tipo: 'BACK_OFF', repsMin: 6, repsMax: 8 }] });

  it('sem séries, as da receita entram nos dois modos', () => {
    const novas = daReceita();
    expect(seriesComReceita([], novas, 'substituir')).toEqual(novas);
    expect(seriesComReceita([], novas, 'acrescentar')).toEqual(novas);
  });

  it('substituir troca as séries; acrescentar põe as da receita depois das existentes, na ordem', () => {
    const atuais = [fs('a', 50), ws('b')];
    const novas = daReceita();
    expect(seriesComReceita(atuais, novas, 'substituir')).toEqual(novas);
    const juntas = seriesComReceita(atuais, novas, 'acrescentar');
    expect(juntas.map((s) => s.uid)).toEqual(['a', 'b', 'uid-1', 'uid-2']);
    expect(juntas.map((s) => s.tipo)).toEqual(['FEEDER', 'WORKING', 'WORKING', 'BACK_OFF']);
  });

  it('os uids acrescentados são novos, distintos entre si e dos existentes, mesmo com a mesma receita duas vezes', () => {
    const uma = seriesComReceita([ws('b')], daReceita(), 'acrescentar');
    const duas = seriesComReceita(uma, daReceita(), 'acrescentar');
    expect(new Set(duas.map((s) => s.uid)).size).toBe(duas.length);
    expect(duas).toHaveLength(5);
  });

  it('não altera a lista de antes: o Desfazer volta a ela', () => {
    const atuais = [fs('a', 50), ws('b')];
    const antes = JSON.parse(JSON.stringify(atuais)) as Serie[];
    seriesComReceita(atuais, daReceita(), 'acrescentar');
    seriesComReceita(atuais, daReceita(), 'substituir');
    expect(atuais).toEqual(antes);
  });

  it(`acrescentar até ${LIMITE_SERIES} séries vale; passar disso devolve a mesma lista e dá o motivo`, () => {
    const atuais = Array.from({ length: LIMITE_SERIES - 2 }, (_, i) => ws(`w${i}`));
    expect(motivoParaAcrescentar(atuais.length, 2)).toBeUndefined();
    expect(seriesComReceita(atuais, daReceita(), 'acrescentar')).toHaveLength(LIMITE_SERIES);
    const uma = [...atuais, ws('x')];
    expect(seriesComReceita(uma, daReceita(), 'acrescentar')).toBe(uma);
    expect(motivoParaAcrescentar(uma.length, 2)).toBe(`Passaria de ${LIMITE_SERIES} séries, o máximo: o exercício tem ${LIMITE_SERIES - 1} e a receita traz 2.`);
    // Substituir não soma: continua valendo com o exercício cheio.
    expect(seriesComReceita(uma, daReceita(), 'substituir')).toHaveLength(2);
  });
});

describe('receitas de séries e uids', () => {
  /** "WS + 2 Back off". */
  const receita = () => ({
    series: [
      { tipo: 'WORKING', repsMin: 3, repsMax: 6, carga: { modo: 'CARGA_TRABALHO' }, esforco: { rir: 0 } },
      { tipo: 'BACK_OFF', repsMin: 6, repsMax: 8, carga: { modo: 'PERCENTUAL_WS', percentualMin: 85 }, esforco: { rir: 0 } },
      { tipo: 'BACK_OFF', repsMin: 6, repsMax: 8, carga: { modo: 'PERCENTUAL_WS', percentualMin: 85 }, esforco: { rir: 0 } },
    ],
  });

  it('ganha uids novos e não altera a receita original', () => {
    const r = receita();
    const series = seriesDaReceita(r);
    expect(series.map((s) => s.uid)).toEqual(['uid-1', 'uid-2', 'uid-3']);
    expect(series[0]).toMatchObject({ tipo: 'WORKING', amrap: null, tecnica: null, cardio: null, alvoExtra: null });
    expect(series[1].carga).toEqual({ modo: 'PERCENTUAL_WS', percentualMin: 85, percentualMax: null });
    expect(Object.keys(r.series[0])).not.toContain('uid');
  });

  it('aplicar a mesma receita duas vezes não duplica uid', () => {
    const r = receita();
    const todos = [...seriesDaReceita(r), ...seriesDaReceita(r)].map((s) => s.uid);
    expect(new Set(todos).size).toBe(6);
  });

  it('volta sem uids ao salvar e pode ser aplicada de novo', () => {
    const series = seriesDaReceita(receita());
    const salva = seriesParaReceita(series).series;
    expect(salva.map((s) => 'uid' in s)).toEqual([false, false, false]);
    const reaplicada = seriesDaReceita(JSON.parse(JSON.stringify({ series: salva })));
    expect(reaplicada.map((s) => s.tipo)).toEqual(['WORKING', 'BACK_OFF', 'BACK_OFF']);
    expect(reaplicada[0].uid).not.toBe(series[0].uid);
  });

  it('receita antiga sem os campos novos vira série completa', () => {
    const series = seriesDaReceita({ series: [{ tipo: 'WORKING', repsMin: 3, repsMax: 6 }] });
    expect(series[0]).toEqual({
      uid: 'uid-1',
      tipo: 'WORKING',
      repsMin: 3,
      repsMax: 6,
      amrap: null,
      carga: null,
      esforco: null,
      descansoSegundos: null,
      tecnica: null,
      cardio: null,
      alvoExtra: null,
    });
    expect(seriesDaReceita(null)).toEqual([]);
  });

  it('série de cardio da receita leva só a prescrição de cardio', () => {
    const [c] = seriesDaReceita({ series: [{ tipo: 'WORKING', repsMin: 3, carga: { modo: 'CARGA_TRABALHO' }, cardio: { duracaoMin: 20 } }] });
    expect(c).toMatchObject({ tipo: null, repsMin: null, carga: null, esforco: null, tecnica: null, cardio: { duracaoMin: 20 } });
  });
});

describe('receita de semana e cópia com uids novos', () => {
  const conteudoComGrupos = (): ConteudoTreino => ({
    objetivo: 'Hipertrofia',
    orientacoes: null,
    sessoes: [
      sessaoDeTeste(
        's1',
        [
          exercicio('e1', { grupoUid: 'g1', series: [ws('a'), backOff('b')] }),
          exercicio('e2', { grupoUid: 'g1', series: [ws('c')] }),
          exercicio('e3', { series: [ws('d')] }),
        ],
        [grupo('g1', 'SUPERSET')],
      ),
    ],
  });

  it('receita de semana troca as sessões e mantém objetivo e orientações', () => {
    const atual = normalizarTreino({ objetivo: 'Secar', orientacoes: 'Notas', sessoes: [] });
    const novo = aplicarReceitaDePlano(atual, { sessoes: [{ nome: 'Treino A', diaSemana: 1, tipo: 'TREINO', exercicios: [] }] });
    expect(novo.objetivo).toBe('Secar');
    expect(novo.orientacoes).toBe('Notas');
    expect(novo.sessoes.map((s) => s.nome)).toEqual(['Treino A']);
    expect(novo.sessoes[0].uid).toMatch(/^uid-/);
    expect(novo.sessoes[0].grupos).toEqual([]);
  });

  it('receita separada por semanas traz só a Semana 1, com uids novos e sem semanas no resultado', () => {
    const atual = normalizarTreino({ objetivo: 'Secar', sessoes: [] });
    const receita = { sessoes: [], semanas: [
      { sessoes: [{ uid: 'w1', nome: 'Treino A', diaSemana: 1, tipo: 'TREINO', exercicios: [] }] },
      { sessoes: [{ uid: 'w2', nome: 'Treino B', diaSemana: 2, tipo: 'TREINO', exercicios: [] }] },
    ] };
    const novo = aplicarReceitaDePlano(atual, receita);
    expect(novo.sessoes.map((s) => s.nome)).toEqual(['Treino A']);
    expect(novo.sessoes[0].uid).not.toBe('w1');
    expect(novo.semanas).toBeUndefined();
    expect(novo.objetivo).toBe('Secar');
  });

  it('os grupos e o grupoUid dos exercícios acompanham os uids novos', () => {
    const copia = comUidsNovos(conteudoComGrupos());
    const [s] = copia.sessoes;
    expect(s.uid).not.toBe('s1');
    const novoGrupo = s.grupos[0];
    expect(novoGrupo.uid).not.toBe('g1');
    expect(novoGrupo.tecnica).toBe('SUPERSET');
    expect(s.exercicios.map((e) => e.grupoUid)).toEqual([novoGrupo.uid, novoGrupo.uid, null]);
    const [a, b] = s.exercicios[0].series;
    expect(a.uid).not.toBe('a');
    expect(b.uid).not.toBe('b');
    // O original não muda.
    expect(conteudoComGrupos().sessoes[0].grupos[0].uid).toBe('g1');
  });

  it('normalizar mantém as alternativas do exercício (senão o editor as apagaria ao salvar e o aluno não as veria) e não cria a chave vazia', () => {
    const alternativas = [{ exercicioId: 'leg', nome: 'Leg press', videoUrl: null }];
    const n = normalizarTreino({ sessoes: [{ uid: 's', exercicios: [{ uid: 'e1', alternativas }, { uid: 'e2', alternativas: [] }, { uid: 'e3' }] }] });
    const [e1, e2, e3] = n.sessoes[0].exercicios;
    expect(e1.alternativas).toEqual(alternativas);
    expect('alternativas' in e2).toBe(false);
    expect('alternativas' in e3).toBe(false);
    // A cópia com uids novos (replicar, copiar, aplicar receita) leva as alternativas.
    expect(comUidsNovos(n).sessoes[0].exercicios[0].alternativas).toEqual(alternativas);
  });

  it('aplicar a receita duas vezes não duplica nenhum uid', () => {
    const receita = conteudoComGrupos();
    const vazio = normalizarTreino({ sessoes: [] });
    const um = aplicarReceitaDePlano(vazio, receita);
    const dois = aplicarReceitaDePlano(um, receita);
    const uids = (c: ConteudoTreino) => c.sessoes.flatMap((x) => [x.uid, ...x.grupos.map((g) => g.uid), ...x.exercicios.flatMap((e) => [e.uid, ...e.series.map((y) => y.uid)])]);
    expect(new Set([...uids(um), ...uids(dois)]).size).toBe(uids(um).length * 2);
    expect(dois.sessoes[0].exercicios.map((e) => e.grupoUid)).toEqual([dois.sessoes[0].grupos[0].uid, dois.sessoes[0].grupos[0].uid, null]);
  });

  it('exercício copiado sozinho sai do grupo e ganha uids novos nas séries', () => {
    const original = exercicio('e1', { grupoUid: 'g1', series: [ws('a'), backOff('b')] });
    const copia = exercicioComUidsNovos(original);
    expect(copia.grupoUid).toBeNull();
    expect(copia.uid).not.toBe('e1');
    expect(copia.series.map((x) => x.uid)).not.toContain('a');
  });

  it('sessão copiada mantém os vínculos entre os novos uids', () => {
    const copia = sessaoComUidsNovos(conteudoComGrupos().sessoes[0]);
    expect(copia.exercicios[0].grupoUid).toBe(copia.grupos[0].uid);
  });

  it('receita com metodologia própria leva a metodologia junto', () => {
    const novo = aplicarReceitaDePlano(normalizarTreino({ sessoes: [] }), { metodologia: { id: 'm', nome: 'Mine', configuracao: CONFIG }, sessoes: [] });
    expect(novo.metodologia?.configuracao.tipos).toHaveLength(CONFIG.tipos.length);
  });
});

describe('normalizar o treino', () => {
  it('completa listas e campos que faltam e descarta os do formato antigo', () => {
    const c = normalizarTreino({
      sessoes: [
        {
          exercicios: [
            { nome: 'A', cadencia: '3-1-1-0', isometriaSegundos: 10, grupoUid: 'g', juntoComAnterior: true, combinacao: 'SUPERSERIE', series: [{ uid: 'x', tipo: 'WS', intensidade: { modo: 'CARGA_TRABALHO' } }] },
          ],
          grupos: [{ uid: 'g', tecnica: 'SUPERSET' }],
        },
      ],
    });
    const [e] = c.sessoes[0].exercicios;
    expect([e.cadencia, e.isometriaSegundos, e.grupoUid]).toEqual(['3-1-1-0', 10, 'g']);
    expect(e).not.toHaveProperty('juntoComAnterior');
    expect(e).not.toHaveProperty('combinacao');
    expect(e.series[0]).not.toHaveProperty('intensidade');
    expect(e.series[0]).toMatchObject({ uid: 'x', carga: null, esforco: null });
    expect(c.sessoes[0].grupos).toEqual([{ uid: 'g', tecnica: 'SUPERSET', descansoAposSegundos: null, voltas: null }]);
    expect(normalizarTreino(null).sessoes).toEqual([]);
  });

  it('a metodologia do plano é copiada em profundidade', () => {
    const origem = { metodologia: { id: 'm', nome: 'M', configuracao: CONFIG }, sessoes: [] };
    const c = normalizarTreino(origem);
    expect(c.metodologia?.configuracao).toEqual(CONFIG);
    expect(c.metodologia?.configuracao).not.toBe(CONFIG);
  });
});

describe('composições da pesquisa de técnicas (19/10)', () => {
  const cluster = { ...tecnicaVazia('CLUSTER'), blocos: [4, 4, 4], pausaSegundos: 20 };
  const comCluster = (series: Serie[]) => {
    const grupos = agrupar(series);
    return alterarGrupo(series, grupos[grupos.length - 1], { tecnica: cluster }, CONFIG);
  };
  const reabrir = (series: Serie[]) => normalizarTreino(JSON.parse(JSON.stringify({ sessoes: [{ exercicios: [{ series }] }] }))).sessoes[0].exercicios[0].series;
  const pelaReceita = (series: Serie[]) => seriesDaReceita(JSON.parse(JSON.stringify(seriesParaReceita(series))));

  it('WS simples, WS + cluster e duas séries cluster continuam diferentes ao salvar, reabrir e virar receita', () => {
    const simples = adicionarSerie([], CONFIG, 'WORKING');
    const wsMaisCluster = comCluster(adicionarSerie(simples, CONFIG, 'WORKING', 'CLUSTER'));
    const doisCluster = adicionarSerie(comCluster(adicionarSerie([], CONFIG, 'WORKING', 'CLUSTER')), CONFIG, 'WORKING', 'CLUSTER');

    const esperado = {
      simples: ['1x3 a 6 - WS'],
      wsMaisCluster: ['1x3 a 6 - WS', '1x12 (3×4) - WS com Cluster 20 s'],
      doisCluster: ['2x12 (3×4) - WS com Cluster 20 s'],
    };
    for (const [nome, series] of Object.entries({ simples, wsMaisCluster, doisCluster })) {
      const quer = esperado[nome as keyof typeof esperado];
      expect(descreverSeries(series, CONFIG)).toEqual(quer);
      expect(descreverSeries(reabrir(series), CONFIG)).toEqual(quer);
      expect(descreverSeries(pelaReceita(series), CONFIG)).toEqual(quer);
    }
  });

  it('série simples depois do cluster nasce num grupo próprio, sem herdar a técnica', () => {
    const wsMaisCluster = comCluster(adicionarSerie(adicionarSerie([], CONFIG, 'WORKING'), CONFIG, 'WORKING', 'CLUSTER'));
    expect(descreverSeries(adicionarSerie(wsMaisCluster, CONFIG, 'WORKING'), CONFIG)).toEqual(['1x3 a 6 - WS', '1x12 (3×4) - WS com Cluster 20 s', '1x3 a 6 - WS']);
  });

  it('trocar de 3 para 4 blocos muda só a técnica, sem virar séries', () => {
    const doisCluster = adicionarSerie(comCluster(adicionarSerie([], CONFIG, 'WORKING', 'CLUSTER')), CONFIG, 'WORKING', 'CLUSTER');
    const quatro = alterarGrupo(doisCluster, agrupar(doisCluster)[0], { tecnica: { ...cluster, blocos: [4, 4, 4, 4] } }, CONFIG);
    expect(quatro).toHaveLength(2);
    expect(quatro.map((s) => s.uid)).toEqual(doisCluster.map((s) => s.uid));
    expect(descreverSeries(quatro, CONFIG)).toEqual(['2x16 (4×4) - WS com Cluster 20 s']);
  });

  it('receita aplicada é cópia: mudar a origem depois não muda o exercício', () => {
    const origem = comCluster(adicionarSerie([], CONFIG, 'WORKING', 'CLUSTER'));
    const receita = seriesParaReceita(origem);
    const aplicada = seriesDaReceita(JSON.parse(JSON.stringify(receita)));
    receita.series[0].tecnica!.blocos![0] = 9;
    expect(descreverSeries(aplicada, CONFIG)).toEqual(['1x12 (3×4) - WS com Cluster 20 s']);
  });
});

describe('drop-set no editor (pesquisa de técnicas de 19/10)', () => {
  const drop = { ...tecnicaVazia('DROP_SET'), quedas: 2, reducaoPercentual: 20 };
  const comDrop = (series: Serie[]) => {
    const grupos = agrupar(series);
    return alterarGrupo(series, grupos[grupos.length - 1], { tecnica: drop }, CONFIG);
  };

  it('nasce com as quedas definidas na metodologia', () => {
    const [s] = adicionarSerie([], CONFIG, 'WORKING', 'DROP_SET');
    expect(s.tecnica).toEqual(expect.objectContaining({ tipo: 'DROP_SET', quedas: 1, reducaoPercentual: null, repsPorQueda: null }));
  });

  it('soma ao último grupo só com o mesmo tipo e o mesmo drop-set', () => {
    const wsMaisDrop = comDrop(adicionarSerie(adicionarSerie([], CONFIG, 'WORKING'), CONFIG, 'WORKING', 'DROP_SET'));
    expect(descreverSeries(wsMaisDrop, CONFIG)).toEqual(['1x3 a 6 - WS', '1x3 a 6 - WS + Drop-set 2× −20%']);
    expect(descreverSeries(adicionarSerie(wsMaisDrop, CONFIG, 'WORKING', 'DROP_SET'), CONFIG)).toEqual(['1x3 a 6 - WS', '2x3 a 6 - WS + Drop-set 2× −20%']);
    expect(descreverSeries(adicionarSerie(wsMaisDrop, CONFIG, 'WORKING', 'CLUSTER'), CONFIG)).toEqual(['1x3 a 6 - WS', '1x3 a 6 - WS + Drop-set 2× −20%', '1x - WS com Cluster 15 s']);
    expect(descreverSeries(adicionarSerie(wsMaisDrop, CONFIG, 'WORKING'), CONFIG)).toEqual(['1x3 a 6 - WS', '1x3 a 6 - WS + Drop-set 2× −20%', '1x3 a 6 - WS']);
  });

  it('continua igual ao reabrir e ao virar receita', () => {
    const series = comDrop(adicionarSerie([], CONFIG, 'WORKING', 'DROP_SET'));
    const reaberto = normalizarTreino(JSON.parse(JSON.stringify({ sessoes: [{ exercicios: [{ series }] }] }))).sessoes[0].exercicios[0].series;
    expect(descreverSeries(reaberto, CONFIG)).toEqual(['1x3 a 6 - WS + Drop-set 2× −20%']);
    expect(descreverSeries(seriesDaReceita(JSON.parse(JSON.stringify(seriesParaReceita(series)))), CONFIG)).toEqual(['1x3 a 6 - WS + Drop-set 2× −20%']);
  });
});

describe('caminhos do validador', () => {
  const conteudo = normalizarTreino({
    sessoes: [
      {
        uid: 's1',
        nome: 'Segunda - Costas',
        exercicios: [{ uid: 'e1', nome: 'Remada baixa', series: [{ uid: 'x1' }, { uid: 'x2' }] }],
      },
    ],
  });

  it('vira texto legível e lista os uids no caminho', () => {
    expect(localizar(conteudo, 'sessoes[0].exercicios[0].series[1].repsMax')).toEqual({
      texto: 'Segunda - Costas › Remada baixa › série 2',
      uids: ['s1', 'e1', 'x2'],
    });
    expect(localizar(conteudo, 'sessoes').texto).toBe('Sessões');
    expect(uidsComProblema(conteudo, ['sessoes[0].nome'])).toEqual(new Set(['s1']));
  });

  it('o problema de um grupo de exercícios diz "grupo N" (o grupo não tem nome) e leva o uid dele', () => {
    const comGrupo = { ...conteudo, sessoes: [{ ...conteudo.sessoes[0], grupos: [{ uid: 'g1', tecnica: 'SUPERSET', descansoAposSegundos: null, voltas: null }] }] };
    expect(localizar(comGrupo, 'sessoes[0].grupos[0].descansoAposSegundos')).toEqual({ texto: 'Segunda - Costas › grupo 1', uids: ['s1', 'g1'] });
  });
});

describe('sessão selecionada do editor', () => {
  const sessao = (uid: string, nome = '', diaSemana: number | null = null, uidsEx: string[] = []) => sessaoDeTeste(uid, uidsEx.map((u) => exercicio(u)), [], { nome, diaSemana });
  const lista = [sessao('a'), sessao('b'), sessao('c')];

  it('ao remover a selecionada vai para a seguinte, ou para a anterior se era a última', () => {
    expect(sessaoSelecionadaDepois(lista, 'a', { tipo: 'remover', uid: 'a' })).toBe('b');
    expect(sessaoSelecionadaDepois(lista, 'b', { tipo: 'remover', uid: 'b' })).toBe('c');
    expect(sessaoSelecionadaDepois(lista, 'c', { tipo: 'remover', uid: 'c' })).toBe('b');
    expect(sessaoSelecionadaDepois([sessao('x')], 'x', { tipo: 'remover', uid: 'x' })).toBeNull();
  });

  it('remover outra sessão não muda a seleção', () => {
    expect(sessaoSelecionadaDepois(lista, 'b', { tipo: 'remover', uid: 'a' })).toBe('b');
  });

  it('ao desfazer mantém a seleção se o uid ainda existe, senão a primeira', () => {
    expect(sessaoSelecionadaDepois(lista, 'c', { tipo: 'conteudo' })).toBe('c');
    expect(sessaoSelecionadaDepois(lista, 'sumiu', { tipo: 'conteudo' })).toBe('a');
    expect(sessaoSelecionadaDepois([], 'a', { tipo: 'conteudo' })).toBeNull();
    expect(sessaoSelecionadaDepois(lista, null, { tipo: 'conteudo' })).toBe('a');
  });

  it('validar com erro abre a primeira sessão com problema, inclusive por exercício e por grupo', () => {
    const com = [sessao('a'), sessao('b', '', null, ['e1']), sessao('c', '', null, ['e2'])];
    expect(sessaoSelecionadaDepois(com, 'a', { tipo: 'erros', uidsComErro: new Set(['e2', 'e1']) })).toBe('b');
    expect(sessaoSelecionadaDepois(com, 'a', { tipo: 'erros', uidsComErro: new Set(['c']) })).toBe('c');
    expect(sessaoSelecionadaDepois(com, 'c', { tipo: 'erros', uidsComErro: new Set() })).toBe('c');
    const comGrupo = [sessao('a'), { ...sessao('b'), grupos: [grupo('g1')] }];
    expect(sessaoSelecionadaDepois(comGrupo, 'a', { tipo: 'erros', uidsComErro: new Set(['g1']) })).toBe('b');
  });

  it('rótulo do chip e resumo da sessão', () => {
    expect(rotuloDaSessao(sessao('a', 'Segunda - Costas', 1), 0)).toBe('Seg · Costas');
    expect(rotuloDaSessao(sessao('a', 'Terça', 2), 1)).toBe('Ter');
    expect(rotuloDaSessao(sessao('a', 'Pernas', null), 2)).toBe('Pernas');
    expect(rotuloDaSessao(sessao('a', '', null), 3)).toBe('Sessão 4');
    expect(resumoDaSessao(sessao('a', '', 1, ['e1']))).toBe('Segunda · Treino · 1 exercício');
    expect(resumoDaSessao(sessao('a'))).toBe('Sem dia fixo · Treino · 0 exercícios');
  });

  it('sessão e exercício novos nascem completos', () => {
    expect(novaSessao(2)).toMatchObject({ nome: 'Terça', diaSemana: 2, tipo: 'TREINO', exercicios: [], grupos: [] });
    expect(novoExercicio()).toMatchObject({ series: [], grupoUid: null, unidade: 'kg', progressao: true });
  });
});

describe('exercícios feitos juntos ao mover e remover', () => {
  const ex = (uid: string, grupoUid: string | null = null): ExercicioPlano => exercicio(uid, { grupoUid });

  it('mover pelo editor usa a mesma regra dos grupos: o solto passa por cima do grupo inteiro', () => {
    const s = { exercicios: [ex('A', 'g'), ex('B', 'g'), ex('C')], grupos: [grupo('g')] };
    expect(moverExercicio(s, 2, -1).exercicios.map((e) => e.uid)).toEqual(['C', 'A', 'B']);
    expect(moverExercicio(s, 0, -1)).toBe(s);
  });

  it('remover um membro desfaz o grupo que cai abaixo do mínimo', () => {
    const s = { exercicios: [ex('A', 'g'), ex('B', 'g'), ex('C')], grupos: [grupo('g')] };
    const r = removerExercicio(s, 0);
    expect(r.exercicios.map((e) => [e.uid, e.grupoUid])).toEqual([['B', null], ['C', null]]);
    expect(r.grupos).toEqual([]);
  });
});

describe('modalidade do exercício', () => {
  it('só o cardio fica sem carga; elástico e peso corporal aceitam carga como toda musculação', () => {
    expect(unidadeDaModalidade('CARDIO')).toBe('nenhuma');
    expect(unidadeDaModalidade('ELASTICO')).toBe('kg');
    expect(unidadeDaModalidade('PESO_CORPORAL')).toBe('kg');
    expect(unidadeDaModalidade('LIVRE')).toBe('kg');
    expect(unidadeDaModalidade(null)).toBe('kg');
  });

  it('entrar ou sair do cardio descarta as séries incompatíveis (e avisa antes); outras trocas mantêm', () => {
    const comSeries = exercicio('e', { modalidade: 'LIVRE', series: [ws('a')] });
    expect(trocaApagaSeries(comSeries, 'CARDIO')).toBe(true);
    expect(trocaApagaSeries(comSeries, 'MAQUINA')).toBe(false);
    expect(trocaApagaSeries(exercicio('v', { modalidade: 'LIVRE' }), 'CARDIO')).toBe(false);
    const cardio = comModalidade(comSeries, 'CARDIO');
    expect(cardio).toMatchObject({ modalidade: 'CARDIO', unidade: 'nenhuma', series: [] });
    const volta = comModalidade({ ...cardio, series: [novaSerieDeCardio()] }, 'LIVRE');
    expect(volta).toMatchObject({ modalidade: 'LIVRE', unidade: 'kg', series: [] });
    expect(comModalidade(comSeries, 'MAQUINA').series).toHaveLength(1);
  });
});

describe('título do grupo de séries no editor (reunião de 30/10)', () => {
  it('papel e nome do tipo; só um deles quando são o mesmo; tipo fora da metodologia pelo código', () => {
    expect(rotuloDoTipoDaSerie(CONFIG, 'FEEDER')).toBe('Preparação · FS');
    expect(rotuloDoTipoDaSerie(CONFIG, 'WORKING')).toBe('Trabalho · WS');
    expect(rotuloDoTipoDaSerie(CONFIG, 'BACK_OFF')).toBe('Pós-trabalho · Back off');
    expect(rotuloDoTipoDaSerie(CONFIG, 'WARM_UP')).toBe('Aquecimento');
    expect(rotuloDoTipoDaSerie(CONFIG, 'NAO_EXISTE')).toBe('NAO_EXISTE');
    expect(rotuloDoTipoDaSerie(CONFIG, null)).toBe('');
  });

  it('a técnica entra no título, sem números (eles ficam no resumo)', () => {
    const cluster = { ...tecnicaVazia('CLUSTER'), blocos: [4, 4, 4, 4], pausaSegundos: 15 };
    const restPause = { ...tecnicaVazia('REST_PAUSE'), pausaSegundos: 20, pausas: 1 };
    expect(tituloDoGrupoDeSeries(agrupar([fs('a', 50), fs('b', 70)])[0], CONFIG)).toBe('Preparação · FS');
    expect(tituloDoGrupoDeSeries(agrupar([ws('a')].map((x) => ({ ...x, tecnica: cluster })))[0], CONFIG)).toBe('Trabalho · WS com Cluster');
    expect(tituloDoGrupoDeSeries(agrupar([ws('a')].map((x) => ({ ...x, tecnica: restPause })))[0], CONFIG)).toBe('Trabalho · WS + Rest pause');
    expect(tituloDoGrupoDeSeries(agrupar([novaSerieDeCardio()])[0], CONFIG)).toBe('Cardio');
    expect(tituloDoGrupoDeSeries(agrupar([serie('x', null, 8, 8)])[0], CONFIG)).toBe('Série sem tipo');
  });
});

/** Congela o objeto e tudo dentro dele: qualquer escrita das funções de leitura vira erro no teste. */
function congelar<T>(valor: T): T {
  if (valor && typeof valor === 'object') {
    Object.values(valor as Record<string, unknown>).forEach(congelar);
    Object.freeze(valor);
  }
  return valor;
}

describe('o corpo salvo não muda com os textos novos do editor (reunião de 30/10)', () => {
  it('títulos, resumos, prévia, formas de carga e composição só leem as séries', () => {
    const cluster = { ...tecnicaVazia('CLUSTER'), blocos: [4, 2], pausaSegundos: 15 };
    const series = [
      fs('a', 50), fs('b', 70), fs('c', 85, 90),
      serie('d', 'WORKING', 3, 5, { carga: carga('CARGA_TRABALHO'), esforco: rir(1), alvoExtra: 'Controle na descida' }),
      serie('e', 'WORKING', 6, 8, { carga: carga('CARGA_TRABALHO'), tecnica: cluster }),
      backOff('f'), backOff('g'),
      novaSerieDeCardio(),
    ];
    const antes = JSON.stringify(series);
    congelar(series);
    const exercicioCongelado = congelar(exercicio('x', { modalidade: 'LIVRE', series: JSON.parse(antes) as Serie[] }));
    const exercicioAntes = JSON.stringify(exercicioCongelado);

    for (const g of agrupar(series)) {
      tituloDoGrupoDeSeries(g, CONFIG);
      descreverGrupo(g, CONFIG);
      descreverGrupo(g, CONFIG, { etapasAParte: true, semObservacao: true });
      previaDoGrupo(g, CONFIG, {});
      for (const s of g.series) modosDeCarga(CONFIG, null);
    }
    descreverSeries(series, CONFIG);
    composicaoDasSeries(series, CONFIG);

    expect(JSON.stringify(series)).toBe(antes);
    // Trocar Livre ↔ Máquina não reescreve a prescrição: as séries saem iguais, campo por campo.
    const maquina = comModalidade(exercicioCongelado, 'MAQUINA');
    expect(JSON.stringify(maquina.series)).toBe(antes);
    expect(JSON.stringify(comModalidade(maquina, 'LIVRE').series)).toBe(antes);
    expect(JSON.stringify(exercicioCongelado)).toBe(exercicioAntes);
  });
});

describe('normalizarTreino e o cardio intervalado', () => {
  const comCardio = (cardio: object) => ({ sessoes: [{ uid: 's', exercicios: [{ uid: 'e', series: [{ uid: 'x', cardio }] }] }] }) as unknown as Partial<ConteudoTreino>;
  const lido = (c: Partial<ConteudoTreino>) => normalizarTreino(c).sessoes[0].exercicios[0].series[0].cardio;
  it('mantém os campos novos quando preenchidos', () => {
    const c = lido(comCardio({ duracaoMin: null, intervalos: { trabalhoSeg: 30, descansoSeg: 30, voltas: 8 }, modo: 'INTERVALADO', protocolo: 'SIT', aquecimentoSeg: 240, desaquecimentoSeg: 180, recuperacaoTipo: 'PASSIVA', esforcoMaximo: true }));
    expect(c).toMatchObject({ modo: 'INTERVALADO', protocolo: 'SIT', aquecimentoSeg: 240, desaquecimentoSeg: 180, recuperacaoTipo: 'PASSIVA', esforcoMaximo: true });
  });
  it('o contínuo e o legado saem sem nenhuma chave nova (o app antigo recusa chave desconhecida)', () => {
    const c = lido(comCardio({ duracaoMin: 30, zona: 2 }));
    expect(Object.keys(c ?? {}).sort()).toEqual(['distanciaKm', 'duracaoMin', 'intervalos', 'ritmo', 'zona']);
  });
});

describe('duplicar um bloco de cardio (duplicarSerie)', () => {
  it('copia logo depois, com uid novo e os campos do intervalado; o contínuo segue sem chave nova', () => {
    const sit = novaSerieDeCardio({ modo: 'INTERVALADO', protocolo: 'SIT', esforcoMaximo: true, aquecimentoSeg: 240, desaquecimentoSeg: 180, recuperacaoTipo: 'PASSIVA', intervalos: { trabalhoSeg: 30, descansoSeg: 180, voltas: 6 } });
    const continuo = novaSerieDeCardio({ duracaoMin: 10, zona: 2 });
    const r = duplicarSerie([continuo, sit], 1);
    expect(r).toHaveLength(3);
    expect(r[2].uid).not.toBe(sit.uid);
    expect(r[2].cardio).toEqual(sit.cardio);
    const c2 = duplicarSerie([continuo], 0)[1].cardio!;
    expect(Object.keys(c2).sort()).toEqual(['distanciaKm', 'duracaoMin', 'intervalos', 'ritmo', 'zona']);
  });

  it('no limite de séries ou fora da lista, nada muda', () => {
    const cheio = Array.from({ length: LIMITE_SERIES }, () => novaSerieDeCardio());
    expect(duplicarSerie(cheio, 0)).toBe(cheio);
    expect(duplicarSerie([], 0)).toEqual([]);
  });
});

describe('alterar um bloco de cardio (alterarBlocoDeCardio)', () => {
  it('campo nulo do intervalado não vira chave no contínuo; o intervalado leva os seus', () => {
    const series = [novaSerieDeCardio(), novaSerieDeCardio()];
    const r = alterarBlocoDeCardio(series, 1, { duracaoMin: 20, distanciaKm: null, ritmo: null, zona: 2, intervalos: null, esforcoMaximo: null, protocolo: null, recuperacaoTipo: null });
    expect(r[0]).toBe(series[0]);
    expect(r[1].cardio).toEqual({ duracaoMin: 20, distanciaKm: null, ritmo: null, zona: 2, intervalos: null });
    const i = alterarBlocoDeCardio(series, 0, { modo: 'INTERVALADO', protocolo: 'RST', esforcoMaximo: true, intervalos: { trabalhoSeg: 6, descansoSeg: 30, voltas: 10 } });
    expect(i[0].cardio).toMatchObject({ modo: 'INTERVALADO', protocolo: 'RST', esforcoMaximo: true });
  });
});

describe('aquecimento sem esforço, técnica nem descanso (23/12)', () => {
  it('trocar o tipo para aquecimento limpa o que veio do tipo de antes', () => {
    const series = [serieDeTeste('a', { descansoSegundos: 120, esforco: rir(1), tecnica: tecnicaVazia('CLUSTER') })];
    const [nova] = alterarGrupo(series, agrupar(series)[0], { tipo: 'WARM_UP' }, CONFIGURACAO_PADRAO);
    expect(nova).toMatchObject({ tipo: 'WARM_UP', descansoSegundos: null, esforco: null, tecnica: null });
  });
});
