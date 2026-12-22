import { createElement } from 'react';
import { act, create } from 'react-test-renderer';

import { FotoRecusada, MENSAGEM_SEM_CAMERA } from '../atualizacao/fotos/prepararFoto';
import { useFotoNoCartao } from './useFotoNoCartao';

const mockAvisar = jest.fn();
const mockEscolher = jest.fn();
jest.mock('../../ui/Aviso', () => ({ useAviso: () => ({ avisar: mockAvisar }) }));
jest.mock('../atualizacao/fotos/aplicarAjuste', () => ({ aplicarAjuste: jest.fn() }));
jest.mock('./fotoDoCartao', () => ({ fotoProntaComoDataUri: jest.fn() }));
jest.mock('../atualizacao/fotos/prepararFoto', () => {
  const real = jest.requireActual('../atualizacao/fotos/prepararFoto');
  return { ...real, escolherFoto: (...a: unknown[]) => mockEscolher(...a) };
});

beforeAll(() => { (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true; });
afterEach(() => jest.clearAllMocks());

function montar() {
  const atual: { v: ReturnType<typeof useFotoNoCartao> | null } = { v: null };
  function Sonda() {
    atual.v = useFotoNoCartao(null);
    return null;
  }
  act(() => { create(createElement(Sonda)); });
  return () => atual.v!;
}

describe('foto do cartão: câmera negada (21/12)', () => {
  it('mostra o aviso da tela (semCamera) em vez do toast, e "Remover foto" o tira', async () => {
    mockEscolher.mockRejectedValue(new FotoRecusada(MENSAGEM_SEM_CAMERA, 'permissao'));
    const hook = montar();
    let entrou: boolean | undefined;
    await act(async () => { entrou = await hook().escolher('camera'); });
    expect(entrou).toBe(false);
    expect(hook().semCamera).toBe(true);
    expect(mockAvisar).not.toHaveBeenCalled();
    act(() => hook().remover());
    expect(hook().semCamera).toBe(false);
  });

  it('outra recusa (foto grande) continua no toast, sem o aviso da câmera', async () => {
    mockEscolher.mockRejectedValue(new FotoRecusada('Foto grande demais.', 'grande'));
    const hook = montar();
    await act(async () => { await hook().escolher('galeria'); });
    expect(hook().semCamera).toBe(false);
    expect(mockAvisar).toHaveBeenCalledWith('Foto grande demais.', 'perigo');
  });

  it('tentar de novo limpa o aviso antes de pedir outra vez', async () => {
    mockEscolher.mockRejectedValueOnce(new FotoRecusada(MENSAGEM_SEM_CAMERA, 'permissao')).mockResolvedValueOnce(null);
    const hook = montar();
    await act(async () => { await hook().escolher('camera'); });
    expect(hook().semCamera).toBe(true);
    await act(async () => { await hook().escolher('galeria'); });
    expect(hook().semCamera).toBe(false);
  });
});
