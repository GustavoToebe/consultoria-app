/* eslint-disable @typescript-eslint/no-require-imports */
import { act, create, type ReactTestRenderer } from 'react-test-renderer';

import { apagarDadosDaSessaoLocal } from '../dominio/encerrarSessaoLocal';
import { alturaDaBarraDeBaixo, BarraAtualizacaoPwa, baseDaBarraPwa } from './BarraAtualizacaoPwa';
import { CartaoInstalarPwa } from './CartaoInstalarPwa';
import {
  iniciarPwaWeb,
  notificarLimpezaDeSessaoPwa,
  sincronizarThemeColorWeb,
  useAlturaDaBarraDeTitulo,
} from './estadoPwa';

jest.mock('./estadoPwa', () => jest.requireActual('./estadoPwa.web'));
jest.mock('@rn-primitives/slot', () => jest.requireActual('../aluno/primitivosFalsos.apoioTeste').primitivosFalsos());
jest.mock('../components/ui/card', () => {
  const React = require('react');
  const { View } = require('react-native');
  return { Card: ({ children }: { children?: unknown }) => React.createElement(View, null, children) };
});
jest.mock('lucide-react-native', () => new Proxy({}, { get: () => () => null }));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 }),
}));
jest.mock('../ui/useMovimentoReduzido', () => ({ useMovimentoReduzido: () => true }));
jest.mock('../ui/Texto', () => ({
  Texto: ({ children }: { children?: unknown }) =>
    require('react').createElement(require('react-native').Text, null, children),
}));
jest.mock('../tema/TemaProvider', () => ({
  useTema: () => ({
    cores: require('../tema/tokens').ESCURO,
    bordas: { bloco: 1, item: 1 },
    fatorTexto: 1,
    preferencias: { contraste: 'PADRAO' },
  }),
}));
jest.mock('../ui/Folha', () => ({
  Folha: ({ visivel, titulo, children, rodape }: { visivel: boolean; titulo: string; children?: unknown; rodape?: unknown }) => {
    if (!visivel) return null;
    const React = require('react');
    const { View, Text } = require('react-native');
    return React.createElement(View, { testID: 'folha-guia-ios' }, React.createElement(Text, null, titulo), children, rodape);
  },
}));

beforeAll(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
});

type Ouvinte = (evento?: unknown) => void;

function criarEmissor() {
  const mapa = new Map<string, Set<Ouvinte>>();
  return {
    addEventListener: jest.fn((tipo: string, fn: Ouvinte) => {
      if (!mapa.has(tipo)) mapa.set(tipo, new Set());
      mapa.get(tipo)!.add(fn);
    }),
    removeEventListener: jest.fn((tipo: string, fn: Ouvinte) => {
      mapa.get(tipo)?.delete(fn);
    }),
    disparar(tipo: string, evento?: unknown) {
      for (const fn of [...(mapa.get(tipo) ?? [])]) {
        fn(evento);
      }
    },
  };
}

interface AmbienteWebOpcoes {
  protocol?: string;
  hostname?: string;
  userAgent?: string;
  standalone?: boolean;
  waiting?: { postMessage: jest.Mock; state?: string } | null;
  controller?: { postMessage: jest.Mock } | null;
}

function montarAmbienteWeb(opcoes: AmbienteWebOpcoes = {}) {
  const winEmissor = criarEmissor();
  const swEmissor = criarEmissor();
  const regEmissor = criarEmissor();
  const mediaEmissor = criarEmissor();
  const reload = jest.fn();

  const registro = {
    waiting: opcoes.waiting ?? null,
    installing: null as ({ state: string; postMessage: jest.Mock } & ReturnType<typeof criarEmissor>) | null,
    addEventListener: regEmissor.addEventListener,
    removeEventListener: regEmissor.removeEventListener,
  };

  const register = jest.fn(() => Promise.resolve(registro));

  const serviceWorker = {
    register,
    controller: opcoes.controller ?? null,
    addEventListener: swEmissor.addEventListener,
    removeEventListener: swEmissor.removeEventListener,
  };

  const metas: Record<string, { attributes: Record<string, string>; setAttribute: (k: string, v: string) => void; getAttribute: (k: string) => string | undefined }> = {};
  const criarMeta = () => {
    const attrs: Record<string, string> = {};
    return {
      attributes: attrs,
      setAttribute(k: string, v: string) {
        attrs[k] = v;
        if (k === 'name') metas[v] = this;
      },
      getAttribute(k: string) {
        return attrs[k];
      },
    };
  };

  const fakeDocument = {
    head: {
      appendChild: jest.fn((el: ReturnType<typeof criarMeta>) => {
        if (el.attributes.name) metas[el.attributes.name] = el;
        return el;
      }),
    },
    querySelector: jest.fn((seletor: string) => {
      if (seletor === 'meta[name="theme-color"]') {
        return metas['theme-color'] ?? null;
      }
      return null;
    }),
    createElement: jest.fn(() => criarMeta()),
  };

  const fakeNavigator = {
    userAgent: opcoes.userAgent ?? 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/131.0.0.0 Safari/537.36',
    serviceWorker,
    standalone: opcoes.standalone ?? false,
  };

  const fakeWindow = {
    location: {
      protocol: opcoes.protocol ?? 'https:',
      hostname: opcoes.hostname ?? 'overtraining.app',
      reload,
    },
    navigator: fakeNavigator,
    addEventListener: winEmissor.addEventListener,
    removeEventListener: winEmissor.removeEventListener,
    matchMedia: jest.fn(() => ({
      matches: opcoes.standalone ?? false,
      addEventListener: mediaEmissor.addEventListener,
      removeEventListener: mediaEmissor.removeEventListener,
    })),
  };

  Object.defineProperty(globalThis, 'window', { value: fakeWindow, configurable: true, writable: true });
  Object.defineProperty(globalThis, 'navigator', { value: fakeNavigator, configurable: true, writable: true });
  Object.defineProperty(globalThis, 'document', { value: fakeDocument, configurable: true, writable: true });

  return {
    winEmissor,
    swEmissor,
    regEmissor,
    registro,
    register,
    reload,
    serviceWorker,
    fakeDocument,
    metas,
  };
}

const originalWindow = globalThis.window;
const originalNavigator = globalThis.navigator;
const originalDocument = globalThis.document;
let desligarPwa: (() => void) | null = null;

afterEach(() => {
  if (desligarPwa) {
    act(() => {
      desligarPwa?.();
    });
    desligarPwa = null;
  }
  Object.defineProperty(globalThis, 'window', { value: originalWindow, configurable: true, writable: true });
  Object.defineProperty(globalThis, 'navigator', { value: originalNavigator, configurable: true, writable: true });
  Object.defineProperty(globalThis, 'document', { value: originalDocument, configurable: true, writable: true });
  jest.clearAllMocks();
});

async function drenarMicrotarefas() {
  await act(async () => {
    await Promise.resolve();
    await Promise.resolve();
  });
}

describe('PWA no cliente web', () => {
  it('registra /sw.js com scope "/" em origem HTTPS', async () => {
    const env = montarAmbienteWeb({ protocol: 'https:', hostname: 'overtraining.app' });
    desligarPwa = iniciarPwaWeb();
    await drenarMicrotarefas();

    expect(env.register).toHaveBeenCalledTimes(1);
    expect(env.register).toHaveBeenCalledWith('/sw.js', { scope: '/', updateViaCache: 'none' });
  });

  it('retorna null em CartaoInstalarPwa e BarraAtualizacaoPwa quando não há prompt nem atualização', async () => {
    montarAmbienteWeb();
    desligarPwa = iniciarPwaWeb();
    await drenarMicrotarefas();

    let rCartao!: ReactTestRenderer;
    let rBarra!: ReactTestRenderer;
    act(() => {
      rCartao = create(<CartaoInstalarPwa />);
      rBarra = create(<BarraAtualizacaoPwa />);
    });

    expect(rCartao.toJSON()).toBeNull();
    expect(rBarra.toJSON()).toBeNull();
  });

  it('detecta beforeinstallprompt, exibe CartaoInstalarPwa e chama prompt() ao clicar em "Instalar aplicativo"', async () => {
    const env = montarAmbienteWeb();
    desligarPwa = iniciarPwaWeb();
    await drenarMicrotarefas();

    let r!: ReactTestRenderer;
    act(() => {
      r = create(<CartaoInstalarPwa />);
    });
    expect(r.toJSON()).toBeNull();

    const preventDefault = jest.fn();
    const prompt = jest.fn(() => Promise.resolve());
    const eventoInstalacao = {
      preventDefault,
      prompt,
      userChoice: Promise.resolve({ outcome: 'accepted' as const }),
    };

    act(() => {
      env.winEmissor.disparar('beforeinstallprompt', eventoInstalacao);
    });

    expect(preventDefault).toHaveBeenCalledTimes(1);
    expect(r.toJSON()).not.toBeNull();
    // O PWA só guarda o esqueleto público: o cartão não promete uso sem internet.
    expect(JSON.stringify(r.toJSON())).not.toMatch(/internet|offline/i);

    const botaoInstalar = r.root.findAll(
      (n) => n.props.accessibilityLabel === 'Instalar aplicativo' && typeof n.props.onPress === 'function',
    )[0];
    await act(async () => {
      botaoInstalar.props.onPress();
      await Promise.resolve();
    });

    expect(prompt).toHaveBeenCalledTimes(1);
    expect(r.toJSON()).toBeNull();
  });

  it('detecta Service Worker em espera, exibe BarraAtualizacaoPwa, envia SKIP_WAITING e recarrega uma vez no controllerchange', async () => {
    const waiting = { postMessage: jest.fn(), state: 'installed' };
    const env = montarAmbienteWeb({ waiting });
    desligarPwa = iniciarPwaWeb();
    await drenarMicrotarefas();

    let r!: ReactTestRenderer;
    act(() => {
      r = create(<BarraAtualizacaoPwa />);
    });

    expect(r.toJSON()).not.toBeNull();
    expect(JSON.stringify(r.toJSON())).toContain('"Uma nova versão do app está pronta"');
    const botaoAtualizar = r.root.findAll(
      (n) => n.props.accessibilityLabel === 'Atualizar agora' && typeof n.props.onPress === 'function',
    )[0];

    act(() => {
      botaoAtualizar.props.onPress();
    });

    expect(waiting.postMessage).toHaveBeenCalledWith({ type: 'SKIP_WAITING' });
    expect(r.toJSON()).toBeNull();

    act(() => {
      env.swEmissor.disparar('controllerchange');
      env.swEmissor.disparar('controllerchange');
    });

    expect(env.reload).toHaveBeenCalledTimes(1);
  });

  it('cria e atualiza a meta theme-color via sincronizarThemeColorWeb', () => {
    const env = montarAmbienteWeb();

    sincronizarThemeColorWeb('#0B0D12');
    expect(env.metas['theme-color']?.getAttribute('content')).toBe('#0B0D12');

    sincronizarThemeColorWeb('#F5F2EB');
    expect(env.metas['theme-color']?.getAttribute('content')).toBe('#F5F2EB');
    expect(env.fakeDocument.createElement).toHaveBeenCalledTimes(1);
  });

  it('envia LIMPAR_CACHE_SESSAO ao Service Worker no logout via apagarDadosDaSessaoLocal', async () => {
    const controller = { postMessage: jest.fn() };
    montarAmbienteWeb({ controller });

    notificarLimpezaDeSessaoPwa();
    expect(controller.postMessage).toHaveBeenCalledWith({ type: 'LIMPAR_CACHE_SESSAO' });

    controller.postMessage.mockClear();

    await apagarDadosDaSessaoLocal({
      usuarioId: 'u1',
      motivo: 'sair',
      limparSessaoLocal: jest.fn(async () => undefined),
      removerPerfilSalvo: jest.fn(async () => undefined),
      limpezas: [],
    });

    expect(controller.postMessage).toHaveBeenCalledWith({ type: 'LIMPAR_CACHE_SESSAO' });
  });

  it('exibe instrução em Folha apenas no Safari real de iPhone/iPad fora do standalone', async () => {
    montarAmbienteWeb({
      userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1',
      standalone: false,
    });
    desligarPwa = iniciarPwaWeb();
    await drenarMicrotarefas();

    let r!: ReactTestRenderer;
    act(() => {
      r = create(<CartaoInstalarPwa />);
    });

    expect(r.toJSON()).not.toBeNull();
    const botaoGuia = r.root.findAll(
      (n) => n.props.accessibilityLabel === 'Como instalar no iPhone/iPad' && typeof n.props.onPress === 'function',
    )[0];

    act(() => {
      botaoGuia.props.onPress();
    });

    expect(r.root.findByProps({ testID: 'folha-guia-ios' })).toBeTruthy();
  });

  it('barra de título do PWA no PC: altura só com o overlay visível, reage ao geometrychange e conta como instalado', () => {
    const env = montarAmbienteWeb();
    const { Text } = require('react-native');
    const Altura = () => <Text>{useAlturaDaBarraDeTitulo()}</Text>;
    let r!: ReactTestRenderer;

    // Aba comum do navegador (sem a API): 0.
    act(() => {
      r = create(<Altura />);
    });
    expect(r.toJSON()).toMatchObject({ children: ['0'] });
    act(() => r.unmount());

    const emissor = criarEmissor();
    const overlay = { ...emissor, visible: false, getTitlebarAreaRect: () => ({ x: 0, y: 0, width: 1100, height: 32.6 }) };
    Object.assign(globalThis.navigator, { windowControlsOverlay: overlay });
    act(() => {
      r = create(<Altura />);
    });
    expect(r.toJSON()).toMatchObject({ children: ['0'] });

    act(() => {
      overlay.visible = true;
      emissor.disparar('geometrychange');
    });
    expect(r.toJSON()).toMatchObject({ children: ['33'] });

    // A pessoa recolhe a barra pelo botão do Chrome.
    act(() => {
      overlay.visible = false;
      emissor.disparar('geometrychange');
    });
    expect(r.toJSON()).toMatchObject({ children: ['0'] });
    act(() => r.unmount());
    expect(emissor.removeEventListener).toHaveBeenCalledWith('geometrychange', expect.any(Function));

    act(() => {
      desligarPwa = iniciarPwaWeb();
    });
    expect((globalThis.window as unknown as { matchMedia: jest.Mock }).matchMedia).toHaveBeenCalledWith(
      '(display-mode: standalone), (display-mode: window-controls-overlay)',
    );
    expect(env.register).toHaveBeenCalled();
  });
});

describe('posição da barra de atualização', () => {
  const elemento = (top: number, height: number) => ({ getBoundingClientRect: () => ({ top, height }) });
  function comDom(elementos: ReturnType<typeof elemento>[], innerHeight = 800) {
    Object.defineProperty(globalThis, 'window', { value: { innerHeight }, configurable: true, writable: true });
    Object.defineProperty(globalThis, 'document', { value: { querySelectorAll: () => elementos }, configurable: true, writable: true });
  }

  it('fica acima da barra de baixo e nunca dentro da área segura', () => {
    expect(baseDaBarraPwa(0, 0)).toBe(16);
    expect(baseDaBarraPwa(34, 0)).toBe(50);
    expect(baseDaBarraPwa(34, 90)).toBe(98);
  });

  it('mede o topo mais alto do bloco de baixo e ignora o menu lateral e o que está escondido', () => {
    // Menu lateral (começa no alto), bloco do aluno (treino em andamento + abas) e as abas dentro dele.
    comDom([elemento(0, 800), elemento(690, 110), elemento(730, 70)]);
    expect(alturaDaBarraDeBaixo()).toBe(110);
    // Barra escondida ao rolar (deslizou para fora da janela) e sem altura.
    comDom([elemento(800, 110), elemento(700, 0)]);
    expect(alturaDaBarraDeBaixo()).toBe(0);
  });
});
