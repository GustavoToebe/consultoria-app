import type { ConteudoQuestionario } from '../api/tipos';
import {
  avisosDoFeedback, comItens, esquecerFeedbacks, feedbacksGuardados, FEEDBACKS_MAXIMOS, guardarFeedbacks, motivoDosFeedbacks, paginasDeFeedbacks, respostasParaOPost,
  semTextoDeAluno, textoEscondido, usoDoFeedbackAparece,
} from './feedbackEmPost';
import { dadosDoPost, LIMITES_DO_POST, novaPagina, novoPost } from './post';
import { cartoesDaSecao } from './respostasDaRevisao';

const LONGA = 'Mês muito bom: consegui manter a rotina quase todos os dias e me senti mais disposto no trabalho.';
const secao = { perguntas: [
  { id: 'dia', tipo: 'TEXTO', rotulo: 'Refeição mais difícil', obrigatoria: false },
  { id: 'nota', tipo: 'NOTA', rotulo: 'Fome', obrigatoria: false },
  { id: 'curta', tipo: 'TEXTO_LONGO', rotulo: 'Quer contar algo?', obrigatoria: false },
  { id: 'longa', tipo: 'TEXTO', rotulo: 'Feedback do mês', obrigatoria: false },
  { id: 'vazia', tipo: 'TEXTO_LONGO', rotulo: 'Dúvidas', obrigatoria: false },
  { id: 'escondida', tipo: 'TEXTO_LONGO', rotulo: 'Não se aplica', obrigatoria: false },
] } as unknown as ConteudoQuestionario['secoes'][number];

test('só o que o aluno escreveu com as palavras dele vai para o post', () => {
  const cartoes = cartoesDaSecao(secao, { dia: 'Jantar', nota: 3, curta: 'Adorei!', longa: LONGA, escondida: 'texto' }, new Set(['escondida']), null);
  expect(respostasParaOPost(cartoes).map((r) => r.id).sort()).toEqual(['curta', 'longa']);
  expect(respostasParaOPost(cartoes).find((r) => r.id === 'longa')).toEqual({ id: 'longa', pergunta: 'Feedback do mês', texto: LONGA });
});

test('avisa do nome do aluno e de medida, sem confundir com outra palavra', () => {
  expect(avisosDoFeedback('Aqui é a JOÃO, valeu!', 'João dos Santos')).toEqual(['Tem o nome do aluno.']);
  expect(avisosDoFeedback('Perdi 4,5 kg e 3 cm', 'Ana Lima')).toEqual(['Tem peso ou medida.']);
  expect(avisosDoFeedback('Gostei dos treinos, foi bacana', 'Ana dos Reis')).toEqual([]);
  expect(avisosDoFeedback('Treinei 4 dias', null)).toEqual([]);
});

test('só libera com texto, dentro do limite e com o trecho conferido', () => {
  const pronto = { textos: ['Muito bom'], guardados: 0, conferiu: true };
  expect(motivoDosFeedbacks(pronto)).toBeNull();
  expect(motivoDosFeedbacks({ ...pronto, textos: [] })).toBe('Escolha uma resposta.');
  expect(motivoDosFeedbacks({ ...pronto, textos: ['  '] })).toBe('Há um texto em branco.');
  expect(motivoDosFeedbacks({ ...pronto, textos: ['a'.repeat(LIMITES_DO_POST.feedback)] })).toBeNull();
  expect(motivoDosFeedbacks({ ...pronto, textos: ['a'.repeat(LIMITES_DO_POST.feedback + 1)] })).toMatch(/até 280 letras/);
  expect(motivoDosFeedbacks({ ...pronto, guardados: FEEDBACKS_MAXIMOS })).toMatch(/até 30 feedbacks/);
  expect(motivoDosFeedbacks({ ...pronto, conferiu: false })).toBe('Marque que você conferiu o trecho.');
});

test('três por página, na ordem, sem perder nenhum', () => {
  const de = (texto: string, origem: string) => ({ texto, origem });
  expect(paginasDeFeedbacks([de('a', 'x'), de('b', 'y'), de('c', 'x'), de('d', 'z')]).map((p) => [p.tipo, p.itens, p.origens]))
    .toEqual([['FEEDBACKS', ['a', 'b', 'c'], ['x', 'y']], ['FEEDBACKS', ['d'], ['z']]]);
  expect(paginasDeFeedbacks([])).toEqual([]);
});

test('cada balão leva a atualização de onde saiu, e mexer na lista não troca o dono', () => {
  const [pagina] = paginasDeFeedbacks([{ texto: 'a', origem: 'x' }, { texto: 'b', origem: 'y' }]);
  expect(pagina.origensDosItens).toEqual(['x', 'y']);
  const p = novaPagina(pagina);
  expect(comItens(p, ['a', 'b mais curto']).origensDosItens).toEqual(['x', 'y']);
  expect(comItens(p, ['a', 'b', '']).origensDosItens).toEqual(['x', 'y', null]);
  expect(comItens(p, ['b'], 0)).toEqual({ itens: ['b'], origensDosItens: ['y'] });
  // Sem saber os donos (post antigo), não se inventa.
  expect(comItens(novaPagina({ itens: ['a'], origens: ['x'] }), ['a', 'b'])).toEqual({ itens: ['a', 'b'] });
});

test('recortar e colar entre balões de donos diferentes deixa a página sem donos conhecidos', () => {
  const A = 'Gostei muito do mês, dormi bem.';
  const B = 'Rendi mais no treino de perna.';
  const p = novaPagina({ tipo: 'FEEDBACKS', itens: [A, B], origens: ['x', 'y'], origensDosItens: ['x', 'y'] });
  // Recortar esvazia; colar por cima troca o texto inteiro.
  expect(comItens(p, ['', B]).origensDosItens).toEqual([]);
  expect(comItens(p, [B, B]).origensDosItens).toEqual([]);
  // Encurtar e completar é editar o mesmo texto.
  expect(comItens(p, ['Gostei muito do mês', B]).origensDosItens).toEqual(['x', 'y']);
  expect(comItens(p, [A, `${B} Muito!`]).origensDosItens).toEqual(['x', 'y']);
  expect(comItens(p, [A, 'Rendi bem mais no treino de perna.']).origensDosItens).toEqual(['x', 'y']);
  // Balão de A tirado no X e o texto colado no de B: a página continua misturada pela origem.
  const semA = novaPagina({ tipo: 'FEEDBACKS', itens: [B], origens: ['x', 'y'], origensDosItens: ['y'] });
  expect(comItens(semA, [A]).origensDosItens).toEqual([]);
  // Um dono só: não há com quem confundir.
  const so = novaPagina({ itens: [A, B], origens: ['x'], origensDosItens: ['x', 'x'] });
  expect(comItens(so, ['', B]).origensDosItens).toEqual(['x', 'x']);
});

test('o item em branco sai com o dono dele, e página sem texto de aluno não leva donos', () => {
  const marca = { nome: 'Fictícia', corPrimaria: null, corSecundaria: null, fonteTitulo: null, logoUrl: null };
  const com = (mudanca: Parameters<typeof novaPagina>[0]) => dadosDoPost(novoPost(marca, { titulo: 't', paginas: [mudanca!] })).documento.paginas[0];
  expect(com({ tipo: 'FEEDBACKS', itens: ['a', ' ', 'b'], origens: ['x', 'y'], origensDosItens: ['x', null, 'y'] }))
    .toMatchObject({ itens: ['a', 'b'], origensDosItens: ['x', 'y'] });
  expect(com({ tipo: 'LISTA', itens: ['a'], origensDosItens: [] })).not.toHaveProperty('origensDosItens');
});

test('tirar o texto de aluno tira a página inteira e nunca deixa o post sem página', () => {
  const daEquipe = novaPagina({ titulo: 'Da equipe', origens: [] });
  const doAluno = novaPagina({ tipo: 'FEEDBACKS', titulo: 'Feedbacks', itens: ['Muito bom'], origens: ['x'] });
  expect(semTextoDeAluno([daEquipe, doAluno])).toEqual([daEquipe]);
  expect(semTextoDeAluno([doAluno, doAluno])).toEqual([novaPagina()]);
});

test('escondida é a página de aluno que chega sem nada escrito', () => {
  expect(textoEscondido(novaPagina({ tipo: 'FEEDBACKS', origens: ['x'] }))).toBe(true);
  expect(textoEscondido(novaPagina({ tipo: 'FEEDBACKS', itens: ['Muito bom'], origens: ['x'] }))).toBe(false);
  expect(textoEscondido(novaPagina())).toBe(false);
});

it('com a chave desligada, só quem já autorizou vê a linha da Conta', () => {
  expect(usoDoFeedbackAparece(null, false)).toBe(false);
  expect(usoDoFeedbackAparece(undefined, false)).toBe(false);
  expect(usoDoFeedbackAparece('2027-01-02T12:00:00Z', false)).toBe(true);
  expect(usoDoFeedbackAparece(null, true)).toBe(true);
});

test('o que se juntou é de quem juntou, e some ao esquecer', () => {
  guardarFeedbacks('u1', [{ texto: ' um ', origem: 'x' }, { texto: 'dois', origem: 'y' }]);
  expect(feedbacksGuardados('u1')).toEqual([{ texto: 'um', origem: 'x' }, { texto: 'dois', origem: 'y' }]);
  expect(feedbacksGuardados('u2')).toEqual([]);
  esquecerFeedbacks();
  expect(feedbacksGuardados('u1')).toEqual([]);
});
