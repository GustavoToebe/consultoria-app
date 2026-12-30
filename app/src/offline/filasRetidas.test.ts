import { apagarMidiasVencidas, apagarTodasAsMidiasLocais } from './arquivoDeMidia';
import type { ChaveValor } from './armazenamento';
import { CHAVE_FILAS_RETIDAS, varrerFilasRetidas } from './filasRetidas';
import type { RepositorioLocal, SituacaoDaFilaRetida } from './repositorioLocal';

jest.mock('@react-native-async-storage/async-storage', () =>
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);
let mockEhDesktop = false;
jest.mock('../plataforma/ambiente', () => ({ ehDesktop: () => mockEhDesktop }));
jest.mock('./abrirRepositorio', () => ({ abrirRepositorio: jest.fn() }));
jest.mock('./arquivoDeMidia', () => ({ apagarTodasAsMidiasLocais: jest.fn(), apagarMidiasVencidas: jest.fn() }));

const dados = new Map<string, string>();
const kv: ChaveValor = {
  ler: async (c) => dados.get(c) ?? null,
  gravar: async (c, v) => void dados.set(c, v),
  apagar: async (cs) => cs.forEach((c) => dados.delete(c)),
  chaves: async () => [...dados.keys()],
};
const situacoes: Record<string, SituacaoDaFilaRetida> = { ana: 'retida', bia: 'vencida', caio: 'nenhuma' };
const abrir = jest.fn((id: string) => ({ descartarFilaRetidaVencida: async () => situacoes[id], fechar: async () => undefined }) as unknown as RepositorioLocal);

beforeEach(() => {
  jest.clearAllMocks();
  mockEhDesktop = false;
  dados.set(CHAVE_FILAS_RETIDAS, '["ana","bia","caio"]');
});

it('diz à mídia quem segue com fila retida e quem teve a fila vencida', async () => {
  await varrerFilasRetidas({ kv, abrir });
  expect(apagarMidiasVencidas).toHaveBeenCalledWith(['ana'], ['bia']);
  // Celular (o padrão do jest): os arquivos de foto e vídeo saem com a fila vencida, e só os dela.
  expect(jest.mocked(apagarTodasAsMidiasLocais).mock.calls).toEqual([['bia']]);
});

it('no desktop o banco aberto é de uma conta só: a varredura não o lê nem tira ninguém da lista', async () => {
  mockEhDesktop = true;
  await varrerFilasRetidas({ kv, abrir });
  expect(abrir).not.toHaveBeenCalled();
  expect(dados.get(CHAVE_FILAS_RETIDAS)).toBe('["ana","bia","caio"]');
  expect(apagarMidiasVencidas).toHaveBeenCalledWith(['ana', 'bia', 'caio'], []);
});

it.each([true, false])('quem acabou de entrar não perde a mídia pela idade (desktop: %s)', async (desktop) => {
  mockEhDesktop = desktop;
  dados.delete(CHAVE_FILAS_RETIDAS);
  await varrerFilasRetidas({ kv, abrir, exceto: 'dora' });
  expect(apagarMidiasVencidas).toHaveBeenCalledWith(['dora'], []);
});
