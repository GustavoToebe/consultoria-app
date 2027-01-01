import type { Emblema, PaginaDoExtrato, ResumoDaGamificacao } from '../api/gamificacaoTipos';
import { conquistasDoTreino, eloDoCartao, emblemasDoDia, motivoSemConquistas, podeCompartilhar } from './conquistasDoCartao';

const HOJE = '2026-12-30';
const emblema = (tipo: string, extra: Partial<Emblema> = {}): Emblema => ({
  tipo, titulo: tipo, familia: 'PRESENCA', grau: 1, raridade: 'COMUM', descricao: 'Descrição.', xp: 0, conquistadoEm: '2026-12-30T15:00:00Z', atual: 1, alvo: 1, ...extra,
});
const RESUMO = { ativa: true, patente: { codigo: 'OURO', divisao: 2 } } as unknown as ResumoDaGamificacao;
const extrato = (itens: [string, number][], temMais = false): PaginaDoExtrato => ({ itens: itens.map(([data, pontos]) => ({ origem: 'TREINO', data, pontos })), temMais });

describe('emblemas do dia', () => {
  it('só os ganhos no dia do treino, no horário de Brasília', () => {
    const lista = emblemasDoDia([
      emblema('hoje'), emblema('ontem', { conquistadoEm: '2026-12-30T02:59:00Z' }), emblema('viradaDoDia', { conquistadoEm: '2026-12-31T02:59:00Z' }), emblema('naoGanho', { conquistadoEm: null }),
    ], HOJE);
    expect(lista.map((e) => e.tipo)).toEqual(['hoje', 'viradaDoDia']);
  });
  it('a família Diário nunca entra, nem ganha hoje', () => {
    const diario = emblema('agua', { familia: 'DIARIO', raridade: 'LENDARIO' });
    expect(podeCompartilhar(diario)).toBe(false);
    expect(emblemasDoDia([diario, emblema('x')], HOJE).map((e) => e.tipo)).toEqual(['x']);
    expect(conquistasDoTreino({ habilitado: true, online: true, naFila: false, falhou: false, resposta: { resumo: RESUMO, emblemas: [diario], extrato: extrato([]) }, data: HOJE, hoje: HOJE }))
      .toMatchObject({ estado: 'pronto', emblemas: [] });
  });
  it('do mais raro para o mais comum; no empate, o grau maior', () => {
    expect(emblemasDoDia([emblema('comum'), emblema('raro1', { raridade: 'RARO' }), emblema('lendario', { raridade: 'LENDARIO' }), emblema('raro3', { raridade: 'RARO', grau: 3 }), emblema('epico', { raridade: 'EPICO' })], HOJE)
      .map((e) => e.tipo)).toEqual(['lendario', 'epico', 'raro3', 'raro1', 'comum']);
  });
});

describe('elo', () => {
  const elo = (e: PaginaDoExtrato, data = HOJE) => eloDoCartao({ resumo: RESUMO, extrato: e, data, hoje: HOJE });
  it('o de agora e o XP somado do dia', () => {
    expect(elo(extrato([[HOJE, 40], [HOJE, 15], ['2026-12-29', 40]], true))).toMatchObject({ patente: RESUMO.patente, xp: '+55 XP hoje' });
  });
  it('vai no estilo que o aluno escolheu', () =>
    expect(eloDoCartao({ resumo: { ...RESUMO, estiloDoElo: 'CINTURAO' }, extrato: extrato([]), data: HOJE, hoje: HOJE })).toMatchObject({ estilo: 'CINTURAO' }));
  it('dia que não coube na página do extrato, ou sem XP: sem número, nunca meia soma nem "+0"', () => {
    expect(elo(extrato([[HOJE, 40]], true))!.xp).toBeNull();
    expect(elo(extrato([['2026-12-29', 40]]))!.xp).toBeNull();
  });
  it('treino de outro dia não tem elo: o de antes não é guardado', () => expect(elo(extrato([]), '2026-12-29')).toBeNull());
});

it('estado e motivo: some sem gamificação; sem resposta, diz por quê', () => {
  const base = { habilitado: true, online: true, naFila: false, falhou: false, resposta: undefined, data: HOJE, hoje: HOJE };
  expect(conquistasDoTreino({ ...base, habilitado: false }).estado).toBe('fora');
  expect(conquistasDoTreino({ ...base, resposta: { resumo: { ...RESUMO, ativa: false }, emblemas: [], extrato: extrato([]) } }).estado).toBe('fora');
  expect(conquistasDoTreino(base).estado).toBe('carregando');
  expect(conquistasDoTreino({ ...base, online: false, naFila: true }).estado).toBe('semInternet');
  expect(conquistasDoTreino({ ...base, naFila: true }).estado).toBe('naFila');
  expect(conquistasDoTreino({ ...base, falhou: true }).estado).toBe('falhou');
  expect(motivoSemConquistas('conquistas', { estado: 'pronto', emblemas: [], elo: null })).toBe('Sem emblema neste treino');
  expect(motivoSemConquistas('elo', { estado: 'pronto', emblemas: [], elo: null })).toBe('Só no treino de hoje');
  expect(motivoSemConquistas('conquistas', { estado: 'pronto', emblemas: [emblema('x')], elo: null })).toBeNull();
});
