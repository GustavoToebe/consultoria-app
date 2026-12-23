import type { SituacaoDoDesafio } from '../api/comunidadeTipos';
import { avisoDoPrazo, errosDoDesafio, pedidoDoDesafio, podeParticipar, podeSair, rascunhoDoDesafio } from './desafios';

const valido = { titulo: ' Outubro ', descricao: '', inicio: '01/10/2026', fim: '31/10/2026', podId: '', premio: 'Camiseta', empate: 'Sorteio' };

test('rascunho vazio pede os obrigatórios e a descrição é opcional', () => {
  expect(Object.keys(errosDoDesafio(rascunhoDoDesafio())).sort()).toEqual(['empate', 'fim', 'inicio', 'premio', 'titulo']);
  expect(errosDoDesafio(valido)).toEqual({});
  expect(errosDoDesafio({ ...valido, fim: '30/09/2026' })).toEqual({ fim: 'O término não pode ser antes do início.' });
  expect(errosDoDesafio({ ...valido, fim: '31/02/2026' })).toEqual({ fim: 'Informe o término.' });
});

test('o pedido vai em ISO, sem espaços e com grupo nulo para todos', () => {
  expect(pedidoDoDesafio(valido)).toEqual({ titulo: 'Outubro', descricao: '', premio: 'Camiseta', empate: 'Sorteio',
    inicio: '2026-10-01', fim: '2026-10-31', podId: null });
});

test('entrar só antes do fim; sair até o resultado fechar', () => {
  const casos: [SituacaoDoDesafio, boolean, boolean][] = [
    ['AGENDADO', true, true], ['EM_ANDAMENTO', true, true], ['PROVISORIO', false, true], ['ENCERRADO', false, false], ['CANCELADO', false, false],
  ];
  for (const [situacao, entra, sai] of casos) {
    expect(podeParticipar({ situacao, participando: false })).toBe(entra);
    expect(podeSair({ situacao, participando: true })).toBe(sai);
    expect(podeParticipar({ situacao, participando: true })).toBe(false);
  }
});

test('o prazo de sincronizar só é dito enquanto importa', () => {
  const sincronizaAte = '2026-11-03T03:00:00Z';
  expect(avisoDoPrazo({ situacao: 'PROVISORIO', sincronizaAte })).toContain('Resultado provisório');
  expect(avisoDoPrazo({ situacao: 'EM_ANDAMENTO', sincronizaAte })).toContain('sincronizar até');
  expect(avisoDoPrazo({ situacao: 'ENCERRADO', sincronizaAte })).toBeNull();
});
