import AsyncStorage from '@react-native-async-storage/async-storage';

import { guardarSessao, limparSessaoLocal, renovarSessao } from '../api/cliente';
import * as rotas from '../api/rotas';
import { CHAVE_PERFIL } from './chavePerfil';
import { SessaoProvider, useSessao } from './SessaoProvider';

/**
 * Aberta sem internet: na web a volta da rede pode avisar duas vezes (o `navigator.connection` e o `online` repassado em
 * `ui/redeNaWeb`). Dois avisos seguidos são uma renovação e uma abertura.
 */
jest.mock('@react-native-async-storage/async-storage', () =>
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);
const mockOuvintes = new Set<(estado: { isConnected: boolean }) => void>();
jest.mock('@react-native-community/netinfo', () => ({
  addEventListener: (ouvinte: (estado: { isConnected: boolean }) => void) => {
    mockOuvintes.add(ouvinte);
    return () => mockOuvintes.delete(ouvinte);
  },
}));

const mockUsuario = { id: 'aluno-1', papel: 'ALUNO', nome: 'Aluno Fictício' };
jest.mock('../api/cliente', () => ({
  aoAcessoPausado: jest.fn(),
  aoAcessoEncerrado: jest.fn(),
  aoContratoPendente: jest.fn(),
  aoTesteEncerrado: jest.fn(),
  aoCicloDesligado: jest.fn(),
  aoRetornoDesligado: jest.fn(),
  aoVitrineDesligada: jest.fn(),
  aoLojaDesligada: jest.fn(),
  aoMarketplaceDesligado: jest.fn(),
  aoEncerrar: jest.fn(),
  definirSessaoSemRenovacao: jest.fn(),
  definirUsuarioDaSessao: jest.fn(),
  ErroApi: class ErroApi extends Error { semConexao = false; },
  fimDefinitivoDaSessao: jest.fn(() => null),
  guardarSessao: jest.fn(async () => undefined),
  limparSessaoLocal: jest.fn(async () => undefined),
  recusadaPorTrocaDeUsuario: jest.fn(() => false),
  renovarSessao: jest.fn(),
}));
jest.mock('../api/rotas', () => ({
  eu: jest.fn(async () => ({ usuario: mockUsuario, marca: { nome: 'Marca Fictícia' } })),
}));
jest.mock('../offline/filasRetidas', () => ({ varrerFilasRetidas: jest.fn(async () => undefined) }));
jest.mock('./armazenamentoSeguro', () => ({ lerRefresh: jest.fn(async () => null) }));

// eslint-disable-next-line @typescript-eslint/no-require-imports
const Renderer = require('react-test-renderer') as typeof import('react-test-renderer');
const { ErroApi } = jest.requireMock('../api/cliente') as { ErroApi: new () => Error & { semConexao: boolean } };

let montado: import('react-test-renderer').ReactTestRenderer | null = null;
afterEach(async () => {
  await Renderer.act(async () => montado?.unmount());
  montado = null;
});

/** Sessão aberta sem internet, com o perfil salvo. */
async function abertaSemInternet() {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  await AsyncStorage.setItem(CHAVE_PERFIL, JSON.stringify({ usuario: mockUsuario }));
  const renovar = renovarSessao as jest.Mock;
  const semRede = new ErroApi();
  semRede.semConexao = true;
  renovar.mockRejectedValueOnce(semRede);

  let sessao!: ReturnType<typeof useSessao>;
  function Sonda() {
    sessao = useSessao();
    return null;
  }
  await Renderer.act(async () => {
    montado = Renderer.create(<SessaoProvider><Sonda /></SessaoProvider>);
  });
  expect(sessao.offline).toBe(true);
  renovar.mockClear();
  return { renovar, sessao: () => sessao };
}

const avisarRede = () => mockOuvintes.forEach((ouvinte) => ouvinte({ isConnected: true }));

it('dois avisos seguidos de rede fazem uma renovação e uma abertura', async () => {
  const { renovar, sessao } = await abertaSemInternet();
  // A mesma promessa para quem pedir de novo, como a renovação compartilhada de verdade.
  renovar.mockReturnValue(Promise.resolve({ accessToken: 'ficticio', usuario: mockUsuario }));
  await Renderer.act(async () => {
    avisarRede();
    avisarRede();
  });

  expect(renovar).toHaveBeenCalledTimes(1);
  expect(guardarSessao).toHaveBeenCalledTimes(1);
  expect(rotas.eu).toHaveBeenCalledTimes(1);
  expect(sessao().offline).toBe(false);
});

it('a rede que volta no meio do "Sair" não renova a sessão que está sendo encerrada', async () => {
  const { renovar, sessao } = await abertaSemInternet();
  // A limpeza local parada: o encerramento ainda está em andamento quando o aviso chega.
  (limparSessaoLocal as jest.Mock).mockReturnValue(new Promise(() => undefined));
  await Renderer.act(async () => {
    void sessao().sair();
  });
  await Renderer.act(async () => avisarRede());

  expect(limparSessaoLocal).toHaveBeenCalled();
  expect(renovar).not.toHaveBeenCalled();
});
