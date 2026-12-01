import { fatiar, fatiarGrupos, paginaDoEndereco, paginar, paginasVisiveis, TAMANHO_DA_PAGINA, textoDaPagina, textoDoIntervalo } from './paginacao';

describe('paginar', () => {
  it.each([
    [0, 1, 1, 0, 0, '0–0 de 0'],
    [1, 1, 1, 0, 1, '1–1 de 1'],
    [20, 1, 1, 0, 20, '1–20 de 20'],
    [21, 1, 2, 0, 20, '1–20 de 21'],
    [21, 2, 2, 20, 21, '21–21 de 21'],
    [40, 2, 2, 20, 40, '21–40 de 40'],
    [41, 3, 3, 40, 41, '41–41 de 41'],
  ])('%i itens, página %i: %i páginas, fatia %i..%i, "%s"', (total, pagina, paginas, inicio, fim, texto) => {
    const p = paginar(total, pagina);
    expect({ totalDePaginas: p.totalDePaginas, inicio: p.inicio, fim: p.fim }).toEqual({ totalDePaginas: paginas, inicio, fim });
    expect(textoDoIntervalo(p)).toBe(texto);
  });

  it('página fora do intervalo, negativa ou NaN vai à ponta mais próxima', () => {
    expect(paginar(47, 9).pagina).toBe(3);
    expect(paginar(47, 0).pagina).toBe(1);
    expect(paginar(47, -4).pagina).toBe(1);
    expect(paginar(47, Number.NaN).pagina).toBe(1);
    expect(paginar(47, 2.7).pagina).toBe(2);
    expect(paginar(0, 5)).toMatchObject({ pagina: 1, totalDePaginas: 1, de: 0, ate: 0 });
  });

  it('total negativo ou NaN conta como vazio; tamanho inválido usa o padrão de 20', () => {
    expect(paginar(-3, 1)).toMatchObject({ total: 0, totalDePaginas: 1 });
    expect(paginar(Number.NaN, 1)).toMatchObject({ total: 0, totalDePaginas: 1 });
    expect(paginar(45, 1, 0).totalDePaginas).toBe(3);
    expect(TAMANHO_DA_PAGINA).toBe(20);
  });

  it('textos da página', () => {
    expect(textoDaPagina(paginar(47, 2))).toBe('Página 2 de 3');
  });
});

describe('fatiar', () => {
  const itens = Array.from({ length: 45 }, (_, i) => i + 1);
  it('devolve os itens da página corrigida', () => {
    expect(fatiar(itens, 1)).toEqual(itens.slice(0, 20));
    expect(fatiar(itens, 3)).toEqual([41, 42, 43, 44, 45]);
    expect(fatiar(itens, 99)).toEqual([41, 42, 43, 44, 45]);
    expect(fatiar([], 2)).toEqual([]);
  });
});

describe('fatiarGrupos', () => {
  const grupos = [
    { nome: 'Força', itens: Array.from({ length: 18 }, (_, i) => `f${i}`) },
    { nome: 'Hipertrofia', itens: Array.from({ length: 14 }, (_, i) => `h${i}`) },
    { nome: 'Sem coleção', itens: Array.from({ length: 15 }, (_, i) => `s${i}`) },
  ];
  const resumo = (pagina: number) => fatiarGrupos(grupos, paginar(47, pagina)).map((g) => [g.nome, g.itens.length, g.total]);

  it('reagrupa a fatia mantendo a ordem; o grupo que atravessa a página aparece nas duas com o total real', () => {
    expect(resumo(1)).toEqual([['Força', 18, 18], ['Hipertrofia', 2, 14]]);
    expect(resumo(2)).toEqual([['Hipertrofia', 12, 14], ['Sem coleção', 8, 15]]);
    expect(resumo(3)).toEqual([['Sem coleção', 7, 15]]);
    expect(fatiarGrupos(grupos, paginar(47, 2))[0].itens[0]).toBe('h2');
  });

  it('cada item aparece em exatamente uma página', () => {
    const vistos = [1, 2, 3].flatMap((p) => fatiarGrupos(grupos, paginar(47, p)).flatMap((g) => g.itens));
    expect(vistos).toEqual(grupos.flatMap((g) => g.itens));
  });

  it('lista vazia não tem grupo', () => {
    expect(fatiarGrupos([], paginar(0, 1))).toEqual([]);
  });
});

describe('paginasVisiveis', () => {
  it.each([
    [1, 1, [1]],
    [2, 3, [1, 2, 3]],
    [7, 7, [1, 2, 3, 4, 5, 6, 7]],
    [1, 12, [1, 2, 3, 4, 5, 'reticencias', 12]],
    [4, 12, [1, 2, 3, 4, 5, 'reticencias', 12]],
    [5, 12, [1, 'reticencias', 4, 5, 6, 'reticencias', 12]],
    [9, 12, [1, 'reticencias', 8, 9, 10, 11, 12]],
    [12, 12, [1, 'reticencias', 8, 9, 10, 11, 12]],
    [40, 12, [1, 'reticencias', 8, 9, 10, 11, 12]],
    [Number.NaN, 0, [1]],
  ])('página %s de %s', (pagina, total, esperado) => {
    expect(paginasVisiveis(pagina, total)).toEqual(esperado);
  });
});

describe('paginaDoEndereco', () => {
  it.each([
    ['2', 2], ['15', 15], [undefined, 1], ['', 1], ['0', 1], ['-2', 1], ['1.5', 1], ['abc', 1], ['2abc', 1], [' 3', 1],
    ['99999999999999999999', 1], [['4', '5'], 4],
  ] as const)('%j → %i', (valor, esperado) => {
    expect(paginaDoEndereco(valor as string | string[] | undefined)).toBe(esperado);
  });
});
