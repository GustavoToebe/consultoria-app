import { DIAS_FILA_RETIDA } from './repositorioLocal';

type Modulo = typeof import('./arquivoDeMidia.web');

const mockKv = new Map<string, string>();
jest.mock('./armazenamento', () => ({ asyncStorage: { ler: async (c: string) => mockKv.get(c) ?? null } }));
jest.mock('./arquivoDeMidia', () => jest.requireActual('./arquivoDeMidia.web'));
const mockEnviarFoto = jest.fn(async (..._a: unknown[]) => ({}));
jest.mock('../api/rotas', () => ({ enviarFotoDaSessao: (...a: unknown[]) => mockEnviarFoto(...a) }));
jest.mock('../aluno/atualizacao/fotos/enviarFotoDoAparelho', () => ({ anexarFoto: jest.fn() }));

/** IndexedDB mínimo: um depósito, operações aplicadas ao fim da transação, abort quando "não há espaço". */
function indexedDbFalso() {
  const dados = new Map<string, unknown>();
  const estado = { cheio: false, preso: false };
  const transaction = () => {
    const ops: (() => void)[] = [];
    const transacao = { error: null as unknown, oncomplete: () => {}, onabort: () => {}, objectStore: () => deposito };
    const deposito = {
      put: (v: unknown, k: string) => {
        ops.push(() => {
          if (estado.cheio) throw new Error('QuotaExceededError');
          dados.set(k, v);
        });
      },
      delete: (k: string) => void ops.push(() => dados.delete(k)),
      get: (k: string) => {
        const pedido = { result: undefined as unknown };
        ops.push(() => (pedido.result = dados.get(k)));
        return pedido;
      },
      openCursor: () => {
        const pedido = { result: null as unknown, onsuccess: () => {} };
        ops.push(() => {
          for (const [key, value] of [...dados]) {
            pedido.result = {
              key,
              value,
              delete: () => {
                if (estado.preso) throw new Error('UnknownError');
                dados.delete(key);
              },
              continue: () => {},
            };
            pedido.onsuccess();
          }
        });
        return pedido;
      },
    };
    queueMicrotask(() => {
      try {
        ops.forEach((op) => op());
        transacao.oncomplete();
      } catch (erro) {
        transacao.error = erro;
        transacao.onabort();
      }
    });
    return transacao;
  };
  const open = () => {
    const pedido = { result: { transaction, close: () => {} }, onsuccess: () => {} };
    queueMicrotask(() => pedido.onsuccess());
    return pedido;
  };
  return { dados, estado, indexedDB: { open } };
}

/** Módulo novo = página recarregada (a memória some, o IndexedDB fica). */
function carregarPagina(): Modulo {
  let modulo!: Modulo;
  jest.isolateModules(() => {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    modulo = require('./arquivoDeMidia.web') as Modulo;
  });
  return modulo;
}

const global_ = globalThis as unknown as { indexedDB?: unknown };
const foto = new Blob(['x']);
let banco: ReturnType<typeof indexedDbFalso>;
beforeEach(() => {
  mockKv.clear();
  banco = indexedDbFalso();
  global_.indexedDB = banco.indexedDB;
});
afterEach(() => {
  delete global_.indexedDB;
  jest.restoreAllMocks();
});
const esperar = () => new Promise((ok) => setTimeout(ok, 0));
const emDias = (dias: number) => jest.spyOn(Date, 'now').mockReturnValue(new Date().getTime() + dias * 86_400_000);

describe('mídia do treino na web', () => {
  it('sobrevive a recarregar e sai depois de enviada', async () => {
    await carregarPagina().guardarMidiaLocal('ana', 'blob:1', 'FOTO', foto);
    const pagina = carregarPagina();
    expect(pagina.midiaLocalDisponivel('blob:1')).toBe(false);
    await pagina.carregarMidiaLocal('blob:1');
    expect(pagina.arquivoEmMemoria('blob:1')).toBe(foto);
    pagina.apagarMidiaLocal('blob:1');
    await esperar();
    expect(banco.dados.size).toBe(0);
  });

  it('"Sair" apaga só o do usuário e não deixa gravação atrasada; entrar de novo libera', async () => {
    const pagina = carregarPagina();
    await pagina.guardarMidiaLocal('ana', 'blob:a', 'FOTO', foto);
    await pagina.guardarMidiaLocal('bia', 'blob:b', 'FOTO', foto);
    await pagina.apagarTodasAsMidiasLocais('ana');
    expect([...banco.dados.keys()]).toEqual(['blob:b']);
    await pagina.guardarMidiaLocal('ana', 'blob:atrasada', 'FOTO', foto);
    expect([...banco.dados.keys()]).toEqual(['blob:b']);
    await pagina.conciliarMidiasLocais('ana', async () => []);
    await pagina.guardarMidiaLocal('ana', 'blob:nova', 'FOTO', foto);
    expect([...banco.dados.keys()]).toEqual(['blob:b', 'blob:nova']);
  });

  it('a varredura apaga a sobra sem item na fila, mas não a recém-gravada nem a de outro usuário', async () => {
    const pagina = carregarPagina();
    await pagina.guardarMidiaLocal('ana', 'blob:na-fila', 'FOTO', foto);
    await pagina.guardarMidiaLocal('ana', 'blob:sobra', 'FOTO', foto);
    await pagina.guardarMidiaLocal('bia', 'blob:bia', 'FOTO', foto);
    await pagina.conciliarMidiasLocais('ana', async () => ['blob:na-fila']);
    expect(banco.dados.size).toBe(3);
    emDias(1);
    await pagina.conciliarMidiasLocais('ana', async () => ['blob:na-fila']);
    expect([...banco.dados.keys()]).toEqual(['blob:na-fila', 'blob:bia']);
  });

  it(`depois de ${DIAS_FILA_RETIDA} dias apaga de qualquer usuário`, async () => {
    const pagina = carregarPagina();
    await pagina.guardarMidiaLocal('ana', 'blob:a', 'FOTO', foto);
    emDias(DIAS_FILA_RETIDA - 1);
    await pagina.apagarMidiasVencidas();
    expect(banco.dados.size).toBe(1);
    emDias(DIAS_FILA_RETIDA);
    await pagina.apagarMidiasVencidas();
    expect(banco.dados.size).toBe(0);
  });

  it('sem espaço ou sem IndexedDB, salva do mesmo jeito, só na aba', async () => {
    banco.estado.cheio = true;
    const cheio = carregarPagina();
    await expect(cheio.guardarMidiaLocal('ana', 'blob:1', 'FOTO', foto)).resolves.toBe('blob:1');
    expect(cheio.midiaLocalDisponivel('blob:1')).toBe(true);
    expect(banco.dados.size).toBe(0);

    delete global_.indexedDB;
    const semBanco = carregarPagina();
    await expect(semBanco.guardarMidiaLocal('ana', 'blob:2', 'FOTO', foto)).resolves.toBe('blob:2');
    expect(semBanco.arquivoEmMemoria('blob:2')).toBe(foto);
    await semBanco.carregarMidiaLocal('blob:outra');
    await semBanco.apagarTodasAsMidiasLocais('ana');
    expect(semBanco.midiaLocalDisponivel('blob:2')).toBe(false);
  });
});

it('IndexedDB que não apaga: rejeita (o "Sair e apagar" não diz que apagou) e volta a aceitar foto', async () => {
  const pagina = carregarPagina();
  await pagina.guardarMidiaLocal('ana', 'blob:a', 'FOTO', foto);
  banco.estado.preso = true;
  await expect(pagina.apagarTodasAsMidiasLocais('ana')).rejects.toThrow('UnknownError');
  expect(pagina.midiaLocalDisponivel('blob:a')).toBe(true);
  banco.estado.preso = false;
  await pagina.guardarMidiaLocal('ana', 'blob:b', 'VIDEO', foto);
  expect(banco.dados.size).toBe(2);
  await pagina.apagarTodasAsMidiasLocais('ana');
  expect(banco.dados.size).toBe(0);
});

it('dono com fila retida segue o prazo da fila; fila vencida leva a mídia mesmo recente', async () => {
  const pagina = carregarPagina();
  await pagina.guardarMidiaLocal('ana', 'blob:a', 'FOTO', foto);
  await pagina.guardarMidiaLocal('bia', 'blob:b', 'FOTO', foto);
  await pagina.guardarMidiaLocal('caio', 'blob:c', 'FOTO', foto);
  await pagina.apagarMidiasVencidas([], ['bia']);
  expect([...banco.dados.keys()]).toEqual(['blob:a', 'blob:c']);
  emDias(DIAS_FILA_RETIDA + 5);
  await pagina.apagarMidiasVencidas(['ana'], []);
  expect([...banco.dados.keys()]).toEqual(['blob:a']);
});

it('computador compartilhado: a mídia fica só na aba, nada vai ao IndexedDB, e o envio funciona', async () => {
  mockKv.set('overtraining:desktop:computador_compartilhado', 'true');
  let pagina!: Modulo;
  let envio!: typeof import('./enviarMidia');
  jest.isolateModules(() => {
    /* eslint-disable @typescript-eslint/no-require-imports */
    pagina = require('./arquivoDeMidia.web') as Modulo;
    envio = require('./enviarMidia') as typeof import('./enviarMidia');
    /* eslint-enable @typescript-eslint/no-require-imports */
  });

  await pagina.guardarMidiaLocal('ana', 'blob:1', 'FOTO', foto);
  expect(banco.dados.size).toBe(0);
  await envio.enviarMidiaDoAparelho({ id: 'm1', sessaoConcluidaId: 's1', tipo: 'FOTO', uriLocal: 'blob:1' } as never);

  expect(mockEnviarFoto).toHaveBeenCalled();
  expect(banco.dados.size).toBe(0);
});
