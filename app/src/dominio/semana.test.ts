import { CONFIGURACAO_PADRAO } from './metodologiaPadrao';
import { exercicio, serie, sessao } from './exemplosDeTreino.apoioTeste';
import { contagemDeSeries } from './conclusaoDoTreino';
import { contagemDoExercicio, primeiroPorFazer, serieContaNaContagem, seriesDaContagem, sessoesDaSemana, totalDeSeries, totalDoExercicio } from './semana';

// 2 aquecimentos + 1 preparação + 4 de trabalho (2 WORKING, 1 TOP_SET, 1 BACK_OFF) em dois exercícios.
const a = exercicio('a', {
  series: [serie('a1', { tipo: 'WARM_UP' }), serie('a2', { tipo: 'WARM_UP' }), serie('a3', { tipo: 'FEEDER' }), serie('a4', { tipo: 'WORKING' }), serie('a5', { tipo: 'WORKING' })],
});
const b = exercicio('b', { series: [serie('b1', { tipo: 'TOP_SET' }), serie('b2', { tipo: 'BACK_OFF' })] });
const treino = sessao('s', [a, b]);

describe('contagem "x de y séries" só com trabalho e pós-trabalho (D6)', () => {
  it('aquecimentos e preparação ficam fora: conta "x de 4"', () => {
    expect(totalDeSeries(treino, CONFIGURACAO_PADRAO)).toBe(4);
    expect(totalDoExercicio(a, CONFIGURACAO_PADRAO)).toBe(2);
    expect(seriesDaContagem(a, CONFIGURACAO_PADRAO).map((s) => s.uid)).toEqual(['a4', 'a5']);
  });

  it('sem metodologia, tipo desconhecido ou sem tipo (cardio) a série conta: nada é escondido por palpite', () => {
    expect(totalDeSeries(treino)).toBe(7);
    expect(serieContaNaContagem(serie('x', { tipo: 'INVENTADO' }), CONFIGURACAO_PADRAO)).toBe(true);
    expect(serieContaNaContagem(serie('x', { tipo: null }), CONFIGURACAO_PADRAO)).toBe(true);
  });

  it('o primeiro por fazer pula o exercício já concluído (o aquecimento não segura) e some com tudo feito', () => {
    const feita = (...uids: string[]) => (uid: string) => uids.includes(uid);
    expect(primeiroPorFazer(treino.exercicios, feita(), CONFIGURACAO_PADRAO)?.uid).toBe(a.uid);
    expect(primeiroPorFazer(treino.exercicios, feita('a4', 'a5'), CONFIGURACAO_PADRAO)?.uid).toBe(b.uid);
    expect(primeiroPorFazer(treino.exercicios, feita('a4', 'a5', 'b1', 'b2'), CONFIGURACAO_PADRAO)).toBeUndefined();
  });

  it('as séries feitas também só contam as de trabalho', () => {
    const feitas = new Set(['a1', 'a2', 'a4', 'b2']);
    expect(contagemDeSeries(treino, (uid) => feitas.has(uid), CONFIGURACAO_PADRAO)).toEqual({ total: 4, feitas: 2 });
    // Sem a metodologia, como antes.
    expect(contagemDeSeries(treino, (uid) => feitas.has(uid))).toEqual({ total: 7, feitas: 4 });
  });

  it('todas as de trabalho feitas completam, mesmo sem aquecimento marcado', () => {
    const feitas = new Set(['a4', 'a5', 'b1', 'b2']);
    expect(contagemDeSeries(treino, (uid) => feitas.has(uid), CONFIGURACAO_PADRAO)).toEqual({ total: 4, feitas: 4 });
  });

  it('o título do exercício, a faixa e o "Bom trabalho" dão o mesmo número, com aquecimento marcado', () => {
    // Aquecimentos e preparação feitos, mais uma de trabalho de cada exercício: a faixa e o "Bom trabalho" leem
    // `contagemDeSeries`, o título do exercício lê `contagemDoExercicio`; ambos são a mesma conta.
    const feitas = new Set(['a1', 'a2', 'a3', 'a4', 'b1']);
    const feita = (uid: string) => feitas.has(uid);
    const doDia = contagemDeSeries(treino, feita, CONFIGURACAO_PADRAO);
    const titulos = treino.exercicios.map((e) => contagemDoExercicio(e, feita, CONFIGURACAO_PADRAO));
    expect(titulos).toEqual([{ total: 2, feitas: 1 }, { total: 2, feitas: 1 }]);
    expect(doDia).toEqual({ total: titulos.reduce((n, c) => n + c.total, 0), feitas: titulos.reduce((n, c) => n + c.feitas, 0) });
    expect(doDia.total).toBe(totalDeSeries(treino, CONFIGURACAO_PADRAO));
  });

  it('exercício só de aquecimento não tem série na contagem', () => {
    const so = exercicio('so', { series: [serie('w1', { tipo: 'WARM_UP' })] });
    expect(contagemDoExercicio(so, () => true, CONFIGURACAO_PADRAO)).toEqual({ total: 0, feitas: 0 });
  });
});

describe('ordem das sessões para o aluno (tela, "Ver como o aluno" e PDF)', () => {
  it('a de dia fixo segue o dia; a ordem do arraste vale para as sem dia, que vão no fim', () => {
    const s = (uid: string, diaSemana: number | null) => sessao(uid, [], [], { diaSemana });
    const sessoes = [s('livre-b', null), s('qui', 4), s('livre-a', null), s('seg', 1)];
    expect(sessoesDaSemana({ objetivo: null, orientacoes: null, sessoes }).map((x) => x.uid)).toEqual(['seg', 'qui', 'livre-b', 'livre-a']);
  });
});
