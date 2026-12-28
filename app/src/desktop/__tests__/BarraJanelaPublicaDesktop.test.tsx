/* eslint-disable @typescript-eslint/no-require-imports */
import { Platform, Text } from 'react-native';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';

import {
  barraCompletaDesktopAtiva,
  registrarBarraCompletaDesktop,
} from '../barraJanelaDesktop';
import { BarraJanelaPublicaDesktop } from '../BarraJanelaPublicaDesktop';
import { ErrorBoundaryDesktop } from '../ErrorBoundaryDesktop';

let mockEhDesktop = false;
let mockModoTema: 'ESCURO' | 'CLARO' | null = 'ESCURO';
const mockInvocarComando = jest.fn();

jest.mock('../../plataforma/ambiente', () => ({
  ehDesktop: () => mockEhDesktop,
  sistemaDesktop: () => 'windows',
}));

jest.mock('../../plataforma/ponteDesktop', () => ({
  invocarComandoDesktop: (...args: unknown[]) => mockInvocarComando(...args),
}));

jest.mock('lucide-react-native', () => new Proxy({}, { get: () => () => null }));

jest.mock('../../tema/TemaProvider', () => ({
  useTemaOpcional: () => {
    if (!mockModoTema) return null;
    const { paletaDe } = require('../../tema/tokens');
    const paleta = paletaDe(mockModoTema);
    return {
      cores: paleta.cores,
      modo: paleta.modo,
    };
  },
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

describe('desktop/BarraJanelaPublicaDesktop', () => {
  const globalObj = globalThis as Record<string, unknown>;
  const originalWindow = globalObj.window;
  const originalPlatformOS = Platform.OS;
  const limpezasPendentes: (() => void)[] = [];

  beforeEach(() => {
    mockEhDesktop = false;
    mockModoTema = 'ESCURO';
    mockInvocarComando.mockReset();
    mockInvocarComando.mockResolvedValue({
      ambiente: 'producao',
      emDesenvolvimento: false,
    });
    Platform.OS = 'web';
    globalObj.window = {
      location: {
        search: '',
        reload: jest.fn(),
      },
    };
  });

  afterEach(() => {
    while (limpezasPendentes.length > 0) {
      limpezasPendentes.pop()?.();
    }
    Platform.OS = originalPlatformOS;
    globalObj.window = originalWindow;
  });

  it('na web comum (ehDesktop() === false), não renderiza', async () => {
    mockEhDesktop = false;
    const r = await renderizar(<BarraJanelaPublicaDesktop caminho="/entrar" />);
    expect(r.toJSON()).toBeNull();
  });

  it('no Desktop com rota /treinador e SEM ProvedorDesktop montado, renderiza barra com minimizar, maximizar e fechar', async () => {
    mockEhDesktop = true;
    mockInvocarComando.mockResolvedValueOnce({
      ambiente: 'homolog',
      emDesenvolvimento: true,
    });

    const r = await renderizar(<BarraJanelaPublicaDesktop caminho="/treinador" />);

    expect(r.root.findAllByProps({ testID: 'barra-janela-publica-desktop' }).length).toBeGreaterThan(0);
    expect(r.root.findAllByProps({ testID: 'barra-publica-homolog' }).length).toBeGreaterThan(0);

    const btnMinimizar = r.root.find(
      (n) => n.props.testID === 'barra-publica-minimizar' && typeof n.props.onPress === 'function',
    );
    const btnMaximizar = r.root.find(
      (n) => n.props.testID === 'barra-publica-maximizar' && typeof n.props.onPress === 'function',
    );
    const btnFechar = r.root.find(
      (n) => n.props.testID === 'barra-publica-fechar' && typeof n.props.onPress === 'function',
    );

    act(() => {
      btnMinimizar.props.onPress();
      btnMaximizar.props.onPress();
      btnFechar.props.onPress();
    });

    expect(mockInvocarComando).toHaveBeenCalledWith('janela_minimizar');
    expect(mockInvocarComando).toHaveBeenCalledWith('janela_alternar_maximizar');
    expect(mockInvocarComando).toHaveBeenCalledWith('janela_fechar');

    // Arraste e duplo clique na área de arraste
    const areaArraste = r.root.find(
      (n) => n.props.testID === 'barra-publica-arraste' && typeof n.props.onMouseDown === 'function',
    );
    act(() => {
      areaArraste.props.onMouseDown({ button: 0, detail: 1 });
      areaArraste.props.onDoubleClick();
    });

    expect(mockInvocarComando).toHaveBeenCalledWith('janela_iniciar_arraste');
    expect(mockInvocarComando).toHaveBeenCalledWith('janela_alternar_maximizar');
  });

  it('funciona também sem TemaProvider montado (ex.: antes de fontesOk) e em tema claro', async () => {
    mockEhDesktop = true;
    mockModoTema = null;

    const rSemTema = await renderizar(<BarraJanelaPublicaDesktop />);
    expect(rSemTema.root.findAllByProps({ testID: 'barra-janela-publica-desktop' }).length).toBeGreaterThan(0);

    mockModoTema = 'CLARO';
    const rClaro = await renderizar(<BarraJanelaPublicaDesktop caminho="/aluno" />);
    expect(rClaro.root.findAllByProps({ testID: 'barra-janela-publica-desktop' }).length).toBeGreaterThan(0);
  });

  it('some imediatamente quando registrarBarraCompletaDesktop() está ativo e reaparece ao desmontar (com contagem de referências)', async () => {
    mockEhDesktop = true;
    const r = await renderizar(<BarraJanelaPublicaDesktop caminho="/treinador/alunos" />);

    expect(barraCompletaDesktopAtiva()).toBe(false);
    expect(r.root.findAllByProps({ testID: 'barra-janela-publica-desktop' }).length).toBeGreaterThan(0);

    // Simula ProvedorDesktop montando BarraSuperiorDesktop
    let desregistrar1!: () => void;
    act(() => {
      desregistrar1 = registrarBarraCompletaDesktop();
      limpezasPendentes.push(desregistrar1);
    });

    expect(barraCompletaDesktopAtiva()).toBe(true);
    expect(r.root.findAllByProps({ testID: 'barra-janela-publica-desktop' })).toHaveLength(0);

    // Segundo registro simultâneo (transição de layout)
    let desregistrar2!: () => void;
    act(() => {
      desregistrar2 = registrarBarraCompletaDesktop();
      limpezasPendentes.push(desregistrar2);
    });

    // Desmonta o primeiro: ainda há um ativo, não pode piscar
    act(() => {
      desregistrar1();
    });
    expect(barraCompletaDesktopAtiva()).toBe(true);
    expect(r.root.findAllByProps({ testID: 'barra-janela-publica-desktop' })).toHaveLength(0);

    // Desmonta o segundo (ex.: logout ou erro): barra pública reaparece imediatamente
    await act(async () => {
      desregistrar2();
      await Promise.resolve();
    });
    expect(barraCompletaDesktopAtiva()).toBe(false);
    expect(r.root.findAllByProps({ testID: 'barra-janela-publica-desktop' }).length).toBeGreaterThan(0);
  });

  it('dentro de painel embutido (?ovt_painel=1), não renderiza', async () => {
    mockEhDesktop = true;
    globalObj.window = {
      location: {
        search: '?ovt_painel=1&ovt_rota=%2Ftreinador',
      },
    };

    const r = await renderizar(<BarraJanelaPublicaDesktop caminho="/treinador" />);
    expect(r.toJSON()).toBeNull();
  });

  it('ErrorBoundaryDesktop preserva BarraJanelaPublicaDesktop e oferece botão Recarregar aplicativo em caso de erro', async () => {
    mockEhDesktop = true;
    const spyErro = jest.spyOn(console, 'error').mockImplementation(() => undefined);

    function ComponenteQueQuebra(): React.ReactElement {
      throw new Error('Falha simulada de renderização');
    }

    const r = await renderizar(
      <ErrorBoundaryDesktop>
        <ComponenteQueQuebra />
      </ErrorBoundaryDesktop>,
    );

    expect(r.root.findAllByProps({ testID: 'error-boundary-desktop' }).length).toBeGreaterThan(0);
    expect(r.root.findAllByProps({ testID: 'barra-janela-publica-desktop' }).length).toBeGreaterThan(0);

    const textos = r.root.findAllByType(Text).map((n) => n.props.children).join(' ');
    expect(textos).toContain('Recarregar aplicativo');

    const btnRecarregar = r.root.find(
      (n) => n.props.testID === 'error-boundary-recarregar' && typeof n.props.onPress === 'function',
    );
    act(() => {
      btnRecarregar.props.onPress();
    });
    expect((globalObj.window as { location: { reload: jest.Mock } }).location.reload).toHaveBeenCalledTimes(1);

    spyErro.mockRestore();
  });
});
