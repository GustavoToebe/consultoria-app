import { diaNoPonto } from './diaNoPonto';

const dia = (data: string) => ({ data });
// Duas semanas de 44 embaixo de um cabeçalho de 18; a primeira começa na quinta.
const SEMANAS = [[null, null, null, dia('a'), dia('b'), dia('c'), dia('d')], [dia('e'), dia('f'), dia('g'), dia('h'), dia('i'), dia('j'), dia('k')]];
const GRADE = { largura: 350, altura: 18 + 88 };

it.each([
  ['primeiro dia', 151, 19, 'a'], ['fim da primeira semana', 349, 61, 'd'], ['começo da segunda', 0, 62, 'e'], ['casa vazia', 10, 30, null],
  ['cabeçalho', 200, 5, null], ['abaixo da grade', 200, 110, null], ['à direita', 351, 70, null], ['à esquerda', -1, 70, null],
])('%s', (_caso, x, y, esperado) => {
  expect(diaNoPonto(SEMANAS, { x: x as number, y: y as number }, GRADE, 44)).toBe(esperado);
});

it('sem medida não adivinha', () => {
  expect(diaNoPonto(SEMANAS, { x: 10, y: 70 }, { largura: 0, altura: 0 }, 44)).toBeNull();
});
