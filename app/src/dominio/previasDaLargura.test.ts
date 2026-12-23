import { ESCOLHIDOS_PADRAO, escolherNaPrevia, mostrarNaPrevia, previasDaLargura } from './previasDaLargura';

describe('previasDaLargura (pela área de prévia)', () => {
  test('abaixo de 1500, uma; de 1500 a 2399, duas; de 2400, três', () => {
    expect([0, 1499].map((l) => previasDaLargura(l))).toEqual([['treino'], ['treino']]);
    expect([1500, 2399].map((l) => previasDaLargura(l))).toEqual([['treino', 'dieta'], ['treino', 'dieta']]);
    expect(previasDaLargura(2400)).toEqual(['treino', 'dieta', 'mobilidade']);
  });
  test('valem os documentos escolhidos, na ordem das colunas', () => {
    const escolhidos = ['cargas', 'avaliacaoFisica', 'listaDeCompras'] as const;
    expect([1000, 2000, 3440].map((l) => previasDaLargura(l, escolhidos))).toEqual([['cargas'], ['cargas', 'avaliacaoFisica'], [...escolhidos]]);
  });
});

describe('escolherNaPrevia', () => {
  test('documento livre: só muda a coluna escolhida', () => {
    expect(escolherNaPrevia(ESCOLHIDOS_PADRAO, 1, 'cargas')).toEqual(['treino', 'cargas', 'mobilidade']);
  });
  test('o que outra coluna mostra: troca as duas, nunca o mesmo em duas', () => {
    expect(escolherNaPrevia(ESCOLHIDOS_PADRAO, 0, 'dieta')).toEqual(['dieta', 'treino', 'mobilidade']);
    expect(escolherNaPrevia(ESCOLHIDOS_PADRAO, 2, 'treino')).toEqual(['mobilidade', 'dieta', 'treino']);
  });
  test('o que já está na coluna: nada muda, e a lista recebida não é alterada', () => {
    expect(escolherNaPrevia(ESCOLHIDOS_PADRAO, 0, 'treino')).toEqual(ESCOLHIDOS_PADRAO);
    expect(ESCOLHIDOS_PADRAO).toEqual(['treino', 'dieta', 'mobilidade']);
  });
});

describe('mostrarNaPrevia (abrir as seções de um documento)', () => {
  test('à vista: nada muda; fora da vista: entra na primeira coluna', () => {
    expect(mostrarNaPrevia(ESCOLHIDOS_PADRAO, 2, 'dieta')).toBe(ESCOLHIDOS_PADRAO);
    expect(mostrarNaPrevia(ESCOLHIDOS_PADRAO, 1, 'dieta')).toEqual(['dieta', 'treino', 'mobilidade']);
    expect(mostrarNaPrevia(ESCOLHIDOS_PADRAO, 2, 'cargas')).toEqual(['cargas', 'dieta', 'mobilidade']);
  });
});
