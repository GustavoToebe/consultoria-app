import type { PainelAluno, UltimaCarga } from '../api/tipos';
import { pacoteParaGuardar, podeGravarNoTreino, treinandoNaVersao, type AndamentoNoAparelho } from './pacoteNoTreino';
import { chaveDoDescarteDoTreino } from './treinoEmAndamento';

const HOJE = '2026-10-19';
const AGORA = new Date('2026-10-19T15:00:00.000Z');
const haMinutos = (m: number) => new Date(AGORA.getTime() - m * 60_000).toISOString();

const carga = (kg: number, data: string): UltimaCarga => ({ carga: kg, repeticoes: 8, data });
const pacote = (versaoId: string | null, extra: Partial<PainelAluno> = {}): PainelAluno => ({
  marca: { nome: 'Marca fictícia' } as unknown as PainelAluno['marca'],
  aluno: { nome: 'Aluno Fictício' },
  treino: versaoId ? ({ versaoId, conteudo: { sessoes: [] } } as unknown as PainelAluno['treino']) : null,
  ultimasCargas: {},
  configuracao: {} as PainelAluno['configuracao'],
  geradoEm: AGORA.toISOString(),
  ...extra,
});
const parado: AndamentoNoAparelho = { registros: [], inicios: {}, conclusoes: [] };
const serie = (minutos: number, extra: Partial<AndamentoNoAparelho['registros'][number]> = {}) =>
  ({ planoVersaoId: 'v1', sessaoUid: 's1', data: HOJE, concluida: true, alteradoEm: haMinutos(minutos), situacao: 'ENVIADO' as const, ...extra });
const conclusao = (minutos: number, concluida = true) => ({ planoVersaoId: 'v1', sessaoUid: 's1', data: HOJE, concluida, alteradoEm: haMinutos(minutos) });

describe('treinandoNaVersao', () => {
  const treinando = (a: Partial<AndamentoNoAparelho>) => treinandoNaVersao('v1', { ...parado, ...a }, AGORA);

  it('série marcada ou treino começado há menos de 3 h segura; depois disso, não', () => {
    expect(treinando({ registros: [serie(5)] })).toBe(true);
    expect(treinando({ registros: [serie(179)] })).toBe(true);
    expect(treinando({ registros: [serie(181)] })).toBe(false);
    expect(treinando({ inicios: { [`v1|s1|${HOJE}`]: haMinutos(10) } })).toBe(true);
    expect(treinando({ inicios: { [`v1|s1|${HOJE}`]: haMinutos(200) } })).toBe(false);
  });

  it('série desmarcada, recusada pelo servidor ou de outra versão não segura', () => {
    expect(treinando({ registros: [serie(5, { concluida: false })] })).toBe(false);
    expect(treinando({ registros: [serie(5, { situacao: 'FALHOU' })] })).toBe(false);
    expect(treinando({ registros: [serie(5, { planoVersaoId: 'v0' })] })).toBe(false);
    expect(treinando({ inicios: { [`v0|s1|${HOJE}`]: haMinutos(5) } })).toBe(false);
  });

  it('concluído segura só 30 min; reaberto volta a contar como treino em aberto', () => {
    expect(treinando({ registros: [serie(12)], conclusoes: [conclusao(10)] })).toBe(true);
    expect(treinando({ registros: [serie(33)], conclusoes: [conclusao(31)] })).toBe(false);
    expect(treinando({ registros: [serie(33)], conclusoes: [conclusao(31, false)] })).toBe(true);
  });

  it('descartado não segura, até o aluno marcar outra série', () => {
    const inicios = { [chaveDoDescarteDoTreino('v1', 's1', HOJE)]: haMinutos(5) };
    expect(treinando({ registros: [serie(6)], inicios })).toBe(false);
    expect(treinando({ registros: [serie(4)], inicios })).toBe(true);
  });
});

describe('pacoteParaGuardar', () => {
  const guardar = (salvo: PainelAluno | null, novo: PainelAluno, andamento: AndamentoNoAparelho = parado) =>
    pacoteParaGuardar({ salvo, novo, andamento, hoje: HOJE, agora: AGORA });
  const treinando: AndamentoNoAparelho = { ...parado, registros: [serie(5)] };

  it('versão nova no meio do treino: fica o treino em uso, e o resto do pacote é o novo', () => {
    const novo = pacote('v2', { aluno: { nome: 'Nome Novo' }, ultimasCargas: { x2: carga(50, '2026-10-12') } });
    const r = guardar(pacote('v1', { ultimasCargas: { x1: carga(40, '2026-10-12') } }), novo, treinando);
    expect(r.treino?.versaoId).toBe('v1');
    expect(r.aluno.nome).toBe('Nome Novo');
    expect(r.ultimasCargas).toEqual({ x1: carga(40, '2026-10-12'), x2: carga(50, '2026-10-12') });
  });

  it('sem treino em andamento, a versão nova entra na hora', () => {
    expect(guardar(pacote('v1'), pacote('v2')).treino?.versaoId).toBe('v2');
    expect(guardar(null, pacote('v2'), treinando).treino?.versaoId).toBe('v2');
  });

  it('plano retirado pelo treinador sai mesmo no meio do treino', () => {
    expect(guardar(pacote('v1'), pacote(null), treinando).treino).toBeNull();
  });

  it('a carga da vez anterior não é trocada pela de hoje; no dia seguinte, a nova vale', () => {
    const salvo = pacote('v1', { ultimasCargas: { x1: carga(40, '2026-10-12') }, ultimasCargasLivres: { e1: carga(10, '2026-10-12') } });
    const novo = pacote('v1', { ultimasCargas: { x1: carga(45, HOJE) }, ultimasCargasLivres: { e1: carga(12, HOJE) } });
    const r = guardar(salvo, novo);
    expect(r.ultimasCargas.x1).toEqual(carga(40, '2026-10-12'));
    expect(r.ultimasCargasLivres?.e1).toEqual(carga(10, '2026-10-12'));
    const amanha = pacoteParaGuardar({ salvo: r, novo, andamento: parado, hoje: '2026-10-20', agora: AGORA });
    expect(amanha.ultimasCargas.x1).toEqual(carga(45, HOJE));
  });
});

describe('ligação de exercício no meio do treino (mesma versão)', () => {
  const comId = (exercicioId: string | null, extra: Partial<PainelAluno> = {}) => pacote('v1', {
    treino: { versaoId: 'v1', conteudo: { sessoes: [{ uid: 's1', exercicios: [{ uid: 'e1', exercicioId }] }] } } as unknown as PainelAluno['treino'],
    ...extra,
  });
  const idDe = (p: PainelAluno) => p.treino?.conteudo.sessoes[0]?.exercicios[0]?.exercicioId;
  const guardar = (salvo: PainelAluno, novo: PainelAluno, andamento: AndamentoNoAparelho) =>
    pacoteParaGuardar({ salvo, novo, andamento, hoje: HOJE, agora: AGORA });

  it('treinando, a tela não muda: o treino guardado fica, sem retenção, e o resto é o novo', () => {
    const r = guardar(comId(null), comId('supino', { ultimasCargasLivres: { supino: carga(40, '2026-10-12') } }), { ...parado, registros: [serie(5)] });
    expect(idDe(r)).toBeNull();
    expect(r.retencao).toBeUndefined();
    expect(r.ultimasCargasLivres?.supino).toEqual(carga(40, '2026-10-12'));
  });

  it('parado, a ligação (e o desfazer) entra no primeiro pacote', () => {
    expect(idDe(guardar(comId(null), comId('supino'), parado))).toBe('supino');
    expect(idDe(guardar(comId('supino'), comId(null), parado))).toBeNull();
  });
});

describe('podeGravarNoTreino (versão nova já baixada)', () => {
  const guardar = (salvo: PainelAluno, andamento: AndamentoNoAparelho) =>
    pacoteParaGuardar({ salvo, novo: pacote('v2'), andamento, hoje: HOJE, agora: AGORA });
  const treino = (sessaoUid: string, data: string, planoVersaoId = 'v1') => ({ planoVersaoId, sessaoUid, data });

  it('na versão antiga só o treino já começado; o resto, não', () => {
    const retido = guardar(pacote('v1'), { ...parado, registros: [serie(5)] });
    expect(retido.retencao?.terminar).toEqual([`s1|${HOJE}`]);
    expect(retido.retencao?.treino?.versaoId).toBe('v2');
    expect(podeGravarNoTreino(retido, treino('s1', HOJE))).toBe(true);
    expect(podeGravarNoTreino(retido, treino('s2', HOJE))).toBe(false);
    expect(podeGravarNoTreino(retido, treino('s1', '2026-10-18'))).toBe(false);
  });

  it('a lista não cresce nos downloads seguintes, e some quando a versão nova entra', () => {
    const retido = guardar(pacote('v1'), { ...parado, registros: [serie(5)] });
    const depois = guardar(retido, { ...parado, registros: [serie(5), serie(1, { sessaoUid: 's2' })] });
    expect(depois.retencao?.terminar).toEqual([`s1|${HOJE}`]);
    const livre = guardar(retido, parado);
    expect(livre.treino?.versaoId).toBe('v2');
    expect(livre.retencao).toBeUndefined();
    expect(podeGravarNoTreino(livre, treino('s2', HOJE, 'v2'))).toBe(true);
  });

  it('o tentado em outro treino não estica a retenção', () => {
    const retido = guardar(pacote('v1'), { ...parado, registros: [serie(5)] });
    const rascunhoDeOutro = { [`v1|x9|${HOJE}`]: { em: haMinutos(1), contexto: { sessaoUid: 's2' } } } as unknown as AndamentoNoAparelho['rascunhos'];
    expect(guardar(retido, { ...parado, registros: [serie(181)], rascunhos: rascunhoDeOutro }).treino?.versaoId).toBe('v2');
  });

  it('concluído segura 30 min, a não ser que o aluno tente começar outro', () => {
    const andamento = { ...parado, registros: [serie(12)], conclusoes: [conclusao(10)] };
    const retido = guardar(pacote('v1'), andamento);
    expect(retido.treino?.versaoId).toBe('v1');
    const trocado = pacoteParaGuardar({ salvo: retido, novo: pacote('v2'), andamento, hoje: HOJE, agora: AGORA, semFolga: true });
    expect(trocado.treino?.versaoId).toBe('v2');
  });

  it('o cardio do plano com o cronômetro aberto segura a versão e pode ser gravado', () => {
    const cardio = { planoVersaoId: 'v1', sessaoUid: 's2', data: HOJE, comecouEm: Date.parse(haMinutos(20)), timer: { inicioEm: 0, pausadoEm: null } };
    const retido = guardar(pacote('v1'), { ...parado, cardio });
    expect(retido.treino?.versaoId).toBe('v1');
    expect(podeGravarNoTreino(retido, treino('s2', HOJE))).toBe(true);
    expect(podeGravarNoTreino(retido, treino('s1', HOJE))).toBe(false);
    expect(guardar(pacote('v1'), { ...parado, cardio: { ...cardio, planoVersaoId: null } }).treino?.versaoId).toBe('v2');
  });

  it('sem versão nova não há trava', () => {
    expect(podeGravarNoTreino(pacote('v1'), treino('s2', HOJE))).toBe(true);
    expect(podeGravarNoTreino(null, treino('s2', HOJE))).toBe(true);
  });
});
