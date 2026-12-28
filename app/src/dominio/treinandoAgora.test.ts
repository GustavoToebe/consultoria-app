import { textoDaQuantidade, textoDasSeries, textoDoUltimoSinal } from './treinandoAgora';

it('textos do Treinando agora', () => {
  expect([0, 9, 10, 59, 60, 119, 200].map(textoDoUltimoSinal)).toEqual(['agora', 'agora', 'há 10 s', 'há 59 s', 'há 1 min', 'há 1 min', 'há 3 min']);
  expect(textoDaQuantidade(1)).toBe('1 aluno treinando');
  expect(textoDaQuantidade(2)).toBe('2 alunos treinando');
  expect(textoDasSeries(0, 1)).toBe('0 de 1 série');
  expect(textoDasSeries(3, 12)).toBe('3 de 12 séries');
});
