import type { Desafio } from '../api/comunidadeTipos';
import { apagarDoDeposito, gravarNoDeposito, lerDoDeposito } from './depositoDeRascunhos';
import {
  apagarRascunhosDeTentativa, carregarRascunhos, chaveDaTentativa, esquecerRascunho, guardarRascunho, lerRascunho, temRascunho,
} from './rascunhosDeTentativa';

jest.mock('expo-file-system', () => ({ Paths: { cache: { uri: 'file:///cache/' } } }));
jest.mock('expo-crypto', () => ({ randomUUID: () => 'id-novo', getRandomBytes: () => new Uint8Array(16) }));
jest.mock('../../modules/cortar-video', () => ({ apagarVideoCortado: jest.fn() }));
jest.mock('./arquivoDeMidia', () => ({ apagarMidiaLocal: jest.fn() }));
jest.mock('./depositoDeRascunhos', () => ({ gravarNoDeposito: jest.fn(), apagarDoDeposito: jest.fn(), lerDoDeposito: jest.fn(async () => []) }));

const DESAFIO = { id: 'c1', placar: [{ nome: 'Colega Fictício' }], paraConferir: [], revisao: null } as unknown as Desafio;
const PREENCHIDO = { id: 't1', cargaKg: 70, repeticoes: 2, video: null };
const chave = chaveDaTentativa('u1', 'c1');
const assentar = () => carregarRascunhos('ninguem');

beforeEach(() => jest.clearAllMocks());

test('o preenchido vai para o aparelho sem dado de colega; vazio, enviado ou descartado sai dele', async () => {
  guardarRascunho('u1', DESAFIO, PREENCHIDO);
  await assentar();
  expect(gravarNoDeposito).toHaveBeenCalledWith(expect.objectContaining({ usuarioId: 'u1', desafioId: 'c1', id: 't1', cargaKg: 70, desafio: expect.objectContaining({ placar: [] }) }));
  expect(temRascunho(chave)).toBe(true);

  guardarRascunho('u1', DESAFIO, { ...PREENCHIDO, cargaKg: null, repeticoes: null });
  await assentar();
  expect(apagarDoDeposito).toHaveBeenLastCalledWith('u1', 'c1');

  guardarRascunho('u1', DESAFIO, PREENCHIDO);
  await esquecerRascunho('u1', 'c1');
  expect(temRascunho(chave)).toBe(false);
  expect(apagarDoDeposito).toHaveBeenLastCalledWith('u1', 'c1');
});

test('o que está no aparelho volta para a memória sem passar por cima do que já está nela', async () => {
  (lerDoDeposito as jest.Mock).mockResolvedValueOnce([{ usuarioId: 'u2', desafioId: 'c1', id: 't7', cargaKg: 55, repeticoes: 1, video: null, desafio: DESAFIO }]);
  expect(await carregarRascunhos('u2')).toEqual([DESAFIO]);
  expect(lerRascunho(chaveDaTentativa('u2', 'c1'))).toEqual({ id: 't7', cargaKg: 55, repeticoes: 1, video: null });
  guardarRascunho('u2', DESAFIO, { ...PREENCHIDO, cargaKg: 80 });
  (lerDoDeposito as jest.Mock).mockResolvedValueOnce([{ usuarioId: 'u2', desafioId: 'c1', id: 't7', cargaKg: 55, repeticoes: 1, video: null, desafio: DESAFIO }]);
  await carregarRascunhos('u2');
  expect(lerRascunho(chaveDaTentativa('u2', 'c1')).cargaKg).toBe(80);
});

test('depois do Sair, um formulário ainda aberto não regrava', async () => {
  guardarRascunho('u3', DESAFIO, PREENCHIDO);
  await apagarRascunhosDeTentativa('u3');
  expect(apagarDoDeposito).toHaveBeenLastCalledWith('u3');
  (gravarNoDeposito as jest.Mock).mockClear();
  guardarRascunho('u3', DESAFIO, PREENCHIDO);
  await assentar();
  expect(gravarNoDeposito).not.toHaveBeenCalled();
  expect(temRascunho(chaveDaTentativa('u3', 'c1'))).toBe(false);
});
