import { apagarCopiaDoInicio, copiaDoInicio } from './copiaDoInicio';

const mockKv = new Map<string, string>();
jest.mock('../plataforma/ambiente', () => ({ ehDesktop: () => true }));
jest.mock('./repositorioDesktop', () => ({
  chaveValorDesktop: {
    ler: async (chave: string) => mockKv.get(chave) ?? null,
    gravar: async (chave: string, valor: string) => void mockKv.set(chave, valor),
    chaves: async () => [...mockKv.keys()],
    apagar: async (chaves: string[]) => chaves.forEach((chave) => mockKv.delete(chave)),
  },
}));

beforeEach(() => mockKv.clear());

it('guarda sem as datas e lê de volta', async () => {
  copiaDoInicio()?.guardar('painel:2026-12-31', { n: 1 }, 5);
  expect(await copiaDoInicio()?.ler('painel:2027-01-01')).toEqual({ em: 5, dados: { n: 1 } });
});

it('resposta que chega depois do apagamento não volta ao banco (já pode ser o de outra conta)', async () => {
  const antes = copiaDoInicio();
  await apagarCopiaDoInicio();
  antes?.guardar('painel', { de: 'A' }, 1);
  expect(mockKv.size).toBe(0);
  copiaDoInicio()?.guardar('painel', { de: 'B' }, 2);
  expect(mockKv.size).toBe(1);
});
