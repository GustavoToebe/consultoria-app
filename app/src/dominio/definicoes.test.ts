import { definicaoDe, dividirDefinicao } from './definicoes';

describe('dividirDefinicao', () => {
  it('uma frase só: sem resto', () => {
    expect(dividirDefinicao('Inscrições recebidas no período.')).toEqual({ primeira: 'Inscrições recebidas no período.', resto: null });
  });
  it('corta na primeira frase e nenhuma palavra some', () => {
    const t = 'Primeira. Segunda: com dois pontos. Terceira.';
    const { primeira, resto } = dividirDefinicao(t);
    expect(primeira).toBe('Primeira.');
    expect(`${primeira} ${resto}`).toBe(t);
  });
});

it('definicaoDe acha pelo termo e recusa termo que não existe', () => {
  const lista = [{ termo: 'A', explicacao: 'x' }];
  expect(definicaoDe(lista, 'A')).toBe('x');
  expect(() => definicaoDe(lista, 'B')).toThrow();
});
