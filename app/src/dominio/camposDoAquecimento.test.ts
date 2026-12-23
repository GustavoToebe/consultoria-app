import { aquecimentosParaLimpar, camposDaSerieAberta, limparAquecimento, limparAquecimentoDoTreino, problemasDoAquecimento } from './camposDoAquecimento';
import { carga, exercicio, rir, rpe, serie, sessao, tecnica } from './exemplosDeTreino.apoioTeste';
import { CONFIGURACAO_PADRAO } from './metodologiaPadrao';

describe('campos da série aberta: aquecimento sem técnica, descanso e RIR (R1128-C01)', () => {
  const aquecimento = (extra = {}) => serie('a', { tipo: 'WARM_UP', carga: carga('PERCENTUAL_WS', 40, null), ...extra });

  it('aquecimento novo: só tipo, repetições, carga e observação', () => {
    expect(camposDaSerieAberta([aquecimento(), aquecimento()], CONFIGURACAO_PADRAO)).toEqual({ tecnica: false, descanso: false, esforco: false });
  });

  it('o que já está gravado continua à vista (para poder apagar)', () => {
    expect(camposDaSerieAberta([aquecimento(), aquecimento({ descansoSegundos: 60 })], CONFIGURACAO_PADRAO).descanso).toBe(true);
    // Técnica gravada: só ela aparece; o descanso não entra junto, porque o aquecimento não leva nenhum dos dois.
    expect(camposDaSerieAberta([aquecimento({ tecnica: tecnica('CLUSTER') })], CONFIGURACAO_PADRAO)).toEqual({ tecnica: true, descanso: false, esforco: false });
    expect(camposDaSerieAberta([aquecimento({ esforco: rir(3) })], CONFIGURACAO_PADRAO).esforco).toBe(true);
    expect(camposDaSerieAberta([aquecimento({ esforco: rpe(6) })], CONFIGURACAO_PADRAO).esforco).toBe(true);
  });

  it('os outros papéis e o tipo fora da metodologia mostram tudo', () => {
    const todos = { tecnica: true, descanso: true, esforco: true };
    for (const tipo of ['FEEDER', 'WORKING', 'BACK_OFF', 'TOP_SET', 'FORA_DA_METODOLOGIA']) {
      expect(camposDaSerieAberta([serie('s', { tipo })], CONFIGURACAO_PADRAO)).toEqual(todos);
    }
    expect(camposDaSerieAberta([], CONFIGURACAO_PADRAO)).toEqual(todos);
  });
});

describe('aquecimento sem esforço, técnica nem descanso (23/12)', () => {
  const antigo = serie('a', { tipo: 'WARM_UP', repsMin: 10, repsMax: 15, carga: carga('PERCENTUAL_WS', 40, null), descansoSegundos: 60, tecnica: tecnica('CLUSTER'), esforco: rir(3) });

  it('diz o que não leva, por campo; descanso 0 e esforço vazio são "nenhum"', () => {
    expect(problemasDoAquecimento(antigo, CONFIGURACAO_PADRAO)).toEqual({
      descansoSegundos: 'Aquecimento não leva descanso. Limpe o campo.',
      tecnica: 'Aquecimento não leva técnica. Escolha “Nenhuma”.',
      'esforco.rir': 'Aquecimento não leva esforço (RIR ou RPE). Limpe o campo.',
    });
    expect(Object.keys(problemasDoAquecimento(serie('b', { tipo: 'WARM_UP', esforco: rpe(6) }), CONFIGURACAO_PADRAO))).toEqual(['esforco.rpe']);
    expect(problemasDoAquecimento(serie('c', { tipo: 'WARM_UP', descansoSegundos: 0, esforco: { rir: null, rpe: null } }), CONFIGURACAO_PADRAO)).toEqual({});
    expect(problemasDoAquecimento({ ...antigo, tipo: 'WORKING' }, CONFIGURACAO_PADRAO)).toEqual({});
  });

  it('limpar tira só os três do aquecimento; sem nada a limpar, a mesma lista', () => {
    const trabalho = serie('t', { descansoSegundos: 120, esforco: rir(1) });
    const limpas = limparAquecimento([antigo, trabalho], CONFIGURACAO_PADRAO);
    expect(limpas).toEqual([{ ...antigo, descansoSegundos: null, tecnica: null, esforco: null }, trabalho]);
    expect(aquecimentosParaLimpar([antigo, trabalho], CONFIGURACAO_PADRAO)).toBe(1);
    expect(limparAquecimento(limpas, CONFIGURACAO_PADRAO)).toBe(limpas);
  });

  it('no plano por semanas limpa todas elas', () => {
    const dia = (uid: string) => sessao(uid, [exercicio(`${uid}-e`, { series: [antigo] })]);
    const limpo = limparAquecimentoDoTreino({ sessoes: [], semanas: [{ sessoes: [dia('a')] }, { sessoes: [dia('b')] }] } as never, CONFIGURACAO_PADRAO);
    expect(limpo.semanas!.map((w) => w.sessoes[0].exercicios[0].series[0].descansoSegundos)).toEqual([null, null]);
  });
});
