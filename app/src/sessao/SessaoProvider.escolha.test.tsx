import { guardarSessao } from '../api/cliente';
import * as rotas from '../api/rotas';
import { SessaoProvider, useSessao } from './SessaoProvider';

/**
 * "Entrar como" (várias contas no mesmo e-mail): quando a senha ou o código bate em mais de uma conta, o `entrar` devolve a
 * escolha sem abrir nada; o `escolherConta` abre a sessão da conta escolhida. API e armazenamento simulados.
 */
jest.mock('@react-native-async-storage/async-storage', () =>
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);
jest.mock('@react-native-community/netinfo', () => ({ addEventListener: jest.fn(() => jest.fn()) }));

const mockLogin = { accessToken: 'a', usuario: { id: 'treinador-1', papel: 'TREINADOR', nome: 'Treinador Fictício' } };
const mockEscolha = {
  token: 'token-ficticio',
  contas: [
    { usuarioId: 'aluno-1', papel: 'ALUNO', consultoriaNome: 'Consultoria A', consultoriaLogoUrl: null },
    { usuarioId: 'treinador-1', papel: 'TREINADOR', consultoriaNome: 'Consultoria B', consultoriaLogoUrl: null },
  ],
};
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
  renovarSessao: jest.fn(async () => null),
}));
jest.mock('../api/rotas', () => ({
  eu: jest.fn(async () => ({ usuario: mockLogin.usuario, marca: { nome: 'Marca Fictícia' } })),
  entrar: jest.fn(async () => ({ escolha: mockEscolha })),
  entrarComCodigo: jest.fn(async () => ({ escolha: mockEscolha })),
  escolherConta: jest.fn(async () => mockLogin),
  sairDaApi: jest.fn(async () => undefined),
}));
jest.mock('../dominio/encerrarSessaoLocal', () => ({ apagarDadosDaSessaoLocal: jest.fn(async () => undefined) }));
jest.mock('../offline/filasRetidas', () => ({ varrerFilasRetidas: jest.fn(async () => undefined) }));
jest.mock('../offline/limparDadosDoAluno', () => ({ limparDadosDoAluno: jest.fn(async () => undefined) }));
jest.mock('../offline/arquivosTemporarios', () => ({ apagarArquivosTemporarios: jest.fn() }));
jest.mock('../pdf/logoEmMemoria', () => ({ limparLogosEmMemoria: jest.fn() }));
jest.mock('./armazenamentoSeguro', () => ({ lerRefresh: jest.fn(async () => null) }));

// eslint-disable-next-line @typescript-eslint/no-require-imports
const Renderer = require('react-test-renderer') as typeof import('react-test-renderer');

type Sessao = ReturnType<typeof useSessao>;

let montado: import('react-test-renderer').ReactTestRenderer | null = null;
afterEach(async () => {
  await Renderer.act(async () => montado?.unmount());
  montado = null;
});

async function montar(): Promise<() => Sessao> {
  let ultima!: Sessao;
  function Sonda() {
    ultima = useSessao();
    return null;
  }
  await Renderer.act(async () => {
    montado = Renderer.create(<SessaoProvider><Sonda /></SessaoProvider>);
  });
  return () => ultima;
}

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  jest.clearAllMocks();
});

describe('entrar com várias contas no e-mail', () => {
  it('a senha que bate em duas contas devolve a escolha e não abre a sessão', async () => {
    const sessao = await montar();
    let escolha: Awaited<ReturnType<Sessao['entrar']>> = null;
    await Renderer.act(async () => { escolha = await sessao().entrar('pessoa@exemplo.test', 'senha-ficticia'); });
    expect(escolha).toEqual(mockEscolha);
    expect(guardarSessao).not.toHaveBeenCalled();
    expect(sessao().situacao).not.toBe('autenticado');
  });

  it('o código que vale em duas contas também devolve a escolha', async () => {
    const sessao = await montar();
    let escolha: Awaited<ReturnType<Sessao['entrarComCodigo']>> = null;
    await Renderer.act(async () => { escolha = await sessao().entrarComCodigo('pessoa@exemplo.test', '123456'); });
    expect(escolha).toEqual(mockEscolha);
    expect(guardarSessao).not.toHaveBeenCalled();
  });

  it('escolherConta abre a sessão da conta escolhida', async () => {
    const sessao = await montar();
    await Renderer.act(async () => sessao().escolherConta('token-ficticio', 'treinador-1', '654321'));
    expect(rotas.escolherConta).toHaveBeenCalledWith('token-ficticio', 'treinador-1', '654321', undefined);
    expect(guardarSessao).toHaveBeenCalledWith(mockLogin);
    expect(sessao().situacao).toBe('autenticado');
  });

  it('login de uma conta continua abrindo direto e devolve null', async () => {
    jest.mocked(rotas.entrar).mockResolvedValueOnce(mockLogin as never);
    const sessao = await montar();
    let escolha: Awaited<ReturnType<Sessao['entrar']>> | undefined;
    await Renderer.act(async () => { escolha = await sessao().entrar('pessoa@exemplo.test', 'senha-ficticia'); });
    expect(escolha).toBeNull();
    expect(guardarSessao).toHaveBeenCalledWith(mockLogin);
  });
});
