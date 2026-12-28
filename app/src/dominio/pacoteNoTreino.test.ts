import type { PainelAluno, UltimaCarga } from '../api/tipos';
import { pacoteParaGuardar, treinandoNaVersao, type AndamentoNoAparelho } from './pacoteNoTreino';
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
