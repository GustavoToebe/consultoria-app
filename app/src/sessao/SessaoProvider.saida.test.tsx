import AsyncStorage from '@react-native-async-storage/async-storage';

import { renovarSessao } from '../api/cliente';
import { encerrarLembretesDeCompromisso } from '../aluno/compromissos/lembretes';
import type { MotivoDoEncerramento } from '../dominio/encerrarSessaoLocal';
import { limparDadosDoAluno } from '../offline/limparDadosDoAluno';
import { SessaoProvider, useSessao } from './SessaoProvider';

/**
 * "Sair" nas telas em que o `AlunoProvider` não está montado (acesso pausado por atraso, termos por aceitar): ninguém registra a
 * limpeza do aluno, e o aparelho ficava com plano, dieta e o resto. Com o SessaoProvider, a limpeza e o repositório de verdade.
 */
jest.mock('@react-native-async-storage/async-storage', () =>
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);
jest.mock('@react-native-community/netinfo', () => ({ addEventListener: jest.fn(() => jest.fn()) }));

const mockLogin = { accessToken: 'a', usuario: { id: 'aluno-1', papel: 'ALUNO', nome: 'Aluno Fictício' } };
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
  guardarSessao: jest.fn(async () => undefined),
  limparSessaoLocal: jest.fn(async () => undefined),
  recusadaPorTrocaDeUsuario: jest.fn(() => false),
  renovarSessao: jest.fn(async () => mockLogin),
}));
jest.mock('../api/rotas', () => ({
  eu: jest.fn(async () => ({ usuario: mockLogin.usuario, marca: { nome: 'Marca Fictícia' }, aluno: { acessoDesativadoMotivo: 'ATRASO' } })),
  sairDaApi: jest.fn(async () => undefined),
}));
jest.mock('../offline/abrirRepositorio', () => ({
  abrirRepositorio: (usuarioId: string) => {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { RepositorioChaveValor } = require('../offline/repositorioLocal') as typeof import('../offline/repositorioLocal');
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { asyncStorage } = require('../offline/armazenamento') as typeof import('../offline/armazenamento');
    return new RepositorioChaveValor(asyncStorage, usuarioId, () => 'uid');
  },
}));
jest.mock('../aluno/atualizacao/lembretes', () => ({ cancelarLembretesAtualizacao: jest.fn(async () => undefined) }));
jest.mock('../aluno/compromissos/lembretes', () => ({ encerrarLembretesDeCompromisso: jest.fn(async () => undefined) }));
jest.mock('../aluno/treinoForaDoApp/notificacoes', () => ({ removerNotificacoesDoTreino: jest.fn(async () => undefined) }));
jest.mock('../aluno/atualizacao/fotos/fotosLocais', () => ({ apagarTodasAsFotosLocais: jest.fn(async () => undefined) }));
jest.mock('../aluno/atualizacao/fotos/configuracaoSalva', () => ({ esquecerConfiguracaoDeFotos: jest.fn(async () => undefined) }));
jest.mock('../offline/arquivoDeMidia', () => ({ apagarTodasAsMidiasLocais: jest.fn(), apagarMidiasVencidas: jest.fn() }));
jest.mock('../offline/arquivosTemporarios', () => ({ apagarArquivosTemporarios: jest.fn() }));
jest.mock('../aluno/push/pushNativo', () => ({}));
jest.mock('../treinador/push/pushDoTreinador', () => ({ removerPushDoTreinadorAoSair: jest.fn(async () => undefined) }));
jest.mock('../pdf/logoEmMemoria', () => ({ limparLogosEmMemoria: jest.fn() }));
jest.mock('./armazenamentoSeguro', () => ({ lerRefresh: jest.fn(async () => 'refresh') }));

// eslint-disable-next-line @typescript-eslint/no-require-imports
const Renderer = require('react-test-renderer') as typeof import('react-test-renderer');

const CHAVE = 'treinos:aluno-1:';
let montado: import('react-test-renderer').ReactTestRenderer;
/** A sessão no momento da chamada (o valor muda a cada render). */
let sessao: () => ReturnType<typeof useSessao>;

beforeEach(async () => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  await AsyncStorage.clear();
  await AsyncStorage.setItem(`${CHAVE}pacote`, '{"ficticio":true}');
  await AsyncStorage.setItem(`${CHAVE}registros`, JSON.stringify([{ id: 'r1', situacao: 'LOCAL' }, { id: 'r2', situacao: 'ENVIADO' }]));
  let ultima!: ReturnType<typeof useSessao>;
  function Sonda() {
    ultima = useSessao();
    return null;
  }
  sessao = () => ultima;
  await Renderer.act(async () => {
    montado = Renderer.create(<SessaoProvider><Sonda /></SessaoProvider>);
  });
  expect(sessao().acessoPausado).toBe(true);
});
afterEach(async () => {
  await Renderer.act(async () => montado.unmount());
});

it('sem o AlunoProvider, "Sair" apaga os dados do aluno e guarda só a fila não enviada', async () => {
  await Renderer.act(async () => sessao().sair());
  expect(sessao().situacao).toBe('anonimo');
  expect(await AsyncStorage.getItem(`${CHAVE}pacote`)).toBeNull();
  expect(JSON.parse((await AsyncStorage.getItem(`${CHAVE}registros`))!)).toEqual([{ id: 'r1', situacao: 'LOCAL' }]);
  expect(await AsyncStorage.getItem(`${CHAVE}filaRetida`)).not.toBeNull();
  expect(await AsyncStorage.getItem('treinos:filasRetidas')).toBe('["aluno-1"]');
});

it('com o AlunoProvider montado quem limpa é ele: "Sair" guarda só a fila por enviar', async () => {
  const limpar = jest.fn((id: string, motivo: MotivoDoEncerramento) => limparDadosDoAluno(id, motivo));
  sessao().aoSair(limpar, true);
  await Renderer.act(async () => sessao().sair());
  expect(limpar).toHaveBeenCalledWith('aluno-1', 'sair');
  expect(await AsyncStorage.getItem(`${CHAVE}pacote`)).toBeNull();
  expect(JSON.parse((await AsyncStorage.getItem(`${CHAVE}registros`))!)).toEqual([{ id: 'r1', situacao: 'LOCAL' }]);
  expect(await AsyncStorage.getItem('treinos:filasRetidas')).toBe('["aluno-1"]');
});

describe('treinador na tela de bloqueio, sem o `LembretesDoTreinador` montado', () => {
  const aluno = mockLogin.usuario;
  beforeAll(() => {
    mockLogin.usuario = { id: 'treinador-1', papel: 'TREINADOR', nome: 'Treinador Fictício' };
  });
  afterAll(() => {
    mockLogin.usuario = aluno;
  });

  it('"Sair" encerra os lembretes de compromisso agendados', async () => {
    await Renderer.act(async () => sessao().sair());
    expect(encerrarLembretesDeCompromisso).toHaveBeenCalledWith('treinador-1');
  });

  it('abrir o app com a sessão já recusada também encerra os lembretes agendados', async () => {
    // O perfil salvo pela sessão anterior (o do `beforeEach`) continua no aparelho; agora o servidor recusa o refresh.
    jest.mocked(encerrarLembretesDeCompromisso).mockClear();
    jest.mocked(renovarSessao).mockResolvedValueOnce(null);
    let outra!: import('react-test-renderer').ReactTestRenderer;
    await Renderer.act(async () => {
      outra = Renderer.create(<SessaoProvider>{null}</SessaoProvider>);
    });
    expect(encerrarLembretesDeCompromisso).toHaveBeenCalledWith('treinador-1');
    expect(await AsyncStorage.getItem('treinos:perfil')).toBeNull();
    await Renderer.act(async () => outra.unmount());
  });
});
