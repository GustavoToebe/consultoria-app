/* eslint-disable @typescript-eslint/no-require-imports */
import { act, create, type ReactTestRenderer } from 'react-test-renderer';

import { apagarDadosDaSessaoLocal } from '../dominio/encerrarSessaoLocal';
import { alturaDaBarraDeBaixo, BarraAtualizacaoPwa, baseDaBarraPwa } from './BarraAtualizacaoPwa';
import { CartaoInstalarPwa, ItemInstalarNoMenu } from './CartaoInstalarPwa';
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
// A barra de atualização (frente W1-B) passou a ler a guarda de saída e a rota: fora do teste destes cartões.
jest.mock('../ui/GuardaDeSaida', () => ({ guardaAtiva: () => jest.requireActual('../ui/guarda').SEM_GUARDA }));
jest.mock('expo-router', () => ({ usePathname: () => '/treinador' }));
const mockAvisar = jest.fn();
jest.mock('../ui/Aviso', () => ({ useAviso: () => ({ avisar: mockAvisar }) }));
jest.mock('../sessao/SessaoProvider', () => ({ useSessao: () => ({ usuario: { papel: 'TREINADOR' } }) }));
jest.mock('../api/rotas', () => ({ configuracaoPublica: jest.fn(() => Promise.resolve({})) }));
jest.mock('../ui/Navegacao', () => ({
  useMenuLateral: () => ({ recolhido: false, trilho: false }),
  useDicaNoMenu: () => ({}),
}));

beforeAll(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
});

const UA_IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1';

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

  // Rótulo "Instalar app" (era "Instalar aplicativo"): texto do plano de 14/12 (D8).
  it('detecta beforeinstallprompt, exibe CartaoInstalarPwa e chama prompt() ao clicar em "Instalar app"', async () => {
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
      (n) => n.props.accessibilityLabel === 'Instalar app' && typeof n.props.onPress === 'function',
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
    // Texto e rótulo do aviso de versão nova (D20/D21, 14/12).
    expect(JSON.stringify(r.toJSON())).toContain('"Nova versão do Overtraining disponível"');
    const botaoAtualizar = r.root.findAll(
      (n) => n.props.accessibilityLabel === 'Atualizar para a versão nova' && typeof n.props.onPress === 'function',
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

  // Plano de 14/12 (D8): os passos do Safari ficam no próprio cartão (antes abriam numa folha por "Como instalar no iPhone/iPad").
  it('mostra os passos do Compartilhar no cartão apenas no Safari real de iPhone/iPad fora do standalone', async () => {
    montarAmbienteWeb({ userAgent: UA_IPHONE, standalone: false });
    desligarPwa = iniciarPwaWeb();
    await drenarMicrotarefas();

    let r!: ReactTestRenderer;
    act(() => {
      r = create(<CartaoInstalarPwa />);
    });

    const texto = JSON.stringify(r.toJSON());
    expect(texto).toContain('Adicionar à Tela de Início');
    // Em Aparência e preferências não há "Agora não": é o lugar fixo de instalar.
    expect(texto).not.toContain('Agora não');
  });

  it('o item do menu abre os passos numa folha no Safari do iPhone', async () => {
    montarAmbienteWeb({ userAgent: UA_IPHONE, standalone: false });
    desligarPwa = iniciarPwaWeb();
    await drenarMicrotarefas();

    let r!: ReactTestRenderer;
    act(() => {
      r = create(<ItemInstalarNoMenu />);
    });
    const item = r.root.findAll((n) => n.props.accessibilityLabel === 'Instalar o app' && typeof n.props.onPress === 'function')[0];
    act(() => item.props.onPress());
    expect(r.root.findByProps({ testID: 'folha-guia-ios' })).toBeTruthy();
    act(() => r.unmount());
  });

  it('"Agora não" no Início grava a data e esconde o cartão; outro cartão montado depois continua escondido', async () => {
    const env = montarAmbienteWeb();
    const guardado = new Map<string, string>();
    Object.defineProperty(globalThis, 'localStorage', {
      value: { getItem: (k: string) => guardado.get(k) ?? null, setItem: (k: string, v: string) => void guardado.set(k, v) },
      configurable: true, writable: true,
    });
    desligarPwa = iniciarPwaWeb();
    await drenarMicrotarefas();
    act(() => {
      env.winEmissor.disparar('beforeinstallprompt', { preventDefault: jest.fn(), prompt: jest.fn(), userChoice: new Promise(() => undefined) });
    });

    let r!: ReactTestRenderer;
    act(() => {
      r = create(<CartaoInstalarPwa onde="inicio" />);
    });
    const agoraNao = r.root.findAll((n) => n.props.accessibilityLabel === 'Agora não instalar o app' && typeof n.props.onPress === 'function')[0];
    act(() => agoraNao.props.onPress());
    expect(r.toJSON()).toBeNull();
    expect(guardado.get('treinos:instalarApp:dispensadoEm')).toMatch(/^\d+$/);

    let outro!: ReactTestRenderer;
    act(() => {
      outro = create(<CartaoInstalarPwa onde="inicio" />);
    });
    expect(outro.toJSON()).toBeNull();
    // O item do menu ignora a dispensa: é o caminho de volta.
    let item!: ReactTestRenderer;
    act(() => {
      item = create(<ItemInstalarNoMenu />);
    });
    expect(item.toJSON()).not.toBeNull();
    act(() => [r, outro, item].forEach((x) => x.unmount()));
    delete (globalThis as { localStorage?: unknown }).localStorage;
  });

  it('"App instalado ✓" uma vez só no appinstalled, mesmo com o cartão e o item do menu montados', async () => {
    const env = montarAmbienteWeb();
    desligarPwa = iniciarPwaWeb();
    await drenarMicrotarefas();
    const montados: ReactTestRenderer[] = [];
    act(() => {
      montados.push(create(<CartaoInstalarPwa onde="inicio" />), create(<ItemInstalarNoMenu />));
    });
    act(() => env.winEmissor.disparar('appinstalled', {}));
    expect(mockAvisar).toHaveBeenCalledTimes(1);
    expect(mockAvisar).toHaveBeenCalledWith('App instalado ✓', 'sucesso');
    act(() => montados.forEach((x) => x.unmount()));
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
