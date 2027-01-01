import { apagarCopiaDoInicio, conciliarCopiaDoInicio, copiaDoInicio } from './copiaDoInicio';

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

it('acesso mudou: a resposta pedida antes não se grava e o registro de outro acesso sai', async () => {
  await conciliarCopiaDoInicio({ permissoes: ['B', 'A'] });
  const antes = copiaDoInicio()!;
  antes.guardar('painel', { n: 1 }, 1);
  await conciliarCopiaDoInicio({ permissoes: ['A', 'B'] }); // só a ordem mudou
  expect(await copiaDoInicio()!.ler('painel')).toEqual({ em: 1, dados: { n: 1 } });

  await conciliarCopiaDoInicio({ permissoes: ['A'] });
  expect(mockKv.size).toBe(0);
  antes.guardar('painel', { n: 2 }, 2);
  expect(mockKv.size).toBe(0);

  // Registro que a varredura não alcançou.
  mockKv.set('copia-inicio:painel', JSON.stringify({ em: 3, dados: 'velho', acesso: 'outro' }));
  expect(await copiaDoInicio()!.ler('painel')).toBeNull();
  expect(mockKv.size).toBe(0);
});
