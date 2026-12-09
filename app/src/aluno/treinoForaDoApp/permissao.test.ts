import * as Notifications from 'expo-notifications';
import { createElement } from 'react';
import { AppState, Linking, Platform } from 'react-native';
import {
  abrirConfiguracoesDoAndroid, lerPermissaoDeNotificacao, pedirPermissaoDeNotificacao, permissaoNuncaPedida, useEstadoDaPermissao,
  type EstadoDaPermissao,
} from './permissao';

// O Expo Go aqui mocka o react-native com o mínimo: o módulo nativo (que carrega `expo`) fica fora.
jest.mock('./nativo', () => ({ mostrarFixaNativa: jest.fn(), removerFixaNativa: jest.fn(), ouvirToqueNativo: jest.fn(() => jest.fn()) }));

jest.mock('expo-notifications', () => ({
  setNotificationHandler: jest.fn(),
  getPermissionsAsync: jest.fn(),
  requestPermissionsAsync: jest.fn(),
  setNotificationChannelAsync: jest.fn(async () => undefined),
  AndroidImportance: { LOW: 4 },
}));

const N = jest.mocked(Notifications);
const permissao = (granted: boolean, status: string, canAskAgain: boolean) => ({ granted, status, canAskAgain }) as never;

beforeEach(() => {
  jest.clearAllMocks();
  Platform.OS = 'android';
});

describe('lerPermissaoDeNotificacao', () => {
  it.each([
    ['concedida', permissao(true, 'granted', true)],
    ['pergunta', permissao(false, 'undetermined', true)],
    ['pergunta', permissao(false, 'denied', true)], // negada uma vez no Android 13+: o diálogo ainda aparece
    ['negada', permissao(false, 'denied', false)],
  ])('%s', async (esperado, resposta) => {
    N.getPermissionsAsync.mockResolvedValueOnce(resposta);
    expect(await lerPermissaoDeNotificacao()).toBe(esperado);
  });

  it('indisponível sem o módulo (Expo Go no Android)', async () => {
    let modulo!: typeof import('./permissao');
    jest.isolateModules(() => {
      jest.doMock('expo-constants', () => ({
        __esModule: true, default: { executionEnvironment: 'storeClient' }, ExecutionEnvironment: { StoreClient: 'storeClient' },
      }));
      jest.doMock('react-native', () => ({ Platform: { OS: 'android' }, AppState: {}, Linking: {} }));
      jest.doMock('expo-notifications', () => { throw new Error('módulo não deve ser carregado no Expo Go'); });
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      modulo = require('./permissao');
    });
    expect(await modulo.lerPermissaoDeNotificacao()).toBe('indisponivel');
    expect(await modulo.pedirPermissaoDeNotificacao()).toBe('indisponivel');
    expect(await modulo.permissaoNuncaPedida()).toBe(false);
    jest.dontMock('expo-constants'); jest.dontMock('react-native'); jest.dontMock('expo-notifications');
  });
});

describe('permissaoNuncaPedida', () => {
  it.each([
    [true, permissao(false, 'undetermined', true)],
    [false, permissao(false, 'denied', true)], // já recusou uma vez: o app não pede sozinho de novo
    [false, permissao(false, 'denied', false)],
    [false, permissao(true, 'granted', true)],
  ])('%s', async (esperado, resposta) => {
    N.getPermissionsAsync.mockResolvedValueOnce(resposta);
    expect(await permissaoNuncaPedida()).toBe(esperado);
  });
});

describe('pedirPermissaoDeNotificacao', () => {
  it('cria o canal do treino antes de pedir e devolve o estado novo', async () => {
    N.requestPermissionsAsync.mockResolvedValueOnce(permissao(true, 'granted', true));
    expect(await pedirPermissaoDeNotificacao()).toBe('concedida');
    expect(N.setNotificationChannelAsync).toHaveBeenCalledWith('treino-em-andamento', expect.objectContaining({ importance: 4 }));
    expect(N.setNotificationChannelAsync.mock.invocationCallOrder[0]).toBeLessThan(N.requestPermissionsAsync.mock.invocationCallOrder[0]);
  });

  it('negada de vez devolve negada; negada com nova chance, pergunta', async () => {
    N.requestPermissionsAsync.mockResolvedValueOnce(permissao(false, 'denied', false));
    expect(await pedirPermissaoDeNotificacao()).toBe('negada');
    N.requestPermissionsAsync.mockResolvedValueOnce(permissao(false, 'denied', true));
    expect(await pedirPermissaoDeNotificacao()).toBe('pergunta');
  });
});

it('abrirConfiguracoesDoAndroid abre as configurações do aparelho', async () => {
  const abrir = jest.spyOn(Linking, 'openSettings').mockResolvedValue(undefined);
  await abrirConfiguracoesDoAndroid();
  expect(abrir).toHaveBeenCalledTimes(1);
  abrir.mockRestore();
});

describe('useEstadoDaPermissao', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const Renderer = require('react-test-renderer') as typeof import('react-test-renderer');
  type Retorno = ReturnType<typeof useEstadoDaPermissao>;

  async function montar() {
    const atual: { valor?: Retorno } = {};
    const Tela = () => { atual.valor = useEstadoDaPermissao(); return null; };
    let raiz!: import('react-test-renderer').ReactTestRenderer;
    await Renderer.act(async () => { raiz = Renderer.create(createElement(Tela)); });
    return { atual, raiz };
  }

  beforeEach(() => { (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true; });

  it('lê ao montar, relê ao voltar ao primeiro plano e deixa pedir; ao desmontar para de ouvir', async () => {
    let ouvinte: (e: string) => void = () => undefined;
    const remover = jest.fn();
    jest.spyOn(AppState, 'addEventListener').mockImplementation(((_: string, fn: (e: string) => void) => { ouvinte = fn; return { remove: remover }; }) as never);
    N.getPermissionsAsync.mockResolvedValueOnce(permissao(false, 'undetermined', true));
    const { atual, raiz } = await montar();
    expect(atual.valor?.estado).toBe<EstadoDaPermissao>('pergunta');

    // a pessoa mudou nas configurações do Android
    N.getPermissionsAsync.mockResolvedValueOnce(permissao(true, 'granted', true));
    await Renderer.act(async () => { ouvinte('background'); });
    expect(atual.valor?.estado).toBe('pergunta');
    await Renderer.act(async () => { ouvinte('active'); });
    expect(atual.valor?.estado).toBe('concedida');

    N.requestPermissionsAsync.mockResolvedValueOnce(permissao(false, 'denied', false));
    await Renderer.act(async () => { await atual.valor?.pedir(); });
    expect(atual.valor?.estado).toBe('negada');

    await Renderer.act(async () => { raiz.unmount(); });
    expect(remover).toHaveBeenCalledTimes(1);
    jest.restoreAllMocks();
  });
});
