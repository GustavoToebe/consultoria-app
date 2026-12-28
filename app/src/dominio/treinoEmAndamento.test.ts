import { novaSessao } from './editorTreino';
import { chaveDoDescarteDoTreino, duracaoAteUltimaSerie, exercicioParaVoltar, treinoEmAndamento, treinoEsquecido, treinoIniciado } from './treinoEmAndamento';

const HOJE = '2026-10-19';
const a = { ...novaSessao(1), uid: 'a', nome: 'Treino A' };
const b = { ...novaSessao(3), uid: 'b', nome: 'Treino B' };
const marcada = { planoVersaoId: 'v', sessaoUid: 'a', data: HOJE, concluida: true, alteradoEm: '2026-10-19T15:00:00.000Z' };
const nenhumaConcluida = () => false;
const caso = (registros: (typeof marcada)[], extra: Partial<Parameters<typeof treinoEmAndamento>[0]> = {}) =>
  treinoEmAndamento({ versaoId: 'v', sessoes: [a, b], registros, hoje: HOJE, concluidaHoje: nenhumaConcluida, ...extra });

describe('treino em andamento no Início', () => {
  it('aparece com uma série marcada hoje na sessão do plano', () => {
    expect(caso([marcada])).toBe(a);
  });

  it('ausência não aparece: sem registro, sem treino', () => {
    expect(caso([])).toBeNull();
    expect(caso([marcada], { versaoId: null })).toBeNull();
  });

  it('série desmarcada (mesmo registro com concluida=false) não conta', () => {
    expect(caso([{ ...marcada, concluida: false }])).toBeNull();
  });

  it('só hoje, só a versão em uso e só sessão que ainda está no plano', () => {
    expect(caso([{ ...marcada, data: '2026-10-18' }])).toBeNull();
    expect(caso([{ ...marcada, planoVersaoId: 'antiga' }])).toBeNull();
    expect(caso([{ ...marcada, sessaoUid: 'saiu' }])).toBeNull();
  });

  it('sessão concluída hoje não aparece; a outra, ainda aberta, sim', () => {
    const concluidaA = (uid: string) => uid === 'a';
    expect(caso([marcada], { concluidaHoje: concluidaA })).toBeNull();
    expect(caso([marcada, { ...marcada, sessaoUid: 'b', alteradoEm: '2026-10-19T14:00:00.000Z' }], { concluidaHoje: concluidaA })).toBe(b);
  });

  it('duas sessões abertas: vale a da série marcada por último, em qualquer ordem', () => {
    const maisNova = { ...marcada, sessaoUid: 'b', alteradoEm: '2026-10-19T16:00:00.000Z' };
    expect(caso([marcada, maisNova])).toBe(b);
    expect(caso([maisNova, marcada])).toBe(b);
  });
});

describe('barra do treino em andamento (treinoIniciado, 30/11)', () => {
  const sessoes = [a, b];
  const nada = () => false;
  const base = { versaoId: 'v', sessoes, registros: [] as (typeof marcada)[], inicios: {}, hoje: HOJE, concluida: nada };

  it('"Começar treino" sem série já é treino em andamento; o início vem do aparelho (sobrevive a reabrir)', () => {
    const t = treinoIniciado({ ...base, inicios: { 'v|a|2026-10-19': '2026-10-19T14:00:00.000Z' } });
    expect(t).toEqual({ sessao: a, data: HOJE, inicio: '2026-10-19T14:00:00.000Z', ultimaSerieEm: null });
  });

  it('a última série marcada entra; série de hoje sem início também conta', () => {
    const comInicio = treinoIniciado({ ...base, inicios: { 'v|a|2026-10-19': '2026-10-19T14:00:00.000Z' }, registros: [marcada] });
    expect(comInicio?.ultimaSerieEm).toBe(marcada.alteradoEm);
    expect(treinoIniciado({ ...base, registros: [marcada] })).toEqual({ sessao: a, data: HOJE, inicio: null, ultimaSerieEm: marcada.alteradoEm });
  });

  it('o início da véspera vale (meia-noite); o de antes, outra versão, sessão fora do plano e concluído não', () => {
    expect(treinoIniciado({ ...base, inicios: { 'v|a|2026-10-18': '2026-10-18T23:30:00.000Z' } })?.data).toBe('2026-10-18');
    expect(treinoIniciado({ ...base, inicios: { 'v|a|2026-10-17': '2026-10-17T10:00:00.000Z' } })).toBeNull();
    expect(treinoIniciado({ ...base, inicios: { 'antiga|a|2026-10-19': '2026-10-19T10:00:00.000Z' } })).toBeNull();
    expect(treinoIniciado({ ...base, inicios: { 'v|saiu|2026-10-19': '2026-10-19T10:00:00.000Z' } })).toBeNull();
    expect(treinoIniciado({ ...base, inicios: { 'v|a|2026-10-19': '2026-10-19T10:00:00.000Z' }, concluida: (s) => s === 'a' })).toBeNull();
  });

  it('dois treinos abertos: vale o da atividade mais recente', () => {
    const t = treinoIniciado({ ...base, inicios: { 'v|a|2026-10-19': '2026-10-19T10:00:00.000Z', 'v|b|2026-10-19': '2026-10-19T11:00:00.000Z' }, registros: [marcada] });
    expect(t?.sessao).toBe(a);
  });

  it('esquecido: mais de 1h30 sem série marcada (ou desde o início, sem série); concluir usa a última série como fim', () => {
    const t = { inicio: '2026-10-19T10:00:00.000Z', ultimaSerieEm: '2026-10-19T11:05:00.000Z' };
    expect(treinoEsquecido(t, new Date('2026-10-19T12:35:00.000Z'))).toBe(false);
    expect(treinoEsquecido(t, new Date('2026-10-19T12:35:01.000Z'))).toBe(true);
    expect(treinoEsquecido({ inicio: '2026-10-19T10:00:00.000Z', ultimaSerieEm: null }, new Date('2026-10-19T11:31:00.000Z'))).toBe(true);
    expect(duracaoAteUltimaSerie(t)).toBe(3900);
    expect(duracaoAteUltimaSerie({ inicio: t.inicio, ultimaSerieEm: null })).toBeNull();
    expect(duracaoAteUltimaSerie({ inicio: null, ultimaSerieEm: t.ultimaSerieEm })).toBeNull();
  });
});

describe('Descartar treino em andamento (15/12): a marca tira o andamento e as séries ficam', () => {
  const descarte = { [chaveDoDescarteDoTreino('v', 'a', HOJE)]: '2026-10-19T15:30:00.000Z' };
  const base = { versaoId: 'v', sessoes: [a, b], hoje: HOJE, concluida: () => false };

  it('com a marca depois da última série, nem a barra nem o Início veem o treino', () => {
    expect(treinoIniciado({ ...base, registros: [marcada], inicios: descarte })).toBeNull();
    expect(caso([marcada], { inicios: descarte })).toBeNull();
  });

  it('a série do servidor (alteradoEm no começo do dia) que chega com a internet não recria o andamento', () => {
    const doServidor = { ...marcada, alteradoEm: `${HOJE}T00:00:00.000Z` };
    expect(treinoIniciado({ ...base, registros: [doServidor, marcada], inicios: descarte })).toBeNull();
    expect(caso([doServidor, marcada], { inicios: descarte })).toBeNull();
  });

  it('atividade nova depois do descarte (série marcada ou "Começar treino") reabre o andamento', () => {
    const nova = { ...marcada, alteradoEm: '2026-10-19T16:00:00.000Z' };
    expect(treinoIniciado({ ...base, registros: [marcada, nova], inicios: descarte })?.sessao).toBe(a);
    expect(caso([marcada, nova], { inicios: descarte })).toBe(a);
    const comecou = { ...descarte, [`v|a|${HOJE}`]: '2026-10-19T16:30:00.000Z' };
    expect(treinoIniciado({ ...base, registros: [marcada], inicios: comecou })?.sessao).toBe(a);
  });

  it('a marca de uma sessão não tira o andamento da outra', () => {
    const outra = { ...marcada, sessaoUid: 'b' };
    expect(caso([outra], { inicios: descarte })).toBe(b);
    expect(treinoIniciado({ ...base, registros: [outra], inicios: descarte })?.sessao).toBe(b);
  });
});

describe('exercício para voltar ao treino sem o atual na memória', () => {
  const sessao = { exercicios: [
    { uid: 'e1', series: [{ uid: 's1' }, { uid: 's2' }] },
    { uid: 'e2', series: [{ uid: 's3' }] },
  ] } as unknown as Parameters<typeof exercicioParaVoltar>[0];
  it('o primeiro com série por fazer; tudo feito, o primeiro; sem exercício, a lista', () => {
    expect(exercicioParaVoltar(sessao, () => false)).toBe('e1');
    expect(exercicioParaVoltar(sessao, (s) => s !== 's3')).toBe('e2');
    expect(exercicioParaVoltar(sessao, () => true)).toBe('e1');
    expect(exercicioParaVoltar({ exercicios: [] }, () => false)).toBeNull();
  });
  it('volta para onde o aluno parou: uma série esquecida lá atrás não puxa para o primeiro (relato de 08/12)', () => {
    const quatro = { exercicios: [
      { uid: 'e1', series: [{ uid: 'a1' }, { uid: 'a2' }] },
      { uid: 'e2', series: [{ uid: 'b1' }] },
      { uid: 'e3', series: [{ uid: 'c1' }, { uid: 'c2' }] },
      { uid: 'e4', series: [{ uid: 'd1' }] },
    ] } as unknown as Parameters<typeof exercicioParaVoltar>[0];
    // a2 esquecida; o aluno estava no meio do e3.
    expect(exercicioParaVoltar(quatro, (s) => ['a1', 'b1', 'c1'].includes(s))).toBe('e3');
    // a2 esquecida; o e3 inteiro feito: o próximo por fazer depois dele.
    expect(exercicioParaVoltar(quatro, (s) => ['a1', 'b1', 'c1', 'c2'].includes(s))).toBe('e4');
    // Tudo feito depois do último marcado: volta à série esquecida.
    expect(exercicioParaVoltar(quatro, (s) => s !== 'a2')).toBe('e1');
  });
  it('aquecimento e feeder em branco não seguram o aluno no exercício (23/12)', () => {
    // s1 é guia em branco: com s2 feita, o e1 terminou.
    expect(exercicioParaVoltar(sessao, (s) => s === 's2', (s) => s.uid === 's1')).toBe('e2');
  });
});
