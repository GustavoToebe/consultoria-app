import { alternarDestaque, perguntasParaEscolher, textoDoDestaque } from './destaquesDaInscricao';

const pergunta = (perguntaId: string, noFormulario = true) => ({ perguntaId, rotulo: `Pergunta ${perguntaId}`, tipo: 'SIM_NAO' as const, opcoes: [], noFormulario });

test('a que saiu do formulário continua na lista, na frente, e nenhuma se repete', () => {
  const lista = perguntasParaEscolher({ escolhidas: [pergunta('c', false), pergunta('b')], disponiveis: [pergunta('a'), pergunta('b')] });
  expect(lista.map((p) => p.perguntaId)).toEqual(['c', 'b', 'a']);
});

test('no máximo três, na ordem em que foram marcadas', () => {
  expect(alternarDestaque(['a'], 'b')).toEqual(['a', 'b']);
  expect(alternarDestaque(['a', 'b'], 'a')).toEqual(['b']);
  expect(alternarDestaque(['a', 'b', 'c'], 'd')).toEqual(['a', 'b', 'c']);
});

test('a resposta vem antes da pergunta', () => {
  expect(textoDoDestaque({ perguntaId: 'a', pergunta: 'Já treinou?', valor: 'sim', texto: 'Sim' })).toBe('Sim · Já treinou?');
});
