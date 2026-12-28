import type { ColocadoNoDesafio, Desafio, SituacaoDoDesafio, TentativaParaValidar } from '../api/comunidadeTipos';
import {
  avisoDoPrazo, errosDaCorrecao, errosDoDesafio, motivoParaNaoEncerrar, pedidoDoDesafio, podeParticipar, podeSair, proximaDaFila, rascunhoDoDesafio, resultadoNoPlacar,
  resumoDoTipo, seloDoDesafio,
} from './desafios';

const valido = { ...rascunhoDoDesafio(), titulo: ' Outubro ', descricao: '', inicio: '01/10/2026', fim: '31/10/2026', podId: '', premio: 'Camiseta', empate: 'Sorteio' };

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
    ['AGENDADO', true, true], ['EM_ANDAMENTO', true, true], ['EM_VALIDACAO', false, true], ['PROVISORIO', false, true], ['ENCERRADO', false, false], ['CANCELADO', false, false],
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
  expect(avisoDoPrazo({ situacao: 'EM_ANDAMENTO', sincronizaAte, tipo: 'MARCA' })).toBeNull();
});

const marca = { ...valido, tipo: 'MARCA' as const, descricao: 'Pausa no peito.', empate: '', exercicioId: 'e1', exercicioNome: 'Supino reto' };

test('a marca pede exercício e regras, dispensa o empate e só valida a carga nas repetições', () => {
  expect(errosDoDesafio(marca)).toEqual({});
  expect(Object.keys(errosDoDesafio({ ...rascunhoDoDesafio(), tipo: 'MARCA' })).sort())
    .toEqual(['descricao', 'exercicioId', 'fim', 'inicio', 'premio', 'titulo']);
  expect(errosDoDesafio({ ...marca, criterio: 'REPETICOES' })).toHaveProperty('cargaDefinidaKg');
  expect(errosDoDesafio({ ...marca, criterio: 'REPETICOES', cargaDefinidaKg: 0 })).toEqual({});
  expect(errosDoDesafio({ ...marca, tentativasMaximas: 11 })).toEqual({ tentativasMaximas: 'Use de 1 a 10.' });
});

test('o pedido da marca leva os campos dela e só manda a carga que o critério usa', () => {
  expect(pedidoDoDesafio({ ...marca, cargaDefinidaKg: 60 })).toEqual({ titulo: 'Outubro', descricao: 'Pausa no peito.', premio: 'Camiseta', empate: '',
    inicio: '2026-10-01', fim: '2026-10-31', podId: null, tipo: 'MARCA', exercicioId: 'e1', criterio: 'CARGA', cargaDefinidaKg: null,
    tentativasMaximas: 3, placarEscondido: false, separaPorSexo: false });
  expect(pedidoDoDesafio({ ...marca, criterio: 'REPETICOES', cargaDefinidaKg: 60 }).cargaDefinidaKg).toBe(60);
});

test('em validação é âmbar só para a equipe', () => {
  expect(seloDoDesafio('EM_VALIDACAO').tipo).toBe('neutro');
  expect(seloDoDesafio('EM_VALIDACAO', true).tipo).toBe('atencao');
  expect(seloDoDesafio('EM_ANDAMENTO', true).tipo).toBe('informacao');
});

test('o resultado no placar: treinos, marca ou "—"', () => {
  const linha: ColocadoNoDesafio = { posicao: 1, nome: 'Ana', treinos: 1, voce: false };
  expect(resultadoNoPlacar(linha, undefined, 'kg')).toBe('1 treino');
  expect(resultadoNoPlacar({ ...linha, treinos: null as unknown as number }, undefined, 'kg')).toBe('—');
  expect(resultadoNoPlacar({ ...linha, cargaKg: 62.5, repeticoes: 1 }, { criterio: 'CARGA' }, 'kg')).toBe('62,5 kg · 1 repetição');
  expect(resultadoNoPlacar(linha, { criterio: 'CARGA' }, 'kg')).toBe('—');
  expect(resumoDoTipo({ tipo: 'CONSTANCIA' }, 'kg')).toBe('Constância');
  expect(resumoDoTipo({ tipo: 'MARCA', marca: { criterio: 'CARGA', exercicioNome: 'Supino reto' } as Desafio['marca'] }, 'kg')).toBe('Marca · Supino reto · Maior carga');
});

test('encerrar explica o que falta', () => {
  expect(motivoParaNaoEncerrar({ paraValidar: 0 })).toBeNull();
  expect(motivoParaNaoEncerrar({ paraValidar: 1 })).toBe('Falta validar 1 vídeo.');
  expect(motivoParaNaoEncerrar({ paraValidar: 4 })).toBe('Faltam 4 vídeos para validar.');
});

test('depois de decidir vem a seguinte que ainda espera, depois a primeira, depois nada', () => {
  const [a, b, c] = ['a', 'b', 'c'].map((id) => ({ id }) as TentativaParaValidar);
  expect(proximaDaFila([a, b, c], 'a', [b, c])).toBe('b');
  expect(proximaDaFila([a, b, c], 'a', [c])).toBe('c');
  expect(proximaDaFila([a, b, c], 'c', [a, b])).toBe('a');
  expect(proximaDaFila([a], 'a', [])).toBeNull();
});

test('a correção segue o critério do campeonato', () => {
  const t = { criterio: 'REPETICOES' as const, cargaDefinidaKg: 60, exercicioNome: 'Supino reto' };
  expect(errosDaCorrecao({ cargaKg: 60, repeticoes: 12 }, t, 'kg')).toEqual({});
  expect(errosDaCorrecao({ cargaKg: 55, repeticoes: null }, t, 'kg')).toEqual({
    cargaKg: 'Este campeonato vale com pelo menos 60 kg.', repeticoes: 'Informe as repetições.' });
});
