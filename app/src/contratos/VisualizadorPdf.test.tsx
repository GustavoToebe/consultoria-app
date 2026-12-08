/* eslint-disable @typescript-eslint/no-require-imports */
import { Image, Platform, Text } from 'react-native';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';

import { VisualizadorPdf } from './VisualizadorPdf';

jest.mock('lucide-react-native', () => new Proxy({}, { get: () => () => null }));
jest.mock('../ui/Texto', () => ({
  Texto: ({ children, style, cor }: { children?: unknown; style?: unknown; cor?: string }) =>
    require('react').createElement(require('react-native').Text, { style, cor }, children),
}));
jest.mock('../ui/Esqueleto', () => ({
  Esqueleto: ({ texto }: { texto?: string }) =>
    require('react').createElement(require('react-native').Text, { testID: 'esqueleto' }, texto ?? 'carregando'),
}));
jest.mock('../ui/Botao', () => ({
  Botao: ({ rotulo, aoTocar }: { rotulo: string; aoTocar: () => void }) =>
    require('react').createElement(
      require('react-native').Pressable,
      { accessibilityRole: 'button', accessibilityLabel: rotulo, onPress: aoTocar },
      require('react').createElement(require('react-native').Text, null, rotulo),
    ),
}));
jest.mock('../ui/IconeBotao', () => ({
  IconeBotao: ({ rotulo, aoTocar, desabilitado }: { rotulo: string; aoTocar: () => void; desabilitado?: boolean }) =>
    require('react').createElement(
      require('react-native').Pressable,
      { accessibilityRole: 'button', accessibilityLabel: rotulo, disabled: desabilitado, onPress: aoTocar },
      require('react').createElement(require('react-native').Text, null, rotulo),
    ),
}));
jest.mock('../tema/TemaProvider', () => ({
  useTema: () => ({ cores: require('../tema/tokens').ESCURO, modo: 'ESCURO', fatorTexto: 1 }),
}));

beforeAll(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
});

function blobFalso(): Blob {
  return {
    type: 'image/png',
    arrayBuffer: async () => new Uint8Array([137, 80, 78, 71]).buffer,
  } as unknown as Blob;
}

describe('VisualizadorPdf', () => {
  it('carrega todas as páginas, controla zoom e dispara aoBaixarPdf', async () => {
    const carregarPagina = jest.fn(async () => blobFalso());
    const aoBaixarPdf = jest.fn();

    let r!: ReactTestRenderer;
    await act(async () => {
      r = create(
        <VisualizadorPdf
          totalPaginas={2}
          carregarPagina={carregarPagina}
          aoBaixarPdf={aoBaixarPdf}
          titulo="Contrato assinado"
        />,
      );
      await Promise.resolve();
      await Promise.resolve();
    });

    expect(carregarPagina).toHaveBeenCalledTimes(2);
    expect(carregarPagina).toHaveBeenNthCalledWith(1, 1);
    expect(carregarPagina).toHaveBeenNthCalledWith(2, 2);

    const imagens = r.root.findAllByType(Image);
    expect(imagens).toHaveLength(2);
    expect(String(imagens[0].props.source.uri)).toContain('data:image/png;base64,');

    const aumentar = r.root.find((n) => n.props.accessibilityLabel === 'Aumentar zoom');
    act(() => {
      aumentar.props.onPress();
    });
    const textos = r.root.findAllByType(Text).map((n) => n.props.children);
    expect(textos).toContain('125%');
    expect(textos).toContain('2 páginas');

    const baixar = r.root.find((n) => n.props.accessibilityLabel === 'Baixar PDF');
    act(() => {
      baixar.props.onPress();
    });
    expect(aoBaixarPdf).toHaveBeenCalledTimes(1);
  });

  it('mostra erro e permite tentar novamente quando uma página falha', async () => {
    let falhar = true;
    const carregarPagina = jest.fn(async () => {
      if (falhar) throw new Error('falha');
      return blobFalso();
    });

    let r!: ReactTestRenderer;
    await act(async () => {
      r = create(<VisualizadorPdf totalPaginas={1} carregarPagina={carregarPagina} />);
      await Promise.resolve();
      await Promise.resolve();
    });

    const tentar = r.root.find((n) => n.props.accessibilityLabel === 'Tentar novamente');
    falhar = false;
    await act(async () => {
      tentar.props.onPress();
      await Promise.resolve();
      await Promise.resolve();
    });

    expect(carregarPagina).toHaveBeenCalledTimes(2);
    expect(r.root.findAllByType(Image)).toHaveLength(1);
  });

  it('na Web cria e revoga ObjectURL ao desmontar', async () => {
    const osOriginal = Platform.OS;
    const createOriginal = URL.createObjectURL;
    const revokeOriginal = URL.revokeObjectURL;
    Object.defineProperty(Platform, 'OS', { value: 'web', configurable: true });
    URL.createObjectURL = jest.fn(() => 'blob:pagina-1');
    URL.revokeObjectURL = jest.fn();

    try {
      let r!: ReactTestRenderer;
      await act(async () => {
        r = create(<VisualizadorPdf totalPaginas={1} carregarPagina={async () => blobFalso()} />);
        await Promise.resolve();
        await Promise.resolve();
      });

      expect(URL.createObjectURL).toHaveBeenCalledTimes(1);
      expect(r.root.findByType(Image).props.source).toEqual({ uri: 'blob:pagina-1' });

      act(() => {
        r.unmount();
      });
      expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:pagina-1');
    } finally {
      Object.defineProperty(Platform, 'OS', { value: osOriginal, configurable: true });
      URL.createObjectURL = createOriginal;
      URL.revokeObjectURL = revokeOriginal;
    }
  });
});
