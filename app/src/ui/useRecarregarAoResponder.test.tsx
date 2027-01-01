import { act, create } from 'react-test-renderer';

import { ErroApi } from '../api/cliente';
import { useRecarregarAoResponder } from './useRecarregarAoResponder';

const mockOuvintes = new Set<(saiuEm: number, ok: boolean) => void>();
jest.mock('../api/cliente', () => ({
  ...jest.requireActual<object>('../api/cliente'),
  aoResponderApi: (ouvinte: (saiuEm: number, ok: boolean) => void) => {
    mockOuvintes.add(ouvinte);
    return () => mockOuvintes.delete(ouvinte);
  },
}));

const responder = (ok: boolean) => act(() => [...mockOuvintes].forEach((ouvinte) => ouvinte(0, ok)));
const recarregar = jest.fn();

function Sonda({ erro }: { erro: unknown }) {
  useRecarregarAoResponder(erro, recarregar);
  return null;
}
const montar = (erro: unknown) => act(() => void create(<Sonda erro={erro} />));

afterEach(() => {
  mockOuvintes.clear();
  recarregar.mockClear();
});

it('sem conexão: só o 2xx recarrega, e uma vez', () => {
  montar(new ErroApi(0, null, 'Sem conexão'));
  responder(false);
  expect(recarregar).not.toHaveBeenCalled();
  responder(true);
  responder(true);
  expect(recarregar).toHaveBeenCalledTimes(1);
});

it('sem erro ou com erro que não é de conexão: não assina', () => {
  montar(null);
  montar(new ErroApi(500, null, 'Falhou'));
  expect(mockOuvintes.size).toBe(0);
});
