import AsyncStorage from '@react-native-async-storage/async-storage';

import * as rotas from '../api/rotas';
import { avisarBancoMaisNovo } from '../desktop/estadoDaAtualizacao';
import { apagarDadosDaSessaoLocal } from '../dominio/encerrarSessaoLocal';
import { apagarTodasAsMidiasLocais } from '../offline/arquivoDeMidia';
import { copiaDoInicio } from '../offline/copiaDoInicio';
import { varrerFilasRetidas } from '../offline/filasRetidas';
import { limparDadosDoAluno } from '../offline/limparDadosDoAluno';
import { apagarRascunhosDeTentativa } from '../offline/rascunhosDeTentativa';
import { CHAVE_PERFIL } from './chavePerfil';
import { SessaoProvider, useSessao } from './SessaoProvider';

const CHAVE_COMPUTADOR_COMPARTILHADO = 'overtraining:desktop:computador_compartilhado';

jest.mock('@react-native-async-storage/async-storage', () =>
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);
jest.mock('@react-native-community/netinfo', () => ({ addEventListener: jest.fn(() => jest.fn()) }));

let mockEhDesktop = true;
const mockInvocarComando = jest.fn();
const mockAbrirBanco = jest.fn((..._args: unknown[]) => Promise.resolve(undefined));
const mockFecharBanco = jest.fn((..._args: unknown[]) => Promise.resolve(undefined));
const mockApagarBanco = jest.fn((..._args: unknown[]) => Promise.resolve(undefined));
let mockFimDefinitivo: 'retirado' | 'saiu' | null = null;
const mockRegistrarAutorizacao = jest.fn((..._args: unknown[]) => Promise.resolve(1_800_000_000));
const mockVerificarDesbloqueioOffline = jest.fn((..._args: unknown[]) =>
  Promise.resolve({
    permitido: true,
    motivo: 'valido',
    ultimaAutorizacaoOnlineUtc: 1_800_000_000,
    politicaOfflineHoras: 8,
    segundosRestantes: 28_800,
  }),
);

jest.mock('../desktop/estadoDaAtualizacao', () => ({ avisarBancoMaisNovo: jest.fn() }));
jest.mock('../plataforma/ambiente', () => ({
  ehDesktop: () => mockEhDesktop,
  sistemaDesktop: () => 'windows',
}));
jest.mock('../plataforma/ponteDesktop', () => ({
  invocarComandoDesktop: (...args: unknown[]) => mockInvocarComando(...args),
}));
type Banco = { ultimaAutorizacaoOnlineUtc: number | null; porEnviar: number } | null;
const mockSituacaoDoBanco = jest.fn(async (..._args: unknown[]): Promise<Banco> => null);
const mockApagarSemPendencia = jest.fn(async (..._args: unknown[]) => true);
const mockHoraDoServidor = jest.fn(async (): Promise<number | null> => null);
const mockKv = new Map<string, string>();
const mockChaves = jest.fn(async () => [...mockKv.keys()]);
jest.mock('../offline/repositorioDesktop', () => ({
  chaveValorDesktop: {
    chaves: () => mockChaves(),
    ler: async (c: string) => mockKv.get(c) ?? null,
    gravar: async (c: string, v: string) => void mockKv.set(c, v),
    apagar: async (cs: string[]) => cs.forEach((c) => mockKv.delete(c)),
  },
  abrirBancoContaDesktop: (...args: unknown[]) => mockAbrirBanco(...args),
  fecharBancoContaDesktop: (...args: unknown[]) => mockFecharBanco(...args),
  apagarBancoContaDesktop: (...args: unknown[]) => mockApagarBanco(...args),
  situacaoDoBancoDesktop: (...args: unknown[]) => mockSituacaoDoBanco(...args),
  apagarBancoSemPendenciaDesktop: (...args: unknown[]) => mockApagarSemPendencia(...args),
  registrarAutorizacaoOnlineDesktop: (...args: unknown[]) => mockRegistrarAutorizacao(...args),
  verificarDesbloqueioOfflineDesktop: (...args: unknown[]) =>
    mockVerificarDesbloqueioOffline(...args),
}));

const mockLogin = {
  accessToken: '',
  expiresIn: 900,
  usuario: { id: 'treinador-1', papel: 'TREINADOR', nome: 'Treinador Fictício', email: 't@teste.com' },
  marca: { id: 'consultoria-99', nome: 'Consultoria Fictícia' },
};

let callbackAoEncerrar: (() => void) | null = null;
const mockRenovarSessao = jest.fn(async () => mockLogin);

jest.mock('../api/cliente', () => ({
  horaDoServidorDesktop: () => mockHoraDoServidor(),
  aoAcessoPausado: jest.fn(),
  aoAcessoEncerrado: jest.fn(),
  aoContratoPendente: jest.fn(),
  aoTesteEncerrado: jest.fn(),
  aoCicloDesligado: jest.fn(),
  aoRetornoDesligado: jest.fn(),
  aoVitrineDesligada: jest.fn(),
  aoLojaDesligada: jest.fn(),
  aoMarketplaceDesligado: jest.fn(),
  aoEncerrar: jest.fn((cb: (() => void) | null) => {
    callbackAoEncerrar = cb;
  }),
  definirSessaoSemRenovacao: jest.fn(),
  definirUsuarioDaSessao: jest.fn(),
  fimDefinitivoDaSessao: () => mockFimDefinitivo,
  ErroApi: class ErroApi extends Error {
    semConexao: boolean;
    constructor(status = 0, _codigo = 'SEM_CONEXAO', mensagem = 'Sem conexão') {
      super(mensagem);
      this.semConexao = status === 0;
    }
  },
  guardarSessao: jest.fn(async () => undefined),
  limparSessaoLocal: jest.fn(async () => undefined),
  recusadaPorTrocaDeUsuario: jest.fn(() => false),
  renovarSessao: () => mockRenovarSessao(),
}));
jest.mock('../api/rotas', () => ({
  eu: jest.fn(async () => ({
    usuario: mockLogin.usuario,
    marca: mockLogin.marca,
    termosPendentes: false,
    termosVersao: '1',
  })),
  sairDaApi: jest.fn(async () => undefined),
  entrar: jest.fn(),
  excluirMinhaConta: jest.fn(),
}));
jest.mock('../aluno/push/pushNativo', () => ({
  registrarPushDoAparelho: jest.fn(async () => undefined),
  removerPushDoAparelho: jest.fn(async () => undefined),
}));
jest.mock('../treinador/push/pushDoTreinador', () => ({
  registrarPushDoTreinador: jest.fn(async () => undefined),
  removerPushDoTreinadorAoSair: jest.fn(async () => undefined),
}));
jest.mock('../dominio/encerrarSessaoLocal', () => ({
  apagarDadosDaSessaoLocal: jest.fn(async () => undefined),
}));
jest.mock('../offline/filasRetidas', () => ({
  varrerFilasRetidas: jest.fn(async () => undefined),
  esquecerFilaRetida: jest.fn(async () => undefined),
}));
jest.mock('../offline/arquivoDeMidia', () => ({ apagarTodasAsMidiasLocais: jest.fn(async () => undefined) }));
jest.mock('../offline/limparDadosDoAluno', () => ({ limparDadosDoAluno: jest.fn(async () => undefined), apagarArquivosDoAluno: jest.fn(async () => undefined) }));
jest.mock('../offline/rascunhosDeTentativa', () => ({ apagarRascunhosDeTentativa: jest.fn(async () => undefined), reabilitarRascunhos: jest.fn() }));
jest.mock('../offline/arquivosTemporarios', () => ({ apagarArquivosTemporarios: jest.fn() }));
jest.mock('../pdf/logoEmMemoria', () => ({ limparLogosEmMemoria: jest.fn() }));
jest.mock('./armazenamentoSeguro', () => ({ lerRefresh: jest.fn(async () => null) }));

const apagarDados = jest.mocked(apagarDadosDaSessaoLocal);
const limparAluno = jest.mocked(limparDadosDoAluno);
const CONTA = { consultoriaId: 'consultoria-99', usuarioId: 'treinador-1' };

// eslint-disable-next-line @typescript-eslint/no-require-imports
const Renderer = require('react-test-renderer') as typeof import('react-test-renderer');
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { ErroApi } = require('../api/cliente') as { ErroApi: new (status: number) => Error };

type Sessao = ReturnType<typeof useSessao>;
const montados: import('react-test-renderer').ReactTestRenderer[] = [];

afterEach(async () => {
  await Renderer.act(async () => {
    montados.splice(0).forEach((m) => m.unmount());
  });
});

beforeEach(async () => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  jest.clearAllMocks();
  mockKv.clear();
  await AsyncStorage.clear();
  mockEhDesktop = true;
  callbackAoEncerrar = null;
  mockFimDefinitivo = null;
  mockLogin.usuario.papel = 'TREINADOR';
  mockRenovarSessao.mockResolvedValue(mockLogin);
  mockVerificarDesbloqueioOffline.mockResolvedValue({
    permitido: true,
    motivo: 'valido',
    ultimaAutorizacaoOnlineUtc: 1_800_000_000,
    politicaOfflineHoras: 8,
    segundosRestantes: 28_800,
  });
  mockInvocarComando.mockResolvedValue({
    versaoApp: '0.1.0',
    sistemaOperacional: 'windows',
    arquitetura: 'x86_64',
    ambiente: 'piloto',
    urlApi: 'https://overtraining.app/api',
    emDesenvolvimento: false,
  });
});

async function montar(): Promise<() => Sessao> {
  let ultima!: Sessao;
  function Sonda() {
    ultima = useSessao();
    return null;
  }
  await Renderer.act(async () => {
    montados.push(
      Renderer.create(
        <SessaoProvider>
          <Sonda />
        </SessaoProvider>,
      ),
    );
  });
  return () => ultima;
}

describe('SessaoProvider — ciclo de vida do banco SQLite no desktop', () => {
  it('ao autenticar online no desktop abre o banco isolado da conta e registra autorização online', async () => {
    const sessao = await montar();

    expect(sessao().situacao).toBe('autenticado');
    expect(mockAbrirBanco).toHaveBeenCalledWith({
      ambiente: 'piloto',
      consultoriaId: 'consultoria-99',
      usuarioId: 'treinador-1',
      computadorCompartilhado: false,
    });
    expect(mockRegistrarAutorizacao).toHaveBeenCalledTimes(1);

    // "Sair" apaga o banco da conta
    await Renderer.act(async () => sessao().sair());
    expect(mockApagarBanco).toHaveBeenCalledWith(CONTA, false);
    expect(sessao().situacao).toBe('anonimo');
  });

  it('banco gravado por versão mais nova: avisa e a sessão abre mesmo assim', async () => {
    mockAbrirBanco.mockRejectedValueOnce({ codigo: 'BANCO_MAIS_NOVO', mensagem: 'x' });
    const sessao = await montar();
    expect(avisarBancoMaisNovo).toHaveBeenLastCalledWith(true);
    expect(sessao().situacao).toBe('autenticado');
  });

  it('com computador compartilhado ativo abre banco efêmero e apaga ao sair', async () => {
    await AsyncStorage.setItem(CHAVE_COMPUTADOR_COMPARTILHADO, 'true');
    const sessao = await montar();

    expect(mockAbrirBanco).toHaveBeenCalledWith({
      ambiente: 'piloto',
      consultoriaId: 'consultoria-99',
      usuarioId: 'treinador-1',
      computadorCompartilhado: true,
    });

    await Renderer.act(async () => sessao().sair());
    expect(mockApagarBanco).toHaveBeenCalledWith(CONTA, false);
  });

  async function recusarNoMeioDoUso() {
    await Renderer.act(async () => {
      callbackAoEncerrar?.();
    });
  }

  it('refresh recusado (ex.: resposta perdida na rotação) pede novo login e não apaga o banco', async () => {
    const sessao = await montar();

    await recusarNoMeioDoUso();

    expect(mockFecharBanco).toHaveBeenCalledWith(false);
    expect(mockApagarBanco).not.toHaveBeenCalled();
    expect(sessao().situacao).toBe('anonimo');
  });

  it.each(['retirado', 'saiu'] as const)('fim definitivo (%s) no meio do uso apaga o banco da conta', async (fim) => {
    const sessao = await montar();

    mockFimDefinitivo = fim;
    await recusarNoMeioDoUso();

    // Acesso retirado leva também o foco e os alarmes; o "Sair" (aqui ou em outra aba) só os cala.
    expect(mockApagarBanco).toHaveBeenCalledWith(CONTA, fim === 'retirado');
    expect(apagarDados).toHaveBeenLastCalledWith(expect.objectContaining({ motivo: fim === 'retirado' ? 'excluida' : 'sair' }));
    expect(sessao().situacao).toBe('anonimo');
  });

  it('computador compartilhado na sessão recusada só fecha: nenhum arquivo é apagado', async () => {
    await AsyncStorage.setItem(CHAVE_COMPUTADOR_COMPARTILHADO, 'true');
    await montar();

    await recusarNoMeioDoUso();

    expect(mockFecharBanco).toHaveBeenCalledWith(false);
    expect(mockApagarBanco).not.toHaveBeenCalled();
  });

  it('computador compartilhado: fim da sessão do aluno não deixa foto nem vídeo no disco', async () => {
    await AsyncStorage.setItem(CHAVE_COMPUTADOR_COMPARTILHADO, 'true');
    await AsyncStorage.setItem('treinos:perfil', JSON.stringify({ usuario: { ...mockLogin.usuario, papel: 'ALUNO' }, marca: mockLogin.marca }));
    mockRenovarSessao.mockResolvedValueOnce(null as never);
    await montar();

    expect(apagarTodasAsMidiasLocais).toHaveBeenCalledWith('treinador-1');
  });

  const CHAVE_A_APAGAR = 'treinos:banco_a_apagar:consultoria-99:treinador-1';

  it('app fechado no meio do "Sair": a exclusão marcada roda na abertura seguinte, antes de abrir o banco', async () => {
    const sessao = await montar();
    // A saída não volta da API: a pessoa fecha o app com a credencial ainda por limpar.
    jest.mocked(rotas.sairDaApi).mockReturnValueOnce(new Promise(() => undefined));
    await Renderer.act(async () => {
      void sessao().sair();
    });
    expect(await AsyncStorage.getItem(CHAVE_A_APAGAR)).toBe('1');
    expect(mockApagarBanco).not.toHaveBeenCalled();
    await Renderer.act(async () => montados.splice(0).forEach((m) => m.unmount()));
    mockAbrirBanco.mockClear();

    await montar();

    expect(mockApagarBanco).toHaveBeenCalledWith(CONTA, false);
    expect(mockApagarBanco.mock.invocationCallOrder[0]!).toBeLessThan(mockAbrirBanco.mock.invocationCallOrder[0]!);
    expect(await AsyncStorage.getItem(CHAVE_A_APAGAR)).toBeNull();
  });

  it('exclusão que falha continua marcada e é tentada de novo', async () => {
    const sessao = await montar();
    mockApagarBanco.mockRejectedValueOnce(new Error('arquivo preso'));

    await Renderer.act(async () => sessao().sair());

    expect(await AsyncStorage.getItem(CHAVE_A_APAGAR)).toBe('1');
    await Renderer.act(async () => montados.splice(0).forEach((m) => m.unmount()));
    await montar();
    expect(mockApagarBanco).toHaveBeenCalledTimes(2);
    expect(await AsyncStorage.getItem(CHAVE_A_APAGAR)).toBeNull();
  });

  it('a marca que leva os alarmes não é rebaixada pelo "Sair" seguinte', async () => {
    const sessao = await montar();
    await AsyncStorage.setItem(CHAVE_A_APAGAR, 'relogio');

    await Renderer.act(async () => sessao().sair());

    expect(mockApagarBanco).toHaveBeenLastCalledWith(CONTA, true);
  });

  it('aluno recusado: a limpeza dos dados dele não roda, as outras sim', async () => {
    mockLogin.usuario.papel = 'ALUNO';
    const sessao = await montar();
    const doAluno = jest.fn(async () => undefined);
    const outra = jest.fn(async () => undefined);
    sessao().aoSair(doAluno, true);
    sessao().aoSair(outra);

    await recusarNoMeioDoUso();

    expect([...apagarDados.mock.calls[0]![0].limpezas]).toEqual([outra]);
    expect(limparAluno).not.toHaveBeenCalled();
    expect(mockApagarBanco).not.toHaveBeenCalled();
    // O rascunho do campeonato sai em toda saída da conta.
    expect(apagarRascunhosDeTentativa).toHaveBeenCalledWith('treinador-1');
  });

  it('abrir o app com a sessão do aluno já recusada: o rascunho do campeonato sai, o banco fica', async () => {
    await AsyncStorage.setItem(CHAVE_PERFIL, JSON.stringify({ usuario: { id: 'aluno-7', papel: 'ALUNO' } }));
    mockRenovarSessao.mockResolvedValue(null as never);

    await montar();

    expect(apagarRascunhosDeTentativa).toHaveBeenCalledWith('aluno-7');
    expect(limparAluno).not.toHaveBeenCalled();
    expect(mockApagarBanco).not.toHaveBeenCalled();
  });

  it('sessão recusada no meio do uso apaga o que o Início guardou e deixa o resto do banco', async () => {
    await montar();
    mockKv.set('copia-inicio:painel:todos:7', '{}');
    mockKv.set('treinos:treinador-1:rascunho', '{}');

    await recusarNoMeioDoUso();

    expect([...mockKv.keys()]).toEqual(['treinos:treinador-1:rascunho']);
    expect(mockApagarBanco).not.toHaveBeenCalled();
  });

  const euCom = (permissoes: string[], soAlunosProprios: boolean) => ({
    usuario: mockLogin.usuario, marca: mockLogin.marca, termosPendentes: false, termosVersao: '1',
    permissoes, perfil: { id: 'p1', nome: 'Perfil', acessoTotal: false, soAlunosProprios },
  }) as never;
  const ANTES = euCom(['PAINEL_VER', 'ALUNO_LER'], false);

  it.each([
    ['trava "Só os próprios alunos" ligada', euCom(['PAINEL_VER', 'ALUNO_LER'], true)],
    ['permissão retirada', euCom(['PAINEL_VER'], false)],
  ])('%s: a cópia do Início sai, com o app aberto e ao reabrir', async (_, depois) => {
    const guardar = () => Renderer.act(async () => copiaDoInicio()!.guardar('painel:todos:7', { n: 1 }, 1));
    const copia = () => [...mockKv.keys()].filter((c) => c.startsWith('copia-inicio:'));
    jest.mocked(rotas.eu).mockResolvedValueOnce(ANTES);
    const sessao = await montar();
    mockKv.set('treinos:treinador-1:rascunho', '{}');
    await guardar();

    jest.mocked(rotas.eu).mockResolvedValueOnce(depois);
    await Renderer.act(async () => sessao().recarregarPerfil());
    expect(copia()).toEqual([]);

    await guardar();
    jest.mocked(rotas.eu).mockResolvedValueOnce(ANTES);
    await Renderer.act(async () => montados.splice(0).forEach((m) => m.unmount()));
    await montar();
    expect(copia()).toEqual([]);
    expect(mockKv.has('treinos:treinador-1:rascunho')).toBe(true);
  });

  it('mesmo acesso ao reabrir: a cópia do Início fica', async () => {
    jest.mocked(rotas.eu).mockResolvedValueOnce(ANTES).mockResolvedValueOnce(ANTES);
    await montar();
    await Renderer.act(async () => copiaDoInicio()!.guardar('painel:todos:7', { n: 1 }, 1));
    await Renderer.act(async () => montados.splice(0).forEach((m) => m.unmount()));
    await montar();

    expect(await copiaDoInicio()!.ler('painel:todos:7')).toEqual({ em: 1, dados: { n: 1 } });
  });

  it('renovação certa e /eu com 5xx na abertura: a cópia do Início não fica para a próxima conta', async () => {
    await AsyncStorage.setItem('treinos:perfil', JSON.stringify({ usuario: mockLogin.usuario, marca: mockLogin.marca }));
    jest.mocked(rotas.eu).mockRejectedValueOnce(new ErroApi(503));
    mockKv.set('copia-inicio:painel:todos:7', '{}');

    const sessao = await montar();

    expect(sessao().situacao).toBe('anonimo');
    expect(mockKv.size).toBe(0);
    expect(mockFecharBanco).not.toHaveBeenCalled();
    expect(mockApagarBanco).not.toHaveBeenCalled();
  });

  it('sessão recusada ao abrir o app: o perfil salvo só sai depois da cópia (app fechado no meio tenta de novo)', async () => {
    await AsyncStorage.setItem('treinos:perfil', JSON.stringify({ usuario: mockLogin.usuario, marca: mockLogin.marca }));
    mockRenovarSessao.mockResolvedValueOnce(null as never);
    let perfilAoAbrir: string | null = null;
    mockAbrirBanco.mockImplementationOnce(async () => {
      perfilAoAbrir = await AsyncStorage.getItem('treinos:perfil');
      return undefined;
    });

    await montar();

    expect(perfilAoAbrir).not.toBeNull();
    expect(await AsyncStorage.getItem('treinos:perfil')).toBeNull();
  });

  it('outra conta entra por cima: a cópia do Início da anterior sai antes de o banco novo abrir', async () => {
    const sessao = await montar();
    mockKv.set('copia-inicio:painel:todos:7', '{}');
    mockKv.set('treinos:treinador-1:rascunho', '{}');
    mockAbrirBanco.mockClear();
    let guardadoAoAbrirNovo: string[] = [];
    mockAbrirBanco.mockImplementationOnce(async () => {
      guardadoAoAbrirNovo = [...mockKv.keys()];
      return {} as never;
    });
    const original = mockLogin.usuario;
    mockLogin.usuario = { ...original, id: 'treinador-2' };
    jest.mocked(rotas.entrar).mockResolvedValueOnce(mockLogin as never);
    await Renderer.act(async () => {
      await sessao().entrar('b@teste.com', 'senha');
    });
    mockLogin.usuario = original;

    expect(guardadoAoAbrirNovo).toEqual(['treinos:treinador-1:rascunho']);
    expect(sessao().usuario?.id).toBe('treinador-2');
  });

  it('sessão recusada ao abrir o app abre o banco guardado só para apagar a cópia do Início e fecha', async () => {
    await AsyncStorage.setItem('treinos:perfil', JSON.stringify({ usuario: mockLogin.usuario, marca: mockLogin.marca }));
    mockRenovarSessao.mockResolvedValueOnce(null as never);
    mockKv.set('copia-inicio:painel:todos:7', '{}');

    const sessao = await montar();

    expect(sessao().situacao).toBe('anonimo');
    expect(mockKv.size).toBe(0);
    expect(mockAbrirBanco).toHaveBeenCalledWith(expect.objectContaining(CONTA));
    expect(mockFecharBanco).toHaveBeenCalledWith(false);
    expect(mockApagarBanco).not.toHaveBeenCalled();
  });

  it('"Sair" do aluno sem o AlunoProvider preserva o banco, onde está a fila', async () => {
    mockLogin.usuario.papel = 'ALUNO';
    const sessao = await montar();
    mockKv.set('treinos:treinador-1:registros', '[{"id":"r1"}]');

    await Renderer.act(async () => sessao().sair());

    expect(limparAluno).toHaveBeenCalledWith('treinador-1', 'recusada');
    expect(mockFecharBanco).toHaveBeenCalledWith(false);
    expect(mockApagarBanco).not.toHaveBeenCalled();
  });

  it.each([
    [null, 0],
    ['retirado', 1],
  ] as const)('recusa na abertura (fim %s): o banco só é apagado com o acesso retirado', async (fim, vezes) => {
    await AsyncStorage.setItem('treinos:perfil', JSON.stringify({ usuario: { ...mockLogin.usuario, papel: 'ALUNO' }, marca: mockLogin.marca }));
    mockRenovarSessao.mockResolvedValueOnce(null as never);
    mockFimDefinitivo = fim;

    const sessao = await montar();

    expect(sessao().situacao).toBe('anonimo');
    expect(mockApagarBanco).toHaveBeenCalledTimes(vezes);
    expect(limparAluno).toHaveBeenCalledTimes(vezes);
    expect(mockAbrirBanco).not.toHaveBeenCalled();
  });

  it('na restauração offline no desktop abre o banco sem registrar autorização online', async () => {
    await AsyncStorage.setItem(
      'treinos:perfil',
      JSON.stringify({
        usuario: mockLogin.usuario,
        marca: mockLogin.marca,
      }),
    );
    mockRenovarSessao.mockRejectedValueOnce(new ErroApi(0));

    const sessao = await montar();

    expect(sessao().situacao).toBe('autenticado');
    expect(sessao().offline).toBe(true);
    expect(mockAbrirBanco).toHaveBeenCalledWith({
      ambiente: 'piloto',
      consultoriaId: 'consultoria-99',
      usuarioId: 'treinador-1',
      computadorCompartilhado: false,
    });
    expect(mockVerificarDesbloqueioOffline).toHaveBeenCalledTimes(1);
    expect(mockRegistrarAutorizacao).not.toHaveBeenCalled();
  });

  it('C4: bloqueia restauração offline quando política de 8h/anti-retrocesso nega desbloqueio', async () => {
    await AsyncStorage.setItem(
      'treinos:perfil',
      JSON.stringify({
        usuario: mockLogin.usuario,
        marca: mockLogin.marca,
      }),
    );
    mockRenovarSessao.mockRejectedValueOnce(new ErroApi(0));
    mockVerificarDesbloqueioOffline.mockResolvedValueOnce({
      permitido: false,
      motivo: 'expirado',
      ultimaAutorizacaoOnlineUtc: 1_700_000_000,
      politicaOfflineHoras: 8,
      segundosRestantes: 0,
    });

    const sessao = await montar();

    expect(mockAbrirBanco).toHaveBeenCalledTimes(1);
    expect(mockVerificarDesbloqueioOffline).toHaveBeenCalledTimes(1);
    expect(mockFecharBanco).toHaveBeenCalledWith(false);
    expect(sessao().situacao).toBe('anonimo');
    expect(sessao().usuario).toBeNull();
    expect(sessao().offline).toBe(false);
  });

  it('fora do desktop (web/mobile) não toca no banco SQLite desktop', async () => {
    mockEhDesktop = false;
    const sessao = await montar();

    expect(sessao().situacao).toBe('autenticado');
    expect(mockAbrirBanco).not.toHaveBeenCalled();
    expect(mockRegistrarAutorizacao).not.toHaveBeenCalled();

    await Renderer.act(async () => sessao().sair());
    expect(mockFecharBanco).not.toHaveBeenCalled();
  });
});

describe('SessaoProvider — banco que o "Sair" do aluno guarda no desktop', () => {
  const CHAVE_RETIDO = 'treinos:banco_retido:consultoria-99:treinador-1';
  const prefixo = 'treinos:treinador-1:';
  const diasAtras = (dias: number) => new Date(Date.now() - dias * 86_400_000).toISOString();
  const comFila = (desde: string) => {
    mockKv.set(`${prefixo}registros`, '[{"id":"r1"}]');
    mockKv.set(`${prefixo}filaRetida`, JSON.stringify({ desde }));
  };
  const respirar = () => new Promise((ok) => setTimeout(ok, 20));

  beforeEach(() => {
    mockLogin.usuario.papel = 'ALUNO';
  });

  it('nada pendente: o banco é apagado na hora', async () => {
    const sessao = await montar();
    mockKv.set(`${prefixo}preferencias`, '{}');

    await Renderer.act(async () => sessao().sair());

    expect(mockApagarBanco).toHaveBeenCalledWith(CONTA, false);
    expect(await AsyncStorage.getItem(CHAVE_RETIDO)).toBeNull();
  });

  it('com envio pendente: o banco fica, anotado com a conta e a data da fila', async () => {
    const sessao = await montar();
    const desde = diasAtras(1);
    comFila(desde);

    await Renderer.act(async () => sessao().sair());

    expect(mockApagarBanco).not.toHaveBeenCalled();
    expect(await AsyncStorage.getItem(CHAVE_RETIDO)).toBe(desde);
  });

  it('sem conseguir ler o banco, fica anotado e não é apagado', async () => {
    const sessao = await montar();
    mockChaves.mockRejectedValueOnce(new Error('banco fechado'));

    await Renderer.act(async () => sessao().sair());

    expect(mockApagarBanco).not.toHaveBeenCalled();
    expect(await AsyncStorage.getItem(CHAVE_RETIDO)).not.toBeNull();
  });

  it.each([
    [29, 0],
    [31, 1],
  ])('guardado há %i dias, ao abrir o app: apagado %i vez', async (dias, vezes) => {
    await AsyncStorage.setItem(CHAVE_RETIDO, diasAtras(dias));
    mockRenovarSessao.mockResolvedValueOnce(null as never);

    await montar();

    expect(mockApagarBanco).toHaveBeenCalledTimes(vezes);
    expect(apagarTodasAsMidiasLocais).toHaveBeenCalledTimes(vezes);
    expect(await AsyncStorage.getItem(CHAVE_RETIDO)).toEqual(vezes ? null : expect.any(String));
  });

  it('"Sair e apagar" com envio pendente: o banco sai na hora, sem prazo guardado', async () => {
    const sessao = await montar();
    sessao().aoSair(jest.fn(async () => undefined), true);
    comFila(diasAtras(1));

    await Renderer.act(async () => sessao().sair({ apagar: true }));

    expect(mockApagarBanco).toHaveBeenCalledWith(CONTA, true);
    expect(await AsyncStorage.getItem(CHAVE_RETIDO)).toBeNull();
  });

  it('computador compartilhado: o banco que um "Sair" guardou sai ao abrir, com a foto e o vídeo', async () => {
    await AsyncStorage.setItem(CHAVE_COMPUTADOR_COMPARTILHADO, 'true');
    await AsyncStorage.setItem(CHAVE_RETIDO, diasAtras(2));
    mockRenovarSessao.mockResolvedValueOnce(null as never);

    await montar();

    expect(mockApagarBanco).toHaveBeenCalledWith(CONTA, false);
    expect(apagarTodasAsMidiasLocais).toHaveBeenCalledWith('treinador-1');
  });

  it('computador compartilhado: recusado pelo Rust, tenta o banco de novo sem repetir a da mídia', async () => {
    await AsyncStorage.setItem(CHAVE_COMPUTADOR_COMPARTILHADO, 'true');
    await AsyncStorage.setItem(CHAVE_RETIDO, diasAtras(2));
    mockRenovarSessao.mockResolvedValue(null as never);
    mockApagarBanco.mockRejectedValueOnce(new Error('outra conta aberta'));

    await montar();
    expect(await AsyncStorage.getItem('treinos:banco_a_apagar:consultoria-99:treinador-1')).toBe('1');
    await montar();

    expect(mockApagarBanco).toHaveBeenCalledTimes(2);
    expect(apagarTodasAsMidiasLocais).toHaveBeenCalledTimes(1);
  });

  it('a varredura da abertura sabe quem é o dono do perfil salvo', async () => {
    await AsyncStorage.setItem('treinos:perfil', JSON.stringify({ usuario: mockLogin.usuario }));
    await montar();
    expect(varrerFilasRetidas).toHaveBeenCalledWith({ dono: 'treinador-1' });
  });

  it('o login do dono esvazia a marca: sem prazo, e o banco segue conhecido', async () => {
    await AsyncStorage.setItem(CHAVE_RETIDO, diasAtras(2));

    await montar();

    expect(AsyncStorage.setItem).toHaveBeenCalledWith(CHAVE_RETIDO, '');
    expect(await AsyncStorage.getAllKeys()).toContain(CHAVE_RETIDO);
    expect(mockApagarBanco).not.toHaveBeenCalled();
  });

  it('computador compartilhado ligado depois: o banco sem prazo (sessão recusada) sai ao abrir o app', async () => {
    await montar();
    await AsyncStorage.setItem(CHAVE_COMPUTADOR_COMPARTILHADO, 'true');
    mockRenovarSessao.mockResolvedValueOnce(null as never);

    await montar();

    expect(mockApagarBanco).toHaveBeenCalledWith(CONTA, false);
  });

  it('a marca vazia do login não vira prazo vazio: "Sair" com envio pendente anota a data', async () => {
    const sessao = await montar();
    const ler = jest.mocked(AsyncStorage.getItem);
    const original = ler.getMockImplementation()!;
    // O armazenamento de verdade devolve ''; o falso devolve nulo.
    ler.mockImplementation(async (chave) => (chave === CHAVE_RETIDO ? ((await original(chave)) ?? '') : original(chave)));
    mockChaves.mockRejectedValueOnce(new Error('banco fechado'));

    await Renderer.act(async () => sessao().sair());

    ler.mockImplementation(original);
    expect(await AsyncStorage.getItem(CHAVE_RETIDO)).toEqual(expect.any(String));
  });

  it('outra conta entra antes de a saída responder: o "Sair" atrasado não marca o banco para apagar nem a desloga', async () => {
    const sessao = await montar();
    comFila(diasAtras(1));
    let soltar!: () => void;
    jest.mocked(rotas.sairDaApi).mockImplementationOnce(() => new Promise<void>((ok) => (soltar = ok)));
    const original = mockLogin.usuario;
    let saida!: Promise<void>;
    await Renderer.act(async () => {
      saida = sessao().sair();
      await respirar();
      callbackAoEncerrar?.();
      await respirar();
    });
    // B entra: o banco aberto passa a ser o dele.
    mockKv.clear();
    mockLogin.usuario = { ...original, id: 'aluno-b' };
    jest.mocked(rotas.entrar).mockResolvedValueOnce(mockLogin as never);
    await Renderer.act(async () => {
      await sessao().entrar('b@teste.com', 'senha');
    });
    await Renderer.act(async () => {
      soltar();
      await saida;
    });
    mockLogin.usuario = original;

    expect(await AsyncStorage.getItem('treinos:banco_a_apagar:consultoria-99:treinador-1')).toBeNull();
    expect(await AsyncStorage.getItem(CHAVE_RETIDO)).not.toBeNull();
    expect(mockApagarBanco).not.toHaveBeenCalled();
    expect(sessao().usuario?.id).toBe('aluno-b');
  });

  it('computador compartilhado: "Sair" do aluno não deixa banco, foto, vídeo nem prazo guardado', async () => {
    await AsyncStorage.setItem(CHAVE_COMPUTADOR_COMPARTILHADO, 'true');
    const sessao = await montar();
    sessao().aoSair(jest.fn(async () => undefined), true);
    comFila(diasAtras(1));

    await Renderer.act(async () => sessao().sair());

    expect(mockAbrirBanco).toHaveBeenCalledWith(expect.objectContaining({ computadorCompartilhado: true }));
    expect(mockApagarBanco).toHaveBeenCalledWith(CONTA, false);
    expect(apagarTodasAsMidiasLocais).toHaveBeenCalledWith('treinador-1');
    expect(await AsyncStorage.getItem(CHAVE_RETIDO)).toBeNull();
  });

  it('"Excluir minha conta" respondendo depois da recusa ainda apaga o banco da conta', async () => {
    const sessao = await montar();
    let responder!: () => void;
    jest.mocked(rotas.excluirMinhaConta).mockImplementationOnce(() => new Promise<void>((ok) => (responder = ok)));
    let exclusao!: Promise<void>;
    await Renderer.act(async () => {
      exclusao = sessao().excluirConta('senha', 'EXCLUIR');
      callbackAoEncerrar?.();
      await respirar();
    });
    expect(mockApagarBanco).not.toHaveBeenCalled();

    await Renderer.act(async () => {
      responder();
      await exclusao;
    });

    expect(mockApagarBanco).toHaveBeenCalledWith(CONTA, true);
    expect(limparAluno).toHaveBeenCalledWith('treinador-1', 'excluida');
  });

  it.each(['antes', 'depois'])('sessão recusada que termina %s da saída na API: "Sair" não apaga o banco com a fila', async (quando) => {
    const sessao = await montar();
    comFila(diasAtras(1));
    // Depois da recusa o banco está fechado.
    mockChaves.mockRejectedValue(new Error('banco fechado'));
    let soltar!: () => void;
    jest.mocked(rotas.sairDaApi).mockImplementationOnce(() => new Promise<void>((ok) => (soltar = ok)));
    if (quando === 'depois') apagarDados.mockImplementationOnce(async () => void (await respirar()));

    await Renderer.act(async () => {
      const saida = sessao().sair();
      await respirar();
      callbackAoEncerrar?.();
      if (quando === 'antes') await respirar();
      soltar();
      await saida;
      await respirar();
    });

    expect(mockApagarBanco).not.toHaveBeenCalled();
    mockChaves.mockImplementation(async () => [...mockKv.keys()]);
  });
});

describe('SessaoProvider — cópia sem uso há 90 dias no desktop', () => {
  const CHAVE = 'treinos:banco_retido:consultoria-2:treinador-2';
  const OUTRA = { consultoriaId: 'consultoria-2', usuarioId: 'treinador-2' };
  const DIA = 86_400_000;
  const banco = (dias: number, parte: Partial<NonNullable<Banco>> = {}): Banco =>
    ({ ultimaAutorizacaoOnlineUtc: Math.floor((Date.now() - dias * DIA) / 1000), porEnviar: 0, ...parte });

  /** O banco de outra consultoria ficou no disco (sessão recusada); ninguém entra agora. */
  async function abrirCom(situacao: Banco, { marca = '', servidor = Date.now() as number | null } = {}) {
    await AsyncStorage.setItem(CHAVE, marca);
    mockSituacaoDoBanco.mockResolvedValue(situacao);
    mockHoraDoServidor.mockResolvedValue(servidor);
    mockRenovarSessao.mockResolvedValueOnce(null as never);
    await montar();
    await Renderer.act(async () => void (await new Promise((ok) => setTimeout(ok, 20))));
  }
  const ficou = async () => {
    expect(mockApagarSemPendencia).not.toHaveBeenCalled();
    expect(await AsyncStorage.getAllKeys()).toContain(CHAVE);
  };

  it('sem uso há 91 dias e nada por enviar: apaga o banco daquela conta e a marca', async () => {
    await abrirCom(banco(91));

    expect(mockApagarSemPendencia).toHaveBeenCalledWith(OUTRA);
    // O simulador do AsyncStorage não apaga chave de valor vazio (a marca sem prazo é vazia); o de verdade apaga.
    expect(AsyncStorage.removeItem).toHaveBeenCalledWith(CHAVE);
    expect(mockAbrirBanco).not.toHaveBeenCalled();
  });

  it.each([
    ['usada há 89 dias', banco(89)],
    ['algo por enviar (fila, rascunho ou chave-valor: quem conta é o Rust)', banco(400, { porEnviar: 1 })],
    ['sem autorização gravada', banco(400, { ultimaAutorizacaoOnlineUtc: null })],
    ['conta aberta ou sem arquivo', null],
  ])('%s: fica', async (_, situacao) => {
    await abrirCom(situacao);
    await ficou();
  });

  it.each([
    ['sem hora do servidor (sem rede)', null],
    ['o servidor não confirma: relógio do PC adiantado', Date.now() - 300 * DIA],
  ])('%s: fica', async (_, servidor) => {
    await abrirCom(banco(91), { servidor });
    await ficou();
  });

  it('erro na leitura: fica', async () => {
    mockSituacaoDoBanco.mockRejectedValueOnce(new Error('ilegível'));
    await abrirCom(banco(400));
    await ficou();
  });

  it('banco guardado com data pelo "Sair" segue a regra de 30 dias, não esta', async () => {
    await abrirCom(banco(400), { marca: new Date().toISOString() });
    expect(mockSituacaoDoBanco).not.toHaveBeenCalled();
    await ficou();
  });
});
