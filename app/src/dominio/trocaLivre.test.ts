import { ErroApi } from '@plataforma/web';

import { alternativaDaBusca, comNomeGuardado, juntarNomes, lerNomesGuardados, MAXIMO_DE_NOMES_GUARDADOS, motivoDaBusca, motivoSemTroca } from './trocaLivre';

describe('troca livre: regras puras', () => {
  it('o exercício da busca vira alternativa sem vídeo', () => {
    expect(alternativaDaBusca({ id: 'x1', nome: 'Remada fictícia' })).toEqual({ exercicioId: 'x1', nome: 'Remada fictícia', videoUrl: null });
  });

  it('motivo da busca: 403 da opção desligada, sem conexão, ou erro comum', () => {
    expect(motivoDaBusca(new ErroApi(403, 'TROCA_LIVRE_DESLIGADA', 'Desligada'))).toBe('desligada');
    expect(motivoDaBusca(new ErroApi(0, null, 'Sem conexão'))).toBe('semConexao');
    expect(motivoDaBusca(new ErroApi(500, null, 'Falhou'))).toBeNull();
    expect(motivoDaBusca(new ErroApi(403, 'PERMISSAO_NEGADA', 'Outro'))).toBeNull();
  });

  it('guardar põe o mais novo à frente, troca o nome do mesmo id e não passa do máximo', () => {
    const nomes = comNomeGuardado(comNomeGuardado({}, { exercicioId: 'a', nome: 'A' }), { exercicioId: 'b', nome: 'B' });
    expect(Object.keys(nomes)).toEqual(['b', 'a']);
    expect(comNomeGuardado(nomes, { exercicioId: 'a', nome: 'A2' })).toEqual({ a: 'A2', b: 'B' });
    let muitos: Record<string, string> = {};
    for (let i = 0; i < MAXIMO_DE_NOMES_GUARDADOS + 5; i++) muitos = comNomeGuardado(muitos, { exercicioId: `e${i}`, nome: `E${i}` });
    expect(Object.keys(muitos)).toHaveLength(MAXIMO_DE_NOMES_GUARDADOS);
    expect(muitos[`e${MAXIMO_DE_NOMES_GUARDADOS + 4}`]).toBe(`E${MAXIMO_DE_NOMES_GUARDADOS + 4}`);
    expect(muitos.e0).toBeUndefined();
  });

  it('ler o gravado tolera ausente, quebrado e fora do formato', () => {
    expect(lerNomesGuardados(null)).toEqual({});
    expect(lerNomesGuardados('{quebrado')).toEqual({});
    expect(lerNomesGuardados('[1,2]')).toEqual({});
    expect(lerNomesGuardados(JSON.stringify({ a: 'A', b: 3, c: '  ' }))).toEqual({ a: 'A' });
  });

  it('juntar: o que está na memória (mais novo) vence o gravado', () => {
    expect(juntarNomes({ a: 'A novo' }, { a: 'A velho', b: 'B' })).toEqual({ a: 'A novo', b: 'B' });
  });
});

it('o exercício com cuidado não é escolhido pelo aluno, e o texto não diz o motivo', () => {
  expect(motivoSemTroca(['a'], 'a')).toBe('Fale com seu treinador');
  expect(motivoSemTroca(['a'], 'b')).toBeNull();
  expect(motivoSemTroca(undefined, 'a')).toBeNull();
});
