import AsyncStorage from '@react-native-async-storage/async-storage';

import { Platform } from 'react-native';

import { aoEncerrar, fimDefinitivoDaSessao, limparSessaoLocal, renovarSessao } from '../api/cliente';
import * as rotas from '../api/rotas';
import { encerrarLembretesDeCompromisso } from '../aluno/compromissos/lembretes';
import type { MotivoDoEncerramento } from '../dominio/encerrarSessaoLocal';
import { abrirRepositorio } from '../offline/abrirRepositorio';
import { apagarTodasAsMidiasLocais } from '../offline/arquivoDeMidia';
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
  fimDefinitivoDaSessao: jest.fn(() => null),
  guardarSessao: jest.fn(async () => undefined),
  limparSessaoLocal: jest.fn(async () => undefined),
  recusadaPorTrocaDeUsuario: jest.fn(() => false),
  renovarSessao: jest.fn(async () => mockLogin),
}));
jest.mock('../api/rotas', () => ({
  eu: jest.fn(async () => ({ usuario: mockLogin.usuario, marca: { nome: 'Marca Fictícia' }, aluno: { acessoDesativadoMotivo: 'ATRASO' } })),
  sairDaApi: jest.fn(async () => undefined),
  excluirMinhaConta: jest.fn(async () => undefined),
  entrar: jest.fn(),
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

/** O servidor derruba a sessão no meio do uso. */
const recusar = () => jest.mocked(aoEncerrar).mock.calls.filter(([c]) => c).at(-1)![0]!();
const chaves = async () => (await AsyncStorage.getAllKeys()).filter((c) => c.startsWith(CHAVE)).sort();
const respirar = () => new Promise((ok) => setTimeout(ok, 20));

/** A limpeza como a do `AlunoProvider`: sempre o mesmo repositório; `soltar` segura a primeira execução. */
function comProvedor() {
  const repositorio = abrirRepositorio('aluno-1', () => 'uid');
  let soltar!: () => void;
  let presa: Promise<void> | null = new Promise<void>((ok) => (soltar = ok));
  sessao().aoSair(async (id, motivo) => {
    const espera = presa;
    presa = null;
    await espera;
    await limparDadosDoAluno(id, motivo, repositorio);
  }, true);
  return () => soltar();
}

it('acesso retirado no meio do uso apaga tudo também fora do desktop', async () => {
  jest.mocked(apagarTodasAsMidiasLocais).mockClear();
  jest.mocked(fimDefinitivoDaSessao).mockReturnValue('retirado');
  await Renderer.act(async () => {
    recusar();
    await respirar();
  });
  expect(await chaves()).toEqual([]);
  expect(apagarTodasAsMidiasLocais).toHaveBeenCalledWith('aluno-1');
  jest.mocked(fimDefinitivoDaSessao).mockReturnValue(null);
});

it('acesso retirado descoberto ao abrir o app apaga tudo também fora do desktop', async () => {
  jest.mocked(renovarSessao).mockResolvedValueOnce(null);
  jest.mocked(fimDefinitivoDaSessao).mockReturnValue('retirado');
  let outra!: import('react-test-renderer').ReactTestRenderer;
  await Renderer.act(async () => {
    outra = Renderer.create(<SessaoProvider>{null}</SessaoProvider>);
    await respirar();
  });
  expect(await chaves()).toEqual([]);
  jest.mocked(fimDefinitivoDaSessao).mockReturnValue(null);
  await Renderer.act(async () => outra.unmount());
});

it('na web, a retirada da conta que entrou em outra aba não apaga a fila desta', async () => {
  const web = jest.replaceProperty(Platform, 'OS', 'web');
  await AsyncStorage.setItem('treinos:perfil', JSON.stringify({ usuario: { id: 'aluno-2', papel: 'ALUNO' } }));
  jest.mocked(fimDefinitivoDaSessao).mockReturnValue('retirado');
  await Renderer.act(async () => {
    recusar();
    await respirar();
  });
  expect(await chaves()).toContain(`${CHAVE}registros`);
  jest.mocked(fimDefinitivoDaSessao).mockReturnValue(null);
  web.restore();
});

it('"Sair" pedido enquanto a sessão recusada ainda encerra não apaga a fila guardada', async () => {
  const soltar = comProvedor();
  await Renderer.act(async () => {
    recusar();
    const saida = sessao().sair();
    await respirar();
    soltar();
    await saida;
    await respirar();
  });
  expect(await chaves()).toEqual([`${CHAVE}filaRetida`, `${CHAVE}registros`]);
});

it.each(['durante', 'depois do'])('"Excluir minha conta" apaga tudo com a recusa chegando antes da resposta (%s encerramento)', async (quando) => {
  jest.mocked(apagarTodasAsMidiasLocais).mockClear();
  const soltar = comProvedor();
  jest.mocked(rotas.excluirMinhaConta).mockImplementationOnce(async () => {
    recusar();
    if (quando === 'depois do') soltar();
    await respirar();
  });
  await Renderer.act(async () => {
    const exclusao = sessao().excluirConta('senha', 'EXCLUIR');
    await respirar();
    soltar();
    await exclusao;
  });
  expect(await chaves()).toEqual([]);
  expect(apagarTodasAsMidiasLocais).toHaveBeenCalledWith('aluno-1');
});

it('"Excluir minha conta" com a resposta lenta não mexe em quem entrou depois, e apaga o que era de quem excluiu', async () => {
  comProvedor()();
  let responder!: () => void;
  jest.mocked(rotas.excluirMinhaConta).mockImplementationOnce(() => new Promise<void>((ok) => (responder = ok)));
  let exclusao!: Promise<void>;
  await Renderer.act(async () => {
    exclusao = sessao().excluirConta('senha', 'EXCLUIR');
    recusar();
    await respirar();
  });
  const original = mockLogin.usuario;
  mockLogin.usuario = { ...original, id: 'aluno-2' };
  jest.mocked(rotas.entrar).mockResolvedValueOnce(mockLogin as never);
  await Renderer.act(async () => {
    await sessao().entrar('b@teste.com', 'senha');
  });
  jest.mocked(limparSessaoLocal).mockClear();

  await Renderer.act(async () => {
    responder();
    await exclusao;
  });
  mockLogin.usuario = original;

  expect(limparSessaoLocal).not.toHaveBeenCalled();
  expect(sessao().usuario?.id).toBe('aluno-2');
  expect(await chaves()).toEqual([]);
});

it('"Sair e apagar" não deixa nada do aluno: nem fila, nem preferência, nem a marca de retida', async () => {
  jest.mocked(apagarTodasAsMidiasLocais).mockClear();
  comProvedor()();
  await AsyncStorage.setItem(`${CHAVE}preferencias`, '{}');
  await Renderer.act(async () => sessao().sair({ apagar: true }));
  expect(sessao().situacao).toBe('anonimo');
  expect((await AsyncStorage.getAllKeys()).filter((c) => c.includes('aluno-1'))).toEqual([]);
  expect(await AsyncStorage.getItem('treinos:filasRetidas')).toBeNull();
  expect(apagarTodasAsMidiasLocais).toHaveBeenCalledWith('aluno-1');
});

it('"Sair e apagar" que não consegue apagar a foto rejeita: a sessão continua e a fila fica', async () => {
  comProvedor()();
  jest.mocked(apagarTodasAsMidiasLocais).mockRejectedValueOnce(new Error('preso'));
  jest.mocked(limparSessaoLocal).mockClear();
  await Renderer.act(async () => {
    await expect(sessao().sair({ apagar: true })).rejects.toThrow('preso');
  });
  expect(sessao().situacao).toBe('autenticado');
  expect(limparSessaoLocal).not.toHaveBeenCalled();
  expect(await AsyncStorage.getItem(`${CHAVE}registros`)).not.toBeNull();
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
