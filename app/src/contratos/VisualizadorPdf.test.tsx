/* eslint-disable @typescript-eslint/no-require-imports */
import { Image, Platform, Text } from 'react-native';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';

import { MOTIVO_SEM_INTERNET, VisualizadorPdf } from './VisualizadorPdf';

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
  Botao: ({ rotulo, aoTocar, desabilitado, motivo }: { rotulo: string; aoTocar: () => void; desabilitado?: boolean; motivo?: string }) =>
    require('react').createElement(
      require('react-native').Pressable,
      { accessibilityRole: 'button', accessibilityLabel: rotulo, disabled: desabilitado, accessibilityHint: desabilitado ? motivo : undefined, onPress: aoTocar },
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

    const tentar = r.root.find((n) => n.props.accessibilityLabel === 'Tentar de novo');
    falhar = false;
    await act(async () => {
      tentar.props.onPress();
      await Promise.resolve();
      await Promise.resolve();
    });

    expect(carregarPagina).toHaveBeenCalledTimes(2);
    expect(r.root.findAllByType(Image)).toHaveLength(1);
  });

  it('pede as páginas em fila, nunca mais de 2 ao mesmo tempo', async () => {
    let emAndamento = 0;
    let maximo = 0;
    const pendentes: (() => void)[] = [];
    const carregarPagina = jest.fn(
      () =>
        new Promise<Blob>((resolver) => {
          emAndamento += 1;
          maximo = Math.max(maximo, emAndamento);
          pendentes.push(() => {
            emAndamento -= 1;
            resolver(blobFalso());
          });
        }),
    );

    let r!: ReactTestRenderer;
    await act(async () => {
      r = create(<VisualizadorPdf totalPaginas={5} carregarPagina={carregarPagina} />);
      await Promise.resolve();
    });
    expect(carregarPagina).toHaveBeenCalledTimes(2);

    for (let i = 0; i < 5; i += 1) {
      await act(async () => {
        pendentes.shift()?.();
        for (let j = 0; j < 6; j += 1) await Promise.resolve();
      });
    }

    expect(carregarPagina).toHaveBeenCalledTimes(5);
    expect(maximo).toBe(2);
    expect(r.root.findAllByType(Image)).toHaveLength(5);
  });

  it('re-render do pai com outra função não refaz as buscas', async () => {
    const primeira = jest.fn(async () => blobFalso());
    let r!: ReactTestRenderer;
    await act(async () => {
      r = create(<VisualizadorPdf totalPaginas={2} carregarPagina={primeira} />);
      for (let j = 0; j < 6; j += 1) await Promise.resolve();
    });
    expect(primeira).toHaveBeenCalledTimes(2);

    const segunda = jest.fn(async () => blobFalso());
    await act(async () => {
      r.update(<VisualizadorPdf totalPaginas={2} carregarPagina={() => segunda()} baixandoPdf />);
      await Promise.resolve();
    });
    await act(async () => {
      r.update(<VisualizadorPdf totalPaginas={2} carregarPagina={() => segunda()} />);
      await Promise.resolve();
    });

    expect(primeira).toHaveBeenCalledTimes(2);
    expect(segunda).not.toHaveBeenCalled();
    expect(r.root.findAllByType(Image)).toHaveLength(2);
  });

  it('503 repete com espera crescente e depois mostra "Tentar de novo" só na página que falhou', async () => {
    jest.useFakeTimers();
    try {
      const ocupado = () => Object.assign(new Error('ocupado'), { status: 503 });
      const carregarPagina = jest.fn(async (pagina: number) => {
        if (pagina === 1) throw ocupado();
        return blobFalso();
      });

      let r!: ReactTestRenderer;
      await act(async () => {
        r = create(<VisualizadorPdf totalPaginas={2} carregarPagina={carregarPagina} />);
        for (let j = 0; j < 6; j += 1) await Promise.resolve();
      });
      const chamadasDaPagina1 = () => carregarPagina.mock.calls.filter(([p]) => p === 1).length;
      expect(chamadasDaPagina1()).toBe(1);

      for (const ms of [1000, 2000, 3000]) {
        await act(async () => {
          jest.advanceTimersByTime(ms - 1);
          await Promise.resolve();
        });
        const antes = chamadasDaPagina1();
        await act(async () => {
          jest.advanceTimersByTime(1);
          for (let j = 0; j < 6; j += 1) await Promise.resolve();
        });
        expect(chamadasDaPagina1()).toBe(antes + 1);
      }
      await act(async () => {
        jest.advanceTimersByTime(10_000);
        for (let j = 0; j < 6; j += 1) await Promise.resolve();
      });

      expect(chamadasDaPagina1()).toBe(4);
      expect(r.root.findAll((n) => n.props.accessibilityLabel === 'Tentar de novo' && typeof n.type === 'string')).toHaveLength(1);
      // A página 2 carregou normalmente.
      expect(r.root.findAllByType(Image)).toHaveLength(1);
    } finally {
      jest.useRealTimers();
    }
  });

  it('erro que não é 503/429 não repete', async () => {
    const carregarPagina = jest.fn(async () => {
      throw Object.assign(new Error('não achou'), { status: 404 });
    });
    let r!: ReactTestRenderer;
    await act(async () => {
      r = create(<VisualizadorPdf totalPaginas={1} carregarPagina={carregarPagina} />);
      for (let j = 0; j < 6; j += 1) await Promise.resolve();
    });
    expect(carregarPagina).toHaveBeenCalledTimes(1);
    expect(r.root.findAll((n) => n.props.accessibilityLabel === 'Tentar de novo')).not.toHaveLength(0);
  });

  it('sem internet o "Baixar PDF" continua à vista, desabilitado e com o motivo', async () => {
    const aoBaixarPdf = jest.fn();
    let r!: ReactTestRenderer;
    await act(async () => {
      r = create(<VisualizadorPdf totalPaginas={1} carregarPagina={async () => blobFalso()} aoBaixarPdf={aoBaixarPdf} semInternet />);
      for (let j = 0; j < 6; j += 1) await Promise.resolve();
    });
    const baixar = r.root.find((n) => n.props.accessibilityLabel === 'Baixar PDF' && n.props.disabled !== undefined);
    expect(baixar.props.disabled).toBe(true);
    expect(baixar.props.accessibilityHint).toBe(MOTIVO_SEM_INTERNET);
  });

  it('quando nenhuma página carrega mostra um erro só, e "Tentar de novo" refaz todas', async () => {
    let falhar = true;
    const carregarPagina = jest.fn(async () => {
      if (falhar) throw new Error('falha');
      return blobFalso();
    });
    let r!: ReactTestRenderer;
    await act(async () => {
      r = create(<VisualizadorPdf totalPaginas={2} carregarPagina={carregarPagina} />);
      for (let j = 0; j < 8; j += 1) await Promise.resolve();
    });
    const botoesTentar = () => r.root.findAll((n) => n.props.accessibilityLabel === 'Tentar de novo' && typeof n.type === 'string');
    expect(botoesTentar()).toHaveLength(1);
    expect(JSON.stringify(r.toJSON())).toContain('Não foi possível mostrar o documento.');
    expect(JSON.stringify(r.toJSON())).not.toContain('Não foi possível carregar a página');

    falhar = false;
    await act(async () => {
      r.root.find((n) => n.props.accessibilityLabel === 'Tentar de novo' && typeof n.props.onPress === 'function').props.onPress();
      for (let j = 0; j < 8; j += 1) await Promise.resolve();
    });
    expect(carregarPagina).toHaveBeenCalledTimes(4);
    expect(r.root.findAllByType(Image)).toHaveLength(2);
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
