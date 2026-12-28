/* eslint-disable @typescript-eslint/no-require-imports */
import { Platform } from 'react-native';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';

import { BarraSuperiorDesktop, type BarraSuperiorDesktopProps } from '../BarraSuperiorDesktop';
import type { AbaDesktop } from '../gerenciadorDeAbas';

const mockInvocarComando = jest.fn();

jest.mock('../../plataforma/ponteDesktop', () => ({
  invocarComandoDesktop: (...args: unknown[]) => mockInvocarComando(...args),
}));

jest.mock('lucide-react-native', () => new Proxy({}, { get: () => () => null }));

jest.mock('../../ui/Texto', () => {
  const React = require('react');
  const { Text: RNText } = require('react-native');
  return {
    Texto: ({ children, ...props }: { children?: React.ReactNode }) =>
      React.createElement(RNText, props, children),
  };
});

jest.mock('../../tema/TemaProvider', () => ({
  useTema: () => ({
    cores: require('../../tema/tokens').ESCURO,
    bordas: { bloco: 1, item: 1 },
    fatorTexto: 1,
  }),
}));

beforeAll(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
});

async function renderizar(elemento: React.ReactElement): Promise<ReactTestRenderer> {
  let r!: ReactTestRenderer;
  await act(async () => {
    r = create(elemento);
    await Promise.resolve();
  });
  return r;
}

const ABAS_EXEMPLO: AbaDesktop[] = [
  {
    id: 'aba-1',
    titulo: 'Início',
    rota: '/treinador',
    icone: 'inicio',
    fixada: false,
    alteracoesNaoSalvas: false,
    historico: ['/treinador'],
    indiceHistorico: 0,
    scrollY: 0,
    ultimoAcessoEm: 1_700_000_000_000,
    hibernada: false,
  },
  {
    id: 'aba-2',
    titulo: 'Alunos',
    rota: '/treinador/alunos',
    icone: 'alunos',
    fixada: false,
    alteracoesNaoSalvas: false,
    historico: ['/treinador/alunos'],
    indiceHistorico: 0,
    scrollY: 0,
    ultimoAcessoEm: 1_700_000_000_001,
    hibernada: false,
  },
];

function criarProps(sobrepor?: Partial<BarraSuperiorDesktopProps>): BarraSuperiorDesktopProps {
  return {
    abas: ABAS_EXEMPLO,
    abaAtivaId: 'aba-1',
    podeVoltar: false,
    podeAvancar: false,
    estadoSync: 'sincronizado',
    pendencias: 0,
    divisaoAtiva: false,
    zoomPercentual: 100,
    aoSelecionarAba: jest.fn(),
    aoAbrirNovaAba: jest.fn(),
    aoFecharAba: jest.fn(),
    aoDuplicarAba: jest.fn(),
    aoAlternarFixarAba: jest.fn(),
    aoAbrirAbaLadoALado: jest.fn(),
    aoDestacarAba: jest.fn(),
    aoTransferirAba: jest.fn(),
    aoFecharOutrasAbas: jest.fn(),
    aoFecharAbasADireita: jest.fn(),
    aoReordenarAbas: jest.fn(),
    aoVoltar: jest.fn(),
    aoAvancar: jest.fn(),
    aoAbrirConflitos: jest.fn(),
    aoAlternarDivisao: jest.fn(),
    aoAbrirBuscaGlobal: jest.fn(),
    aoAbrirNovaJanela: jest.fn(),
    aoAbrirAtalhos: jest.fn(),
    aoMudarZoom: jest.fn(),
    aoAlternarTelaCheia: jest.fn(),
    aoAbrirSobre: jest.fn(),
    aoSair: jest.fn(),
    aoFecharJanela: jest.fn(),
    ...sobrepor,
  };
}

describe('desktop/BarraSuperiorDesktop — clique vs arraste de abas', () => {
  const globalObj = globalThis as Record<string, unknown>;
  const originalWindow = globalObj.window;
  const originalDocument = globalObj.document;
  const originalPlatformOS = Platform.OS;

  let ouvintesWindow: Record<string, ((ev: unknown) => void)[]>;

  beforeEach(() => {
    mockInvocarComando.mockReset();
    mockInvocarComando.mockResolvedValue([]);
    Platform.OS = 'web';

    ouvintesWindow = {};
    globalObj.window = {
      innerWidth: 1280,
      addEventListener: jest.fn((tipo: string, fn: (ev: unknown) => void) => {
        if (!ouvintesWindow[tipo]) ouvintesWindow[tipo] = [];
        ouvintesWindow[tipo].push(fn);
      }),
      removeEventListener: jest.fn((tipo: string, fn: (ev: unknown) => void) => {
        if (!ouvintesWindow[tipo]) return;
        ouvintesWindow[tipo] = ouvintesWindow[tipo].filter((f) => f !== fn);
      }),
      getSelection: jest.fn(() => ({ removeAllRanges: jest.fn() })),
    };
    globalObj.document = {
      body: { style: { userSelect: '', cursor: '' } },
      addEventListener: jest.fn(),
      removeEventListener: jest.fn(),
    };
  });

  afterEach(() => {
    Platform.OS = originalPlatformOS;
    globalObj.window = originalWindow;
    globalObj.document = originalDocument;
  });

  function dispararEventoWindow(tipo: string, evento: Record<string, unknown>) {
    for (const fn of [...(ouvintesWindow[tipo] ?? [])]) {
      fn(evento);
    }
  }

  it('NÃO chama setPointerCapture em clique simples (sem arraste > 6px) e dispara aoSelecionarAba normalmente', async () => {
    const props = criarProps();
    const r = await renderizar(<BarraSuperiorDesktop {...props} />);

    const abaView = r.root.find(
      (n) => n.props.testID === 'aba-desktop-aba-2' && typeof n.props.onPointerDown === 'function',
    );
    const setPointerCapture = jest.fn();
    const releasePointerCapture = jest.fn();

    act(() => {
      abaView.props.onPointerDown({
        button: 0,
        pointerId: 7,
        clientX: 200,
        clientY: 20,
        currentTarget: { setPointerCapture, releasePointerCapture },
      });
    });

    // Não deve capturar ponteiro no pointerdown inicial
    expect(setPointerCapture).not.toHaveBeenCalled();

    // Movimento pequeno (<= 6px) não inicia arraste nem captura ponteiro
    act(() => {
      dispararEventoWindow('pointermove', {
        clientX: 204,
        clientY: 22,
        screenX: 204,
        screenY: 22,
        buttons: 1,
        preventDefault: jest.fn(),
      });
    });
    expect(setPointerCapture).not.toHaveBeenCalled();

    // Solta o ponteiro e dispara o clique na aba
    await act(async () => {
      dispararEventoWindow('pointerup', {
        clientX: 204,
        clientY: 22,
        screenX: 204,
        screenY: 22,
      });
      await Promise.resolve();
    });

    expect(setPointerCapture).not.toHaveBeenCalled();
    expect(releasePointerCapture).not.toHaveBeenCalled();

    const pressableAba = abaView.find(
      (n) => n.props.accessibilityRole === 'tab' && typeof n.props.onPress === 'function',
    );
    act(() => {
      pressableAba.props.onPress();
    });
    expect(props.aoSelecionarAba).toHaveBeenCalledWith('aba-2');
  });

  it('chama setPointerCapture apenas após ultrapassar 6px de arraste e libera no pointerup', async () => {
    const props = criarProps();
    const r = await renderizar(<BarraSuperiorDesktop {...props} />);

    const abaView = r.root.find(
      (n) => n.props.testID === 'aba-desktop-aba-1' && typeof n.props.onPointerDown === 'function',
    );
    const setPointerCapture = jest.fn();
    const releasePointerCapture = jest.fn();

    act(() => {
      abaView.props.onPointerDown({
        button: 0,
        pointerId: 11,
        clientX: 100,
        clientY: 20,
        currentTarget: { setPointerCapture, releasePointerCapture },
      });
    });

    expect(setPointerCapture).not.toHaveBeenCalled();

    // Ultrapassa o limiar de 6px
    act(() => {
      dispararEventoWindow('pointermove', {
        clientX: 120,
        clientY: 20,
        screenX: 120,
        screenY: 20,
        buttons: 1,
        preventDefault: jest.fn(),
      });
    });

    expect(setPointerCapture).toHaveBeenCalledTimes(1);
    expect(setPointerCapture).toHaveBeenCalledWith(11);

    await act(async () => {
      dispararEventoWindow('pointerup', {
        clientX: 120,
        clientY: 20,
        screenX: 120,
        screenY: 20,
      });
      await Promise.resolve();
    });

    expect(releasePointerCapture).toHaveBeenCalledTimes(1);
    expect(releasePointerCapture).toHaveBeenCalledWith(11);
  });

  it('botão fechar da aba para propagação no pointerdown e dispara aoFecharAba no clique', async () => {
    const props = criarProps();
    const r = await renderizar(<BarraSuperiorDesktop {...props} />);

    const botaoFechar = r.root.find(
      (n) => n.props.testID === 'aba-fechar-aba-2' && typeof n.props.onPress === 'function',
    );
    const stopPropagation = jest.fn();

    expect(typeof botaoFechar.props.onPointerDown).toBe('function');
    act(() => {
      botaoFechar.props.onPointerDown({ stopPropagation });
    });
    expect(stopPropagation).toHaveBeenCalledTimes(1);

    act(() => {
      botaoFechar.props.onPress();
    });
    expect(props.aoFecharAba).toHaveBeenCalledWith('aba-2');
  });
});
