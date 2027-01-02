import { indexedDbFalso } from './bancoDoNavegador.apoioTeste';
import type { RascunhoGuardado } from './depositoDeRascunhos';
import { apagarDoDeposito, apagarRascunhosVencidos, esvaziarDeposito, gravarNoDeposito, lerDoDeposito } from './depositoDeRascunhos.web';
import { DIAS_FILA_RETIDA } from './repositorioLocal';

/** O depósito de verdade da web (IndexedDB simulado). */
const mockKv = new Map<string, string>();
jest.mock('./armazenamento', () => ({ asyncStorage: { ler: async (c: string) => mockKv.get(c) ?? null } }));

const MODO = 'overtraining:desktop:computador_compartilhado';
const DIA = 86_400_000;
const registro = (usuarioId: string, desafioId = 'c1', diasAtras = 0): RascunhoGuardado =>
  ({ usuarioId, desafioId, id: 't1', cargaKg: 70, repeticoes: 1, video: null, desafio: {} as RascunhoGuardado['desafio'], guardadoEm: Date.now() - diasAtras * DIA });

const global_ = globalThis as unknown as { indexedDB?: unknown };
let banco: ReturnType<typeof indexedDbFalso>;
beforeEach(() => {
  mockKv.clear();
  banco = indexedDbFalso();
  global_.indexedDB = banco.indexedDB;
});
afterAll(() => {
  delete global_.indexedDB;
});
const chaves = () => [...banco.dados.keys()];

it('grava por dono e campeonato; lê e apaga só o do usuário', async () => {
  await gravarNoDeposito(registro('ana'));
  await gravarNoDeposito(registro('ana', 'c2'));
  await gravarNoDeposito(registro('bia'));
  expect((await lerDoDeposito('ana')).map((r) => r.desafioId)).toEqual(['c1', 'c2']);
  await apagarDoDeposito('ana', 'c1');
  expect(chaves()).toEqual(['ana|c2', 'bia|c1']);
  await apagarDoDeposito('ana');
  expect(chaves()).toEqual(['bia|c1']);
});

it('não apagou: rejeita; sem IndexedDB nada foi ao disco e resolve', async () => {
  await gravarNoDeposito(registro('ana'));
  banco.estado.preso = true;
  await expect(apagarDoDeposito('ana')).rejects.toThrow('UnknownError');
  delete global_.indexedDB;
  await expect(apagarDoDeposito('ana')).resolves.toBeUndefined();
  await expect(esvaziarDeposito()).resolves.toBeUndefined();
  await expect(apagarRascunhosVencidos()).resolves.toBeUndefined();
});

it(`depois de ${DIAS_FILA_RETIDA} dias sai, de qualquer usuário`, async () => {
  await gravarNoDeposito(registro('ana', 'c1', DIAS_FILA_RETIDA));
  await gravarNoDeposito(registro('ana', 'c2', DIAS_FILA_RETIDA - 1));
  await gravarNoDeposito(registro('bia', 'c1', DIAS_FILA_RETIDA + 1));
  await apagarRascunhosVencidos();
  expect(chaves()).toEqual(['ana|c2']);
});

describe('computador compartilhado ligado depois de já haver rascunho no disco', () => {
  beforeEach(async () => {
    await gravarNoDeposito(registro('ana'));
    await gravarNoDeposito(registro('bia'));
    mockKv.set(MODO, 'true');
  });

  it('gravar apaga o registro antigo da chave e não grava o novo', async () => {
    await gravarNoDeposito(registro('ana'));
    expect(chaves()).toEqual(['bia|c1']);
  });

  it('ler esvazia o depósito e não devolve nada', async () => {
    expect(await lerDoDeposito('ana')).toEqual([]);
    expect(chaves()).toEqual([]);
  });

  it('a abertura do app esvazia', async () => {
    await apagarRascunhosVencidos();
    expect(chaves()).toEqual([]);
  });
});
