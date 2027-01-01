import { posicoesDoTermo, proximoResultado, simplificar } from './buscaNaTela';

it('ignora acento e maiúscula sem mudar as posições', () => {
  expect(simplificar('João É')).toBe('joao e');
  expect(simplificar('João É')).toHaveLength('João É'.length);
  expect(posicoesDoTermo('Agachamento e agachamento', 'AGACHA')).toEqual([0, 14]);
  expect(posicoesDoTermo('Série de série', 'serie')).toEqual([0, 9]);
});

it('termo vazio ou só com espaço não acha nada, e resultados não se sobrepõem', () => {
  expect(posicoesDoTermo('a b c', '  ')).toEqual([]);
  expect(posicoesDoTermo('aaaa', 'aa')).toEqual([0, 2]);
});

it('próximo e anterior dão a volta', () => {
  expect(proximoResultado(2, 3, 1)).toBe(0);
  expect(proximoResultado(0, 3, -1)).toBe(2);
  expect(proximoResultado(0, 0, 1)).toBe(0);
});
