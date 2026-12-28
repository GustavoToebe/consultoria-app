/* eslint-disable @typescript-eslint/no-require-imports */
import { Platform } from 'react-native';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';

import { criarGuarda, type Guarda } from '../ui/guarda';
import { BarraAtualizacaoPwa } from './BarraAtualizacaoPwa';

let mockRota = '/treinador';
// A troca automática tem o próprio teste (e2e `troca-automatica-28-12`); aqui só o que ela diz à barra.
let mockTroca = { liberarBarra: true, treinando: false };
jest.mock('./useTrocaAutomatica', () => ({ useTrocaAutomatica: () => mockTroca }));
jest.mock('expo-router', () => ({ usePathname: () => mockRota }));
let mockGuarda: Guarda;
jest.mock('../ui/GuardaDeSaida', () => ({ guardaAtiva: () => mockGuarda }));
jest.mock('@rn-primitives/slot', () => jest.requireActual('../aluno/primitivosFalsos.apoioTeste').primitivosFalsos());
jest.mock('lucide-react-native', () => new Proxy({}, { get: () => () => null }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 }) }));
jest.mock('../ui/useMovimentoReduzido', () => ({ useMovimentoReduzido: () => true }));
jest.mock('../ui/Texto', () => ({
  Texto: ({ children }: { children?: unknown }) => require('react').createElement(require('react-native').Text, null, children),
}));
jest.mock('../tema/TemaProvider', () => ({
  useTema: () => ({ cores: require('../tema/tokens').ESCURO, bordas: { bloco: 1, item: 1 }, fatorTexto: 1, preferencias: { contraste: 'PADRAO' } }),
}));

const EMBUTIDA = 'aaaaaaaaaaaa';
const NOVA = 'bbbbbbbbbbbb';
let corpo: unknown;
const reload = jest.fn();
const unregister = jest.fn(async () => true);
const apagarCache = jest.fn(async () => true);
let sessao: Record<string, string> = {};

beforeAll(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  Object.defineProperty(Platform, 'OS', { get: () => 'web', configurable: true });
});

beforeEach(() => {
  jest.clearAllMocks();
  mockRota = '/treinador';
  mockTroca = { liberarBarra: true, treinando: false };
  corpo = { versao: NOVA, versaoMinima: null };
  mockGuarda = criarGuarda(() => undefined);
  const g = globalThis as Record<string, unknown>;
  g.document = {
    hidden: false,
    querySelector: () => ({ content: EMBUTIDA }),
    querySelectorAll: () => [],
    addEventListener: jest.fn(),
    removeEventListener: jest.fn(),
  };
  g.window = { addEventListener: jest.fn(), removeEventListener: jest.fn(), innerHeight: 800, location: { reload, href: 'https://overtraining.app/treinador' } };
  g.fetch = jest.fn(async () => ({ ok: true, json: async () => corpo }));
  sessao = {};
  g.sessionStorage = { getItem: (k: string) => sessao[k] ?? null, setItem: (k: string, v: string) => { sessao[k] = v; } };
  g.navigator = { serviceWorker: { getRegistrations: async () => [{ unregister }] } };
  g.caches = { keys: async () => ['overtraining-shell-x', 'outro-cache'], delete: apagarCache };
});

const montados: ReactTestRenderer[] = [];
afterEach(() => {
  act(() => { for (const r of montados.splice(0)) r.unmount(); });
  jest.clearAllTimers();
  jest.useRealTimers();
});
// Os relógios da barra (5 min, liberação de 10 s) são falsos; as promessas andam de verdade.
async function drenar() { for (let i = 0; i < 20; i++) await Promise.resolve(); }

async function montar(): Promise<ReactTestRenderer> {
  jest.useFakeTimers({ doNotFake: ['nextTick', 'setImmediate', 'queueMicrotask'] });
  let r!: ReactTestRenderer;
  await act(async () => { r = create(<BarraAtualizacaoPwa />); });
  montados.push(r);
  await act(async () => { await Promise.resolve(); });
  return r;
}

const tocar = (r: ReactTestRenderer, rotulo: string) =>
  r.root.findAll((n) => n.props.accessibilityLabel === rotulo && typeof n.props.onPress === 'function')[0].props.onPress();

describe('BarraAtualizacaoPwa (versão nova pelo /version.json)', () => {
  it('com a mesma versão (ou corpo estranho) não aparece', async () => {
    corpo = { versao: EMBUTIDA, versaoMinima: null };
    expect((await montar()).toJSON()).toBeNull();
    corpo = '<!DOCTYPE html>';
    expect((await montar()).toJSON()).toBeNull();
    expect(fetch).toHaveBeenCalledWith('/version.json', { cache: 'no-store' });
  });

  it('versão nova: mostra o aviso sem "Ver o que mudou"; "Depois" esconde até a próxima tela', async () => {
    const r = await montar();
    expect(JSON.stringify(r.toJSON())).toContain('Nova versão do Overtraining disponível');
    expect(JSON.stringify(r.toJSON())).not.toContain('Ver o que mudou');
    await act(async () => { tocar(r, 'Lembrar depois da versão nova'); });
    expect(r.toJSON()).toBeNull();
    mockRota = '/treinador/alunos';
    await act(async () => { r.update(<BarraAtualizacaoPwa />); });
    await act(async () => { await Promise.resolve(); });
    expect(r.toJSON()).not.toBeNull();

    // Na mesma tela, volta depois de 30 minutos.
    await act(async () => { tocar(r, 'Lembrar depois da versão nova'); });
    expect(r.toJSON()).toBeNull();
    await act(async () => { jest.advanceTimersByTime(30 * 60_000); });
    expect(r.toJSON()).not.toBeNull();
  });

  it('"Atualizar" sem pendência tira o Service Worker e os caches do app e recarrega', async () => {
    const r = await montar();
    await act(async () => { tocar(r, 'Atualizar para a versão nova'); await drenar(); });
    expect(unregister).toHaveBeenCalledTimes(1);
    expect(apagarCache).toHaveBeenCalledWith('overtraining-shell-x');
    expect(apagarCache).not.toHaveBeenCalledWith('outro-cache');
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it('"Atualizar" com alteração não salva pergunta antes; só recarrega depois de confirmar, já liberado', async () => {
    let sair: (() => void) | null = null;
    mockGuarda = criarGuarda((acao) => { sair = acao; });
    mockGuarda.registrar('editor');
    const r = await montar();
    await act(async () => { tocar(r, 'Atualizar para a versão nova'); });
    expect(sair).not.toBeNull();
    expect(reload).not.toHaveBeenCalled();
    await act(async () => { sair!(); await drenar(); });
    expect(mockGuarda.liberado()).toBe(true);
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it('"Atualizar" busca o HTML da rota sem o cache do navegador e anota a versão na aba', async () => {
    const r = await montar();
    await act(async () => { tocar(r, 'Atualizar para a versão nova'); await drenar(); });
    expect(fetch).toHaveBeenCalledWith('https://overtraining.app/treinador', { cache: 'reload', credentials: 'same-origin' });
    expect(sessao['overtraining:atualizouPara']).toBe(NOVA);
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it('a aba já recarregou rumo a esta versão e voltou a antiga: o aviso não insiste; versão mais nova volta a avisar', async () => {
    sessao['overtraining:atualizouPara'] = NOVA;
    expect((await montar()).toJSON()).toBeNull();
    corpo = { versao: 'cccccccccccc', versaoMinima: null };
    expect(JSON.stringify((await montar()).toJSON())).toContain('Nova versão do Overtraining disponível');
  });

  it('enquanto a troca automática pode resolver sozinha, não há barra', async () => {
    mockTroca = { liberarBarra: false, treinando: false };
    expect((await montar()).toJSON()).toBeNull();
  });

  it('com treino, descanso ou cardio em andamento não aparece (nem a janela obrigatória)', async () => {
    mockTroca = { liberarBarra: true, treinando: true };
    expect((await montar()).toJSON()).toBeNull();
    corpo = { versao: NOVA, versaoMinima: 'cccccccccccc' };
    expect((await montar()).toJSON()).toBeNull();
  });

  it('versaoMinima que exclui a versão em uso vira a janela obrigatória, sem "Depois"', async () => {
    corpo = { versao: NOVA, versaoMinima: 'cccccccccccc' };
    const r = await montar();
    expect(r.root.findAll((n) => n.props.testID === 'janela-versao-obrigatoria')).not.toHaveLength(0);
    expect(JSON.stringify(r.toJSON())).not.toContain('Depois');
  });
});
