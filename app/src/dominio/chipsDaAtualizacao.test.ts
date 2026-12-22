import { chipsDaAtualizacao, DIAS_DE_ESPERA_SEM_AVISO, esperaDaAtualizacao, tempoRelativo } from './chipsDaAtualizacao';

// 15/12/2026 12:00 em Brasília.
const AGORA = new Date('2026-12-15T15:00:00Z');
const base = { dataAtualizacao: '2026-12-13', enviadaEm: '2026-12-15T13:30:00Z', inicioDaPasta: '2026-12-11', fimDaPasta: '2026-12-13', pastaAnterior: false, diasComTreino: null };
const chips = (a: Parameters<typeof chipsDaAtualizacao>[0], poucos: Parameters<typeof chipsDaAtualizacao>[1] = null) => chipsDaAtualizacao(a, poucos, AGORA);
const textos = (a: Parameters<typeof chipsDaAtualizacao>[0]) => chips(a).map((c) => c.texto);

describe('tempoRelativo', () => {
  it('hoje, ontem e há N dias', () => {
    expect(tempoRelativo('2026-12-15', '2026-12-15')).toBe('hoje');
    expect(tempoRelativo('2026-12-14', '2026-12-15')).toBe('ontem');
    expect(tempoRelativo('2026-12-12', '2026-12-15')).toBe('há 3 dias');
  });
});

describe('esperaDaAtualizacao (à direita do nome)', () => {
  const espera = (enviadaEm: string | null) => esperaDaAtualizacao({ enviadaEm }, AGORA);
  it('neutra até o limite e âmbar quando passa dele', () => {
    expect(DIAS_DE_ESPERA_SEM_AVISO).toBe(2);
    expect(espera('2026-12-15T13:30:00Z')).toEqual({ texto: 'Enviada hoje', dica: 'Enviada em 15/12/2026 às 10:30', tom: 'neutro' });
    expect(espera('2026-12-14T15:00:00Z')).toMatchObject({ texto: 'Enviada ontem', tom: 'neutro' });
    expect(espera('2026-12-13T15:00:00Z')).toMatchObject({ texto: 'Enviada há 2 dias', tom: 'neutro' });
    expect(espera('2026-12-12T15:00:00Z')).toMatchObject({ texto: 'Enviada há 3 dias', tom: 'ambar' });
  });
  it('sem envio, nada', () => { expect(espera(null)).toBeNull(); });
});

describe('chipsDaAtualizacao', () => {
  it('enviada: só a pasta (o envio vai ao lado do nome)', () => {
    expect(textos(base)).toEqual(['Pasta 11/12 – 13/12']);
  });

  it('sem envio, mostra só a data', () => {
    expect(textos({ ...base, enviadaEm: null, inicioDaPasta: null, fimDaPasta: null })).toEqual(['Data 13/12']);
  });

  it('pasta com uma ponta só e plano anterior', () => {
    expect(textos({ ...base, fimDaPasta: null, pastaAnterior: true })).toEqual(['Pasta 11/12 – —', 'Plano anterior']);
  });

  it('dias com treino: um chip só, neutro sem o alerta (também com 0) e âmbar com o ponto de poucos treinos', () => {
    const treino = (n: number, poucos: { valorObservado: number } | null) => chips({ ...base, diasComTreino: n }, poucos).filter((c) => c.chave === 'treino');
    expect(treino(1, null)).toEqual([expect.objectContaining({ texto: '1 dia com treino', tom: 'neutro' })]);
    expect(treino(0, null)).toEqual([expect.objectContaining({ texto: 'Nenhum treino registrado', tom: 'neutro' })]);
    expect(treino(3, { valorObservado: 3 })).toEqual([{ chave: 'treino', texto: '3 dias com treino', dica: 'Poucos treinos registrados nesta pasta', tom: 'ambar' }]);
    expect(treino(0, { valorObservado: 0 })).toEqual([expect.objectContaining({ texto: 'Nenhum treino registrado', tom: 'ambar' })]);
  });

  it('sem o número de dias: o do ponto de atenção; sem ele, nenhum chip (nunca um 0 inventado)', () => {
    expect(chips(base, { valorObservado: 2 }).find((c) => c.chave === 'treino')).toMatchObject({ texto: '2 dias com treino', tom: 'ambar' });
    expect(chips(base).some((c) => c.chave === 'treino')).toBe(false);
    expect(chips({ ...base, diasComTreino: undefined }).some((c) => c.chave === 'treino')).toBe(false);
  });
});
