import { quebrarEmPaginas, type Pedaco } from './paginasDoPdf';

const p = (altura: number, outras: Partial<Pedaco> = {}): Pedaco => ({ altura, propria: altura, prende: false, cabecalho: 0, ...outras });

describe('quebrarEmPaginas', () => {
  it('tudo numa página e nada para mostrar', () => {
    expect(quebrarEmPaginas([p(40), p(60)], 100)).toEqual([0]);
    expect(quebrarEmPaginas([], 100)).toEqual([]);
  });

  it('a margem depois do último pedaço não o empurra para a outra página', () => {
    expect(quebrarEmPaginas([p(60), p(50, { propria: 40 })], 100)).toEqual([0]);
  });

  it('o título desce junto com o que ele nomeia', () => {
    expect(quebrarEmPaginas([p(70), p(20, { prende: true }), p(30)], 100)).toEqual([0, 1]);
  });

  it('o cabeçalho da tabela repetido ocupa espaço em cada página', () => {
    const linhas = Array.from({ length: 10 }, () => p(20, { cabecalho: 20 }));
    // Primeira página: 5 linhas (o cabeçalho dela é um pedaço à parte). As outras: 4 linhas mais o cabeçalho.
    expect(quebrarEmPaginas(linhas, 100)).toEqual([0, 5, 9]);
  });

  it('pedaço maior que a página fica sozinho, sem laço infinito', () => {
    expect(quebrarEmPaginas([p(10), p(500), p(10)], 100)).toEqual([0, 1, 2]);
    expect(quebrarEmPaginas([p(60, { prende: true }), p(60, { prende: true }), p(60)], 100)).toEqual([0, 1, 2]);
  });
});
