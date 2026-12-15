import { chipsDaAtualizacao, tempoRelativo } from './chipsDaAtualizacao';

// 15/12/2026 12:00 em Brasília.
const AGORA = new Date('2026-12-15T15:00:00Z');
const base = { dataAtualizacao: '2026-12-13', enviadaEm: '2026-12-15T13:30:00Z', inicioDaPasta: '2026-12-11', fimDaPasta: '2026-12-13', pastaAnterior: false, diasComTreino: null };
const textos = (a: Parameters<typeof chipsDaAtualizacao>[0]) => chipsDaAtualizacao(a, AGORA).map((c) => c.texto);

describe('tempoRelativo', () => {
  it('hoje, ontem e há N dias', () => {
    expect(tempoRelativo('2026-12-15', '2026-12-15')).toBe('hoje');
    expect(tempoRelativo('2026-12-14', '2026-12-15')).toBe('ontem');
    expect(tempoRelativo('2026-12-12', '2026-12-15')).toBe('há 3 dias');
  });
});

describe('chipsDaAtualizacao', () => {
  it('enviada hoje e a pasta, sem repetir a data do envio no texto', () => {
    expect(textos(base)).toEqual(['Enviada hoje', 'Pasta 11/12 – 13/12']);
  });

  it('a data completa do envio vai na dica', () => {
    expect(chipsDaAtualizacao(base, AGORA)[0].dica).toBe('Enviada em 15/12/2026 às 10:30');
  });

  it('enviada ontem e há 3 dias', () => {
    expect(textos({ ...base, enviadaEm: '2026-12-14T15:00:00Z' })[0]).toBe('Enviada ontem');
    expect(textos({ ...base, enviadaEm: '2026-12-12T15:00:00Z' })[0]).toBe('Enviada há 3 dias');
  });

  it('sem envio, mostra só a data', () => {
    expect(chipsDaAtualizacao({ ...base, enviadaEm: null, inicioDaPasta: null, fimDaPasta: null }, AGORA).map((c) => c.texto)).toEqual(['Data 13/12']);
  });

  it('pasta com uma ponta só e plano anterior', () => {
    expect(textos({ ...base, fimDaPasta: null, pastaAnterior: true })).toEqual(['Enviada hoje', 'Pasta 11/12 – —', 'Plano anterior']);
  });

  it('dias com treino: 1 neutro, vários neutro, 0 âmbar', () => {
    const treino = (n: number) => chipsDaAtualizacao({ ...base, diasComTreino: n }, AGORA).find((c) => c.chave === 'treino')!;
    expect(treino(1)).toMatchObject({ texto: '1 dia com treino', tom: 'neutro' });
    expect(treino(4)).toMatchObject({ texto: '4 dias com treino', tom: 'neutro' });
    expect(treino(0)).toMatchObject({ texto: 'Nenhum treino registrado', tom: 'ambar' });
  });

  it('sem o número de dias o chip de treino não aparece (nunca um 0 inventado)', () => {
    expect(chipsDaAtualizacao(base, AGORA).some((c) => c.chave === 'treino')).toBe(false);
    expect(chipsDaAtualizacao({ ...base, diasComTreino: undefined }, AGORA).some((c) => c.chave === 'treino')).toBe(false);
  });

  it('só o chip de treino zerado é âmbar', () => {
    expect(chipsDaAtualizacao({ ...base, diasComTreino: 0, pastaAnterior: true }, AGORA).filter((c) => c.tom === 'ambar').map((c) => c.chave)).toEqual(['treino']);
  });
});
