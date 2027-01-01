/* eslint-disable @typescript-eslint/no-require-imports */
import { Platform, Text } from 'react-native';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';

import { esvaziarDeposito } from '../offline/depositoDeRascunhos';
import type { ItemFilaDesktop, ResumoFilaDesktop } from '../offline/repositorioDesktop';
import { cacheImagensDesktop } from './cacheImagensDesktop';
import { EVENTO_JANELA_VISIBILIDADE } from './gerenciadorDeAbas';
import {
  CLASSE_SEGUNDO_PLANO_DESKTOP,
  EVENTO_ABRIR_DIAGNOSTICO_DESKTOP,
  EVENTO_SYNC_ESTADO_DESKTOP,
  EVENTO_VERIFICAR_ATUALIZACOES_DESKTOP,
  ProvedorDesktop,
  type PayloadSyncEstadoDesktop,
} from './ProvedorDesktop';

const mockRouterPush = jest.fn();
let mockPathname = '/treinador/alunos';
let mockEhDesktop = false;

const mockOuvintesEventoDesktop = new Map<string, Set<(payload: unknown) => void>>();
const mockInvocarComando = jest.fn();

jest.mock('@react-native-async-storage/async-storage', () => ({
  getItem: jest.fn(async () => null),
  setItem: jest.fn(async () => undefined),
  removeItem: jest.fn(async () => undefined),
}));

jest.mock('expo-router', () => ({
  router: {
    push: (...args: unknown[]) => mockRouterPush(...args),
  },
  usePathname: () => mockPathname,
}));

jest.mock('../plataforma/ambiente', () => ({
  ehDesktop: () => mockEhDesktop,
  sistemaDesktop: () => 'windows',
}));

jest.mock('../plataforma/ponteDesktop', () => ({
  invocarComandoDesktop: (...args: unknown[]) => mockInvocarComando(...args),
  gravacoesEmCurso: () => 0,
  aoTerminarGravacoes: async () => undefined,
  ouvirEventoDesktop: jest.fn(async (evento: string, cb: (payload: unknown) => void) => {
    let conjunto = mockOuvintesEventoDesktop.get(evento);
    if (!conjunto) {
      conjunto = new Set();
      mockOuvintesEventoDesktop.set(evento, conjunto);
    }
    conjunto.add(cb);
    return () => {
      conjunto?.delete(cb);
    };
  }),
}));

const mockPedirSaida = jest.fn<void, [() => void]>();
const mockGuarda = jest.requireActual<typeof import('../ui/guarda')>('../ui/guarda').criarGuarda(mockPedirSaida);
jest.mock('../offline/depositoDeRascunhos', () => ({ esvaziarDeposito: jest.fn(async () => undefined) }));
jest.mock('../ui/GuardaDeSaida', () => ({ guardaAtiva: () => mockGuarda }));

jest.mock('lucide-react-native', () => new Proxy({}, { get: () => () => null }));
jest.mock('../ui/Texto', () => {
  const React = require('react');
  const { Text } = require('react-native');
  return {
    Texto: ({ children, ...props }: { children?: React.ReactNode }) =>
      React.createElement(Text, props, children),
  };
});
jest.mock('../tema/TemaProvider', () => ({
  useTema: () => ({
    cores: require('../tema/tokens').ESCURO,
    bordas: { bloco: 1, item: 1 },
    fatorTexto: 1,
  }),
}));

jest.mock('../ui/Folha', () => {
  const React = require('react');
  const { View } = require('react-native');
  return {
    Folha: ({ visivel, children }: { visivel: boolean; children?: React.ReactNode }) =>
      visivel ? React.createElement(View, { testID: 'modal-folha-confirmacao' }, children) : null,
  };
});

jest.mock('../ui/Botao', () => {
  const React = require('react');
  const { Pressable, Text } = require('react-native');
  return {
    Botao: ({ rotulo, aoTocar }: { rotulo: string; aoTocar: () => void }) =>
      React.createElement(Pressable, { onPress: aoTocar }, React.createElement(Text, null, rotulo)),
  };
});

const mockRenderPainelAtalhos = jest.fn();
const mockRenderSobreDiagnostico = jest.fn();
let ultimoPropsSobre: {
  visivel?: boolean;
  verificarAtualizacaoGatilho?: number;
  aoAlterarComputadorCompartilhado?: (ativo: boolean) => Promise<void> | void;
} | null = null;
const mockRenderPainelConflitos = jest.fn();
const mockRenderVisualizacaoDividida = jest.fn();
let ultimoPropsSplit: { papel?: string } | null = null;

jest.mock('./PainelDeAtalhos', () => {
  const React = require('react');
  const { View } = require('react-native');
  return {
    PainelDeAtalhos: ({ visivel, aoFechar }: { visivel: boolean; aoFechar: () => void }) => {
      mockRenderPainelAtalhos(visivel);
      return visivel
        ? React.createElement(View, { testID: 'modal-painel-atalhos', onPress: aoFechar })
        : null;
    },
  };
});

jest.mock('./TelaSobreEDiagnostico', () => {
  const React = require('react');
  const { View } = require('react-native');
  return {
    TelaSobreEDiagnostico: (props: {
      visivel: boolean;
      aoFechar: () => void;
      verificarAtualizacaoGatilho?: number;
      aoAlterarComputadorCompartilhado?: (ativo: boolean) => Promise<void> | void;
    }) => {
      ultimoPropsSobre = props;
      mockRenderSobreDiagnostico(props.visivel);
      return props.visivel
        ? React.createElement(View, { testID: 'modal-sobre-diagnostico', onPress: props.aoFechar })
        : null;
    },
  };
});

jest.mock('./PainelConflitosSync', () => {
  const React = require('react');
  const { View } = require('react-native');
  return {
    PainelConflitosSync: ({ visivel, aoFechar }: { visivel: boolean; aoFechar: () => void }) => {
      mockRenderPainelConflitos(visivel);
      return visivel
        ? React.createElement(View, { testID: 'modal-painel-conflitos', onPress: aoFechar })
        : null;
    },
  };
});

jest.mock('./VisualizacaoDivididaDesktop', () => {
  const React = require('react');
  const { View } = require('react-native');
  return {
    VisualizacaoDivididaDesktop: ({
      principal,
      papel,
    }: {
      principal: React.ReactNode;
      papel?: string;
    }) => {
      ultimoPropsSplit = { papel };
      mockRenderVisualizacaoDividida();
      return React.createElement(View, { testID: 'visualizacao-dividida-mock' }, principal);
    },
  };
});

const RESUMO_SINCRONIZADO: ResumoFilaDesktop = {
  pendentes: 0,
  sincronizando: 0,
  conflitos: 0,
  erros: 0,
  estadoGeral: 'sincronizado',
};

beforeAll(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
});

function renderizar(elemento: React.ReactElement): ReactTestRenderer {
  let r!: ReactTestRenderer;
  act(() => {
    r = create(elemento);
  });
  return r;
}

async function drenarMicrotasks(): Promise<void> {
  await act(async () => {
    await Promise.resolve();
    await Promise.resolve();
    await Promise.resolve();
  });
}

describe('desktop/ProvedorDesktop', () => {
  const globalObj = globalThis as Record<string, unknown>;
  const originalDocument = globalObj.document;
  const originalWindow = globalObj.window;
  const originalNavigator = globalObj.navigator;
  const originalHTMLElement = globalObj.HTMLElement;
  const originalPlatformOS = Platform.OS;

  let ouvintesTeclado: ((e: unknown) => void)[] = [];
  let ouvintesWindow: Record<string, (() => void)[]> = {};
  let classesDocumento: Set<string>;

  beforeEach(() => {
    mockEhDesktop = false;
    mockPathname = '/treinador/alunos';
    mockRouterPush.mockClear();
    mockRenderPainelAtalhos.mockClear();
    mockRenderSobreDiagnostico.mockClear();
    ultimoPropsSobre = null;
    ultimoPropsSplit = null;
    mockRenderPainelConflitos.mockClear();
    mockRenderVisualizacaoDividida.mockClear();
    mockInvocarComando.mockReset();
    mockInvocarComando.mockImplementation(async (comando: string) => {
      if (comando === 'banco_fila_resumo') {
        return RESUMO_SINCRONIZADO;
      }
      if (comando === 'banco_fila_listar') {
        return [];
      }
      return undefined;
    });
    mockOuvintesEventoDesktop.clear();
    ouvintesTeclado = [];
    ouvintesWindow = {};
    classesDocumento = new Set<string>();

    Platform.OS = 'web';
    globalObj.__OVT_LAZY_LOADERS_TEST__ = {
      PainelDeAtalhos: async () => ({
        default: require('./PainelDeAtalhos').PainelDeAtalhos,
      }),
      TelaSobreEDiagnostico: async () => ({
        default: require('./TelaSobreEDiagnostico').TelaSobreEDiagnostico,
      }),
      PainelConflitosSync: async () => ({
        default: require('./PainelConflitosSync').PainelConflitosSync,
      }),
      VisualizacaoDivididaDesktop: async () => ({
        default: require('./VisualizacaoDivididaDesktop').VisualizacaoDivididaDesktop,
      }),
    };
    globalObj.navigator = { onLine: true };
    globalObj.HTMLElement = class HTMLElementMock {};
    globalObj.document = {
      hidden: false,
      documentElement: {
        classList: {
          add: jest.fn((c: string) => {
            classesDocumento.add(c);
          }),
          remove: jest.fn((c: string) => {
            classesDocumento.delete(c);
          }),
          contains: (c: string) => classesDocumento.has(c),
        },
      },
      addEventListener: jest.fn((tipo: string, fn: (e: unknown) => void) => {
        if (tipo === 'keydown') ouvintesTeclado.push(fn);
      }),
      removeEventListener: jest.fn((tipo: string, fn: (e: unknown) => void) => {
        if (tipo === 'keydown') {
          ouvintesTeclado = ouvintesTeclado.filter((f) => f !== fn);
        }
      }),
    };
    globalObj.window = {
      print: jest.fn(),
      addEventListener: jest.fn((tipo: string, fn: () => void) => {
        ouvintesWindow[tipo] = [...(ouvintesWindow[tipo] ?? []), fn];
      }),
      removeEventListener: jest.fn((tipo: string, fn: () => void) => {
        ouvintesWindow[tipo] = (ouvintesWindow[tipo] ?? []).filter((f) => f !== fn);
      }),
    };
  });

  afterEach(() => {
    delete globalObj.__OVT_LAZY_LOADERS_TEST__;
    Platform.OS = originalPlatformOS;
    globalObj.document = originalDocument;
    globalObj.window = originalWindow;
    globalObj.navigator = originalNavigator;
    globalObj.HTMLElement = originalHTMLElement;
  });

  function dispararTecla(evento: {
    key: string;
    ctrlKey?: boolean;
    metaKey?: boolean;
    shiftKey?: boolean;
    altKey?: boolean;
  }) {
    const preventDefault = jest.fn();
    const stopPropagation = jest.fn();
    const bruto = {
      ...evento,
      target: null,
      preventDefault,
      stopPropagation,
    };
    act(() => {
      for (const ouvinte of [...ouvintesTeclado]) {
        ouvinte(bruto);
      }
    });
    return { preventDefault, stopPropagation };
  }

  it('fora do desktop retorna apenas children sem barra superior nem wrapper extra', () => {
    mockEhDesktop = false;
    const r = renderizar(
      <ProvedorDesktop>
        <Text testID="conteudo-filho">Conteúdo principal</Text>
      </ProvedorDesktop>,
    );

    expect(r.root.findAllByProps({ testID: 'conteudo-filho' }).length).toBeGreaterThan(0);
    expect(r.root.findAllByProps({ testID: 'provedor-desktop' })).toHaveLength(0);
    expect(r.root.findAllByProps({ testID: 'barra-superior-desktop' })).toHaveLength(0);
    expect(ouvintesTeclado).toHaveLength(0);
  });

  it('no desktop renderiza BarraSuperiorDesktop, responde a Ctrl+/ abrindo PainelDeAtalhos e Ctrl+T abre nova aba', async () => {
    mockEhDesktop = true;
    const r = renderizar(
      <ProvedorDesktop>
        <Text testID="conteudo-filho">Painel</Text>
      </ProvedorDesktop>,
    );
    await drenarMicrotasks();

    expect(r.root.findAllByProps({ testID: 'barra-superior-desktop' }).length).toBeGreaterThan(0);
    expect(r.root.findAllByProps({ testID: 'modal-painel-atalhos' })).toHaveLength(0);

    const { preventDefault } = dispararTecla({ key: '/', ctrlKey: true });
    await drenarMicrotasks();
    expect(preventDefault).toHaveBeenCalled();
    expect(r.root.findAllByProps({ testID: 'modal-painel-atalhos' }).length).toBeGreaterThan(0);

    // Ctrl+T abre nova aba
    dispararTecla({ key: 't', ctrlKey: true });
    expect(mockRouterPush).toHaveBeenCalledWith('/treinador');
  });

  it('com alteração não salva, trocar de aba ou navegar espera a confirmação da saída', async () => {
    mockEhDesktop = true;
    renderizar(
      <ProvedorDesktop>
        <Text>Painel</Text>
      </ProvedorDesktop>,
    );
    await drenarMicrotasks();
    const soltar = mockGuarda.registrar('formulario');
    mockRouterPush.mockClear();

    // A aba que já está na frente não sai da tela.
    act(() => void dispararTecla({ key: '1', ctrlKey: true }));
    expect(mockPedirSaida).not.toHaveBeenCalled();

    act(() => void dispararTecla({ key: 't', ctrlKey: true }));
    act(() => void dispararTecla({ key: '2', altKey: true }));
    expect(mockPedirSaida).toHaveBeenCalledTimes(2);
    expect(mockRouterPush).not.toHaveBeenCalled();

    act(() => mockPedirSaida.mock.calls[0][0]());
    expect(mockRouterPush).toHaveBeenCalledWith('/treinador');
    soltar();
  });

  type Barra = import('./BarraSuperiorDesktop').BarraSuperiorDesktopProps;
  const barra = (r: ReactTestRenderer): Barra =>
    r.root.findByType(require('./BarraSuperiorDesktop').BarraSuperiorDesktop).props as Barra;

  async function abrirNoDesktop(): Promise<ReactTestRenderer> {
    mockEhDesktop = true;
    mockPedirSaida.mockClear();
    const r = renderizar(
      <ProvedorDesktop>
        <Text>Painel</Text>
      </ProvedorDesktop>,
    );
    await drenarMicrotasks();
    return r;
  }

  it('"Sair do Overtraining" com alteração não salva só nesta janela pergunta antes de fechar', async () => {
    const r = await abrirNoDesktop();
    const soltar = mockGuarda.registrar('formulario');
    mockInvocarComando.mockImplementation(async (comando: string) => (comando === 'sistema_encerrar_app' ? ['Overtraining'] : undefined));
    await act(async () => barra(r).aoSair());
    // Antes de oferecer o descarte, a janela confere o que há além da guarda (espera os campos assentarem).
    await act(() => new Promise<void>((pronto) => setTimeout(pronto, 150)));
    expect(mockPedirSaida).toHaveBeenCalledTimes(1);
    await act(async () => mockPedirSaida.mock.calls[0][0]());
    expect(mockInvocarComando.mock.calls.filter(([c]) => c === 'sistema_encerrar_app')).toHaveLength(2);
    soltar();
  });

  it('aba recebida de outra janela não desmonta a tela com alteração: espera em segundo plano', async () => {
    const r = await abrirNoDesktop();
    const soltar = mockGuarda.registrar('formulario');
    const ativa = barra(r).abaAtivaId;
    mockRouterPush.mockClear();
    act(() => {
      for (const ouvinte of mockOuvintesEventoDesktop.get('overtraining:aba-recebida') ?? []) {
        ouvinte({ abaJson: JSON.stringify({ rota: '/treinador/agenda' }) });
      }
    });
    expect(mockPedirSaida).toHaveBeenCalledTimes(1);
    expect(mockRouterPush).not.toHaveBeenCalled();
    expect(barra(r).abas.map((a) => a.rota)).toEqual(['/treinador/alunos', '/treinador/agenda']);
    expect(barra(r).abaAtivaId).toBe(ativa);

    act(() => mockPedirSaida.mock.calls[0][0]());
    expect(mockRouterPush).toHaveBeenCalledWith('/treinador/agenda');
    expect(barra(r).abaAtivaId).not.toBe(ativa);
    soltar();
  });

  it('"Fechar outras abas" numa aba de trás pergunta e navega até ela', async () => {
    const r = await abrirNoDesktop();
    const primeira = barra(r).abaAtivaId;
    act(() => barra(r).aoAbrirNovaAba());
    const soltar = mockGuarda.registrar('formulario');
    mockRouterPush.mockClear();

    const liberar = jest.spyOn(cacheImagensDesktop, 'limparPorAba');
    act(() => barra(r).aoFecharOutrasAbas(primeira));
    expect(mockPedirSaida).toHaveBeenCalledTimes(1);
    expect(barra(r).abas).toHaveLength(2);
    // "Continuar editando": a aba que ficaria não perde nada antes da resposta.
    expect(liberar).not.toHaveBeenCalled();

    act(() => mockPedirSaida.mock.calls[0][0]());
    expect(barra(r).abas).toHaveLength(1);
    expect(barra(r).abaAtivaId).toBe(primeira);
    expect(mockRouterPush).toHaveBeenCalledWith('/treinador/alunos');
    liberar.mockRestore();
    soltar();
  });

  it('executa atalhos de navegação Alt+1..Alt+5, nova janela (Ctrl+Shift+N) e fechar janela (Ctrl+W)', async () => {
    mockEhDesktop = true;
    mockPathname = '/treinador/alunos/42';
    renderizar(
      <ProvedorDesktop>
        <Text>Treinador</Text>
      </ProvedorDesktop>,
    );
    await drenarMicrotasks();

    dispararTecla({ key: '1', altKey: true });
    dispararTecla({ key: '2', altKey: true });
    dispararTecla({ key: '3', altKey: true });
    dispararTecla({ key: '4', altKey: true });
    dispararTecla({ key: '5', altKey: true });

    expect(mockRouterPush).toHaveBeenNthCalledWith(1, '/treinador');
    expect(mockRouterPush).toHaveBeenNthCalledWith(2, '/treinador/alunos');
    expect(mockRouterPush).toHaveBeenNthCalledWith(3, '/treinador/agenda');
    expect(mockRouterPush).toHaveBeenNthCalledWith(4, '/treinador/biblioteca');
    expect(mockRouterPush).toHaveBeenNthCalledWith(5, '/treinador/financeiro');

    dispararTecla({ key: 'N', ctrlKey: true, shiftKey: true });
    expect(mockInvocarComando).toHaveBeenCalledWith(
      'abrir_janela_auxiliar',
      expect.objectContaining({
        rota: '/treinador/alunos/42',
        titulo: 'Overtraining — Alunos',
        tipo: 'auxiliar',
      }),
    );

    dispararTecla({ key: 'w', ctrlKey: true });
    // Antes de fechar, a auxiliar confere o que falta salvar (duas esperas em série): prazo fixo falhava na CI carregada.
    for (let i = 0; i < 80 && !mockInvocarComando.mock.calls.some(([c]) => c === 'fechar_janela_atual'); i++) {
      await act(() => new Promise<void>((r) => setTimeout(r, 50)));
    }
    expect(mockInvocarComando).toHaveBeenCalledWith('fechar_janela_atual');
  });

  it('com papel="aluno" navega com Alt+1..Alt+5 para as rotas principais do aluno e abre nova janela em /aluno', async () => {
    mockEhDesktop = true;
    mockPathname = '/aluno/treino';
    renderizar(
      <ProvedorDesktop papel="aluno">
        <Text>Área do aluno</Text>
      </ProvedorDesktop>,
    );
    await drenarMicrotasks();

    dispararTecla({ key: '1', altKey: true });
    dispararTecla({ key: '2', altKey: true });
    dispararTecla({ key: '3', altKey: true });
    dispararTecla({ key: '4', altKey: true });
    dispararTecla({ key: '5', altKey: true });

    expect(mockRouterPush).toHaveBeenNthCalledWith(1, '/aluno');
    expect(mockRouterPush).toHaveBeenNthCalledWith(2, '/aluno/treino');
    expect(mockRouterPush).toHaveBeenNthCalledWith(3, '/aluno/dieta');
    expect(mockRouterPush).toHaveBeenNthCalledWith(4, '/aluno/historico');
    expect(mockRouterPush).toHaveBeenNthCalledWith(5, '/aluno/conta');

    dispararTecla({ key: 'N', ctrlKey: true, shiftKey: true });
    expect(mockInvocarComando).toHaveBeenCalledWith(
      'abrir_janela_auxiliar',
      expect.objectContaining({
        rota: '/aluno/treino',
        titulo: 'Overtraining — Treino',
        tipo: 'auxiliar',
      }),
    );
  });

  it('ao recuperar conexão online com pendências NÃO muda para Sincronizado antes da confirmação 2xx do servidor', async () => {
    mockEhDesktop = true;

    const filaLocal: ItemFilaDesktop[] = [];
    let resolverRequisicaoServidor!: (valor: unknown) => void;
    const promessaServidor = new Promise((resolve) => {
      resolverRequisicaoServidor = resolve;
    });

    const resumoAtual = (): ResumoFilaDesktop => {
      const pendentes = filaLocal.filter((i) => i.estado === 'pendente').length;
      const sincronizando = filaLocal.filter((i) => i.estado === 'sincronizando').length;
      const conflitos = filaLocal.filter((i) => i.estado === 'conflito').length;
      const erros = filaLocal.filter((i) => i.estado === 'erro').length;
      return {
        pendentes,
        sincronizando,
        conflitos,
        erros,
        estadoGeral:
          conflitos > 0
            ? 'precisa_revisao'
            : sincronizando > 0
              ? 'sincronizando'
              : pendentes > 0 || erros > 0
                ? 'salvo_localmente'
                : 'sincronizado',
      };
    };

    const emitirSync = (payload: ResumoFilaDesktop | PayloadSyncEstadoDesktop) => {
      for (const cb of mockOuvintesEventoDesktop.get(EVENTO_SYNC_ESTADO_DESKTOP) ?? []) {
        cb(payload);
      }
    };

    mockInvocarComando.mockImplementation(async (comando: string, args?: Record<string, unknown>) => {
      if (comando === 'banco_fila_resumo') {
        return resumoAtual();
      }
      if (comando === 'banco_fila_listar') {
        return filaLocal.map((i) => ({ ...i }));
      }
      if (comando === 'banco_fila_atualizar_estado') {
        const id = String(args?.id ?? '');
        const novoEstado = String(args?.novoEstado ?? '');
        const idx = filaLocal.findIndex((i) => i.id === id);
        if (idx >= 0) {
          if (novoEstado === 'concluido') {
            filaLocal.splice(idx, 1);
          } else {
            filaLocal[idx] = { ...filaLocal[idx], estado: novoEstado as ItemFilaDesktop['estado'] };
          }
        }
        const r = resumoAtual();
        emitirSync(r);
        return r;
      }
      if (comando === 'sessao_requisicao_api') {
        return promessaServidor;
      }
      return undefined;
    });

    const r = renderizar(
      <ProvedorDesktop>
        <Text>Painel</Text>
      </ProvedorDesktop>,
    );
    await drenarMicrotasks();

    const textosDaBarra = () =>
      r.root
        .findAllByType(Text)
        .map((n) => n.props.children)
        .join(' ');

    expect(textosDaBarra()).toContain('Sincronizado');

    // Simula queda de rede e salvamento de item pendente offline
    globalObj.navigator = { onLine: false };
    filaLocal.push({
      id: 'fila-offline-1',
      chaveIdempotencia: 'idem-offline-1',
      metodo: 'PUT',
      caminhoApi: '/treinador/planos/plano-10',
      revisaoOriginal: 'rev-1',
      payloadJson: '{"ok":true}',
      estado: 'pendente',
      tentativas: 0,
      erroSanitizado: null,
      rascunhoId: 'rasc-10',
      criadoEm: 1_800_000_000,
      atualizadoEm: 1_800_000_000,
    });
    act(() => {
      for (const fn of ouvintesWindow.offline ?? []) fn();
      emitirSync(resumoAtual());
    });
    expect(textosDaBarra()).toContain('Salvo (1)');

    // Conexão retorna: NÃO pode saltar para Sincronizado antes da resposta 2xx do servidor!
    globalObj.navigator = { onLine: true };
    act(() => {
      for (const fn of ouvintesWindow.online ?? []) fn();
    });
    await drenarMicrotasks();

    expect(textosDaBarra()).not.toContain('Sincronizado');
    expect(textosDaBarra()).toContain('Sincronizando');

    // Agora o servidor confirma 200 OK
    resolverRequisicaoServidor({
      status: 200,
      ok: true,
      corpoJson: { ok: true },
      sessaoEncerrada: false,
      trocaDeUsuario: false,
    });
    await drenarMicrotasks();

    expect(textosDaBarra()).toContain('Sincronizado');
  });

  it('reage a ResumoFilaSync do Rust em desktop://sync-estado e abre PainelConflitosSync ao clicar no status', async () => {
    mockEhDesktop = true;
    const r = renderizar(
      <ProvedorDesktop>
        <Text>Painel</Text>
      </ProvedorDesktop>,
    );
    await drenarMicrotasks();

    const emitirSync = (payload: ResumoFilaDesktop) => {
      act(() => {
        for (const cb of mockOuvintesEventoDesktop.get(EVENTO_SYNC_ESTADO_DESKTOP) ?? []) {
          cb(payload);
        }
      });
    };

    const textosDaBarra = () =>
      r.root
        .findAllByType(Text)
        .map((n) => n.props.children)
        .join(' ');

    // Pendências locais clicáveis abrem o painel de conflitos/pendências
    emitirSync({
      pendentes: 2,
      sincronizando: 0,
      conflitos: 0,
      erros: 0,
      estadoGeral: 'salvo_localmente',
    });
    expect(textosDaBarra()).toContain('Salvo (2)');

    const botaoStatus = r.root.find(
      (n) => n.props.testID === 'barra-sync-pill' && typeof n.props.onPress === 'function',
    );
    act(() => {
      botaoStatus.props.onPress();
    });
    await drenarMicrotasks();
    expect(r.root.findAllByProps({ testID: 'modal-painel-conflitos' }).length).toBeGreaterThan(0);

    // Conflito exibe Revisão mesmo estando online
    emitirSync({
      pendentes: 0,
      sincronizando: 0,
      conflitos: 1,
      erros: 0,
      estadoGeral: 'precisa_revisao',
    });
    expect(textosDaBarra()).toContain('Revisão');
  });

  it('ativa e remove classe ovt-em-segundo-plano e reduz cacheImagensDesktop no evento overtraining:janela-visibilidade', async () => {
    mockEhDesktop = true;
    const spyReduzir = jest.spyOn(cacheImagensDesktop, 'reduzirParaSegundoPlano');

    renderizar(
      <ProvedorDesktop>
        <Text>Painel</Text>
      </ProvedorDesktop>,
    );
    await drenarMicrotasks();

    expect(classesDocumento.has(CLASSE_SEGUNDO_PLANO_DESKTOP)).toBe(false);

    // Janela vai para segundo plano / bandeja
    act(() => {
      for (const cb of mockOuvintesEventoDesktop.get(EVENTO_JANELA_VISIBILIDADE) ?? []) {
        cb({ visivel: false });
      }
    });

    expect(classesDocumento.has(CLASSE_SEGUNDO_PLANO_DESKTOP)).toBe(true);
    expect(spyReduzir).toHaveBeenCalledTimes(1);

    // Janela retorna ao foco
    act(() => {
      for (const cb of mockOuvintesEventoDesktop.get(EVENTO_JANELA_VISIBILIDADE) ?? []) {
        cb({ visivel: true });
      }
    });
    await drenarMicrotasks();

    expect(classesDocumento.has(CLASSE_SEGUNDO_PLANO_DESKTOP)).toBe(false);
    spyReduzir.mockRestore();
  });

  it('não monta modais pesados nem VisualizacaoDivididaDesktop no boot (lazy mounting real)', async () => {
    mockEhDesktop = true;
    const r = renderizar(
      <ProvedorDesktop>
        <Text testID="conteudo-principal">Conteúdo</Text>
      </ProvedorDesktop>,
    );
    await drenarMicrotasks();

    // No boot sem modais nem divisão ativa, nenhum componente lazy deve ter sido montado.
    expect(r.root.findAllByProps({ testID: 'conteudo-principal' }).length).toBeGreaterThan(0);
    expect(mockRenderPainelAtalhos).not.toHaveBeenCalled();
    expect(mockRenderSobreDiagnostico).not.toHaveBeenCalled();
    expect(mockRenderPainelConflitos).not.toHaveBeenCalled();
    expect(mockRenderVisualizacaoDividida).not.toHaveBeenCalled();

    // Ao abrir PainelDeAtalhos (Ctrl+/), somente ele é montado sob demanda.
    dispararTecla({ key: '/', ctrlKey: true });
    await drenarMicrotasks();
    expect(mockRenderPainelAtalhos).toHaveBeenCalledWith(true);
    expect(mockRenderSobreDiagnostico).not.toHaveBeenCalled();
    expect(mockRenderPainelConflitos).not.toHaveBeenCalled();
  });

  it('A5/A1/C5/M2: ouve eventos Tauri de atualização/diagnóstico, encerra app por sistema_encerrar_app, destroi banco ao ativar computador compartilhado e responde a Ctrl+P', async () => {
    mockEhDesktop = true;
    const r = renderizar(
      <ProvedorDesktop papel="aluno">
        <Text>Área do aluno</Text>
      </ProvedorDesktop>,
    );
    await drenarMicrotasks();

    // A5: evento overtraining:verificar-atualizacoes abre modal Sobre com gatilho > 0
    act(() => {
      for (const cb of mockOuvintesEventoDesktop.get(EVENTO_VERIFICAR_ATUALIZACOES_DESKTOP) ?? []) {
        cb(undefined);
      }
    });
    await drenarMicrotasks();
    expect(r.root.findAllByProps({ testID: 'modal-sobre-diagnostico' }).length).toBeGreaterThan(0);
    expect(ultimoPropsSobre?.verificarAtualizacaoGatilho).toBeGreaterThan(0);

    // A1: ao ativar computador compartilhado, fecha e destrói o banco SQLite
    await act(async () => {
      await ultimoPropsSobre?.aoAlterarComputadorCompartilhado?.(true);
    });
    expect(mockInvocarComando).toHaveBeenCalledWith('banco_fechar_conta', { limparArquivos: true });
    expect(esvaziarDeposito).toHaveBeenCalled();

    // A5: evento overtraining:abrir-diagnostico abre modal Sobre com gatilho 0
    act(() => {
      for (const cb of mockOuvintesEventoDesktop.get(EVENTO_ABRIR_DIAGNOSTICO_DESKTOP) ?? []) {
        cb(undefined);
      }
    });
    await drenarMicrotasks();
    expect(ultimoPropsSobre?.verificarAtualizacaoGatilho).toBe(0);

    // M2: Ctrl+P chama window.print()
    dispararTecla({ key: 'p', ctrlKey: true });
    expect((globalObj.window as { print: jest.Mock }).print).toHaveBeenCalledTimes(1);

    // C3: abrir visualização dividida passa papel="aluno" para VisualizacaoDivididaDesktop
    const btnSplit = r.root.find(
      (n) => n.props.testID === 'barra-split-view' && typeof n.props.onPress === 'function',
    );
    act(() => {
      btnSplit.props.onPress();
    });
    await drenarMicrotasks();
    expect(ultimoPropsSplit?.papel).toBe('aluno');

    // C5: menu ⋮ -> "Sair do Overtraining" invoca sistema_encerrar_app
    const btnMenu = r.root.find(
      (n) => n.props.testID === 'barra-menu-opcoes' && typeof n.props.onPress === 'function',
    );
    act(() => {
      btnMenu.props.onPress({ stopPropagation: jest.fn() });
    });
    const itemSair = r.root.find(
      (n) =>
        n.props.accessibilityRole === 'menuitem' &&
        n.findAllByType(Text).some((t) => t.props.children === 'Sair do Overtraining'),
    );
    act(() => {
      itemSair.props.onPress();
    });
    await drenarMicrotasks();
    expect(mockInvocarComando).toHaveBeenCalledWith('sistema_encerrar_app');
  });
});
