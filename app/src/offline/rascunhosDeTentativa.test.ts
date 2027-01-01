import type { Desafio } from '../api/comunidadeTipos';
import { apagarDoDeposito, gravarNoDeposito, lerDoDeposito } from './depositoDeRascunhos';
import {
  apagarRascunhosDeTentativa, carregarRascunhos, chaveDaTentativa, conciliarRascunhos, esquecerRascunho, guardarRascunho, lerRascunho, temRascunho,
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

test('só a última mudança pendente vai ao disco, com a hora; no Sair as pendentes são descartadas', async () => {
  for (const cargaKg of [1, 2, 3]) guardarRascunho('u4', DESAFIO, { ...PREENCHIDO, cargaKg });
  await assentar();
  expect(gravarNoDeposito).toHaveBeenCalledTimes(1);
  expect(gravarNoDeposito).toHaveBeenCalledWith(expect.objectContaining({ cargaKg: 3, guardadoEm: expect.any(Number) }));
  jest.mocked(gravarNoDeposito).mockClear();
  guardarRascunho('u4', DESAFIO, { ...PREENCHIDO, cargaKg: 4 });
  await apagarRascunhosDeTentativa('u4');
  expect(gravarNoDeposito).not.toHaveBeenCalled();
});

test('não apagou: rejeita, o rascunho fica na tela e volta a ser gravado', async () => {
  const daU5 = chaveDaTentativa('u5', 'c1');
  guardarRascunho('u5', DESAFIO, PREENCHIDO);
  for (const apagar of [() => apagarRascunhosDeTentativa('u5'), () => esquecerRascunho('u5', 'c1')]) {
    jest.mocked(apagarDoDeposito).mockRejectedValueOnce(new Error('preso'));
    await expect(apagar()).rejects.toThrow('preso');
    expect(temRascunho(daU5)).toBe(true);
  }
  jest.mocked(gravarNoDeposito).mockClear();
  guardarRascunho('u5', DESAFIO, { ...PREENCHIDO, cargaKg: 90 });
  await assentar();
  expect(gravarNoDeposito).toHaveBeenCalledTimes(1);
});

test('leitura em andamento não traz de volta o que saiu no Sair ou foi esquecido', async () => {
  const guardado = (usuarioId: string) => ({ usuarioId, desafioId: 'c1', id: 't9', cargaKg: 55, repeticoes: 1, video: null, desafio: DESAFIO, guardadoEm: Date.now() });
  for (const [usuarioId, apagar] of [['u6', () => apagarRascunhosDeTentativa('u6')], ['u7', () => esquecerRascunho('u7', 'c1')]] as const) {
    let soltar!: () => void;
    jest.mocked(lerDoDeposito).mockReturnValueOnce(new Promise((ok) => { soltar = () => ok([guardado(usuarioId)]); }));
    const leitura = carregarRascunhos(usuarioId);
    const saida = apagar();
    await Promise.resolve();
    soltar();
    await Promise.all([leitura, saida]);
    expect(temRascunho(chaveDaTentativa(usuarioId, 'c1'))).toBe(false);
  }
});

test('campeonato que saiu da lista leva o rascunho; o dos outros campeonatos e usuários fica', async () => {
  guardarRascunho('u8', DESAFIO, PREENCHIDO);
  guardarRascunho('u8', { ...DESAFIO, id: 'c2' }, PREENCHIDO);
  guardarRascunho('u9', DESAFIO, PREENCHIDO);
  await conciliarRascunhos('u8', ['c2']);
  expect(temRascunho(chaveDaTentativa('u8', 'c1'))).toBe(false);
  expect(temRascunho(chaveDaTentativa('u8', 'c2'))).toBe(true);
  expect(temRascunho(chaveDaTentativa('u9', 'c1'))).toBe(true);
  expect(apagarDoDeposito).toHaveBeenLastCalledWith('u8', 'c1');
});
