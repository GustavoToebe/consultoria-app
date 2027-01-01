import { act, create, type ReactTestInstance, type ReactTestRenderer } from 'react-test-renderer';
import { StyleSheet } from 'react-native';

import { AberturaDoApp } from './AberturaDoApp';
import { BARRAS, TEMPO, TEXTOS } from './medidas';
import { TelaDeCarregamento } from './TelaDeCarregamento';

let mockReduzido = false;
const mockReload = jest.fn();
jest.mock('./ganchos', () => ({
  useMovimentoReduzidoDaAbertura: () => mockReduzido,
  useRelogio: () => ({ get: () => 0, set: jest.fn() }),
}));
jest.mock('./armazenamento', () => ({ sortearSemRepetirGuardado: jest.fn(async () => 0) }));
// A festa e o modo são do teste, nunca do relógio nem do tema da máquina.
let mockVisual: ['ESCURO' | 'CLARO', 'natal' | 'ano-novo' | null, number] = ['ESCURO', null, 2027];
jest.mock('./visual', () => {
  const real = jest.requireActual('./visual');
  return { ...real, escolherVisual: async () => real.visualDe(...mockVisual) };
});
jest.mock('@react-native-async-storage/async-storage', () => ({ __esModule: true, default: { getItem: jest.fn(async () => null), setItem: jest.fn(async () => undefined), removeItem: jest.fn(async () => undefined) } }));
jest.mock('expo-updates', () => ({ reloadAsync: () => mockReload() }));
jest.mock('@react-native-community/netinfo', () => ({ __esModule: true, default: { addEventListener: () => () => undefined } }));
jest.mock('react-native-svg', () => {
  const { View } = jest.requireActual('react-native');
  const Peca = ({ children }: { children?: unknown }) => <View>{children as never}</View>;
  const nomes = ['Svg', 'Defs', 'Path', 'Rect', 'Stop', 'RadialGradient', 'LinearGradient', 'Circle', 'Ellipse', 'G', 'Polygon', 'Text'];
  return { __esModule: true, default: Peca, ...Object.fromEntries(nomes.map((n) => [n, Peca])) };
});

beforeAll(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
});
beforeEach(() => {
  mockReduzido = false;
  mockVisual = ['ESCURO', null, 2027];
  mockReload.mockReset();
});

const porTestID = (raiz: ReactTestInstance, id: string) => raiz.findAll((n) => n.props.testID === id && typeof n.type === 'string');
const textos = (raiz: ReactTestInstance) =>
  raiz.findAll((n) => String(n.type) === 'Text').flatMap((n) => (n.props.children == null ? [] : [String(n.props.children)]));

describe('AberturaDoApp', () => {
  it('o primeiro render é só a camada com as três barras da abertura nativa (126×24, espaço 17, raio 5)', () => {
    let tela!: ReactTestRenderer;
    // Sem `act` assíncrono: a leitura do sorteio ainda não voltou, então é o primeiro quadro.
    act(() => {
      tela = create(<AberturaDoApp pronto={false} aoTerminar={jest.fn()} />);
    });
    const [camada] = porTestID(tela.root, 'abertura-do-app');
    expect(camada).toBeDefined();
    const estiloDaCamada = StyleSheet.flatten(camada.props.style);
    expect(estiloDaCamada).toMatchObject({ position: 'absolute', backgroundColor: '#0A0A0A' });
    const barras = tela.root
      .findAll((n) => typeof n.type === 'string' && StyleSheet.flatten(n.props.style)?.height === BARRAS.altura)
      .map((n) => StyleSheet.flatten(n.props.style));
    expect(barras).toHaveLength(3);
    barras.forEach((b, i) => {
      expect(b).toMatchObject({ width: BARRAS.largura, height: BARRAS.altura, borderRadius: BARRAS.raio, top: i * (BARRAS.altura + BARRAS.espaco) });
    });
    expect(textos(tela.root)).toEqual([]);
    act(() => tela.unmount());
  });

  it('avisa o primeiro quadro só depois do layout e de dois quadros', () => {
    jest.useFakeTimers();
    try {
      const aoPrimeiroQuadro = jest.fn();
      let tela!: ReactTestRenderer;
      act(() => {
        tela = create(<AberturaDoApp pronto={false} aoTerminar={jest.fn()} aoPrimeiroQuadro={aoPrimeiroQuadro} />);
      });
      const [camada] = porTestID(tela.root, 'abertura-do-app');
      expect(aoPrimeiroQuadro).not.toHaveBeenCalled();
      act(() => camada.props.onLayout({ nativeEvent: { layout: { x: 0, y: 0, width: 390, height: 844 } } }));
      expect(aoPrimeiroQuadro).not.toHaveBeenCalled();
      act(() => jest.runAllTimers());
      expect(aoPrimeiroQuadro).toHaveBeenCalledTimes(1);
      act(() => camada.props.onLayout({ nativeEvent: { layout: { x: 0, y: 0, width: 390, height: 844 } } }));
      act(() => jest.runAllTimers());
      expect(aoPrimeiroQuadro).toHaveBeenCalledTimes(1);
      act(() => tela.unmount());
    } finally {
      jest.useRealTimers();
    }
  });

  it('com movimento reduzido não monta a cena animada: mostra o carregamento Base parado', async () => {
    mockReduzido = true;
    let tela!: ReactTestRenderer;
    await act(async () => {
      tela = create(<AberturaDoApp pronto={false} aoTerminar={jest.fn()} />);
    });
    expect(porTestID(tela.root, 'carregamento-base')).toHaveLength(1);
    expect(textos(tela.root)).toContain(TEXTOS.carregando);
    act(() => tela.unmount());
  });
});

describe('Natal, Ano Novo e modo claro', () => {
  const abrir = async () => {
    mockReduzido = true;
    let tela!: ReactTestRenderer;
    await act(async () => {
      tela = create(<AberturaDoApp pronto={false} aoTerminar={jest.fn()} />);
    });
    return tela;
  };

  it.each([['natal', 'Feliz Natal!'], ['ano-novo', 'Feliz 2027!']] as const)('%s: enfeites e saudação, nos dois modos', async (festa, saudacao) => {
    for (const modo of ['ESCURO', 'CLARO'] as const) {
      mockVisual = [modo, festa, 2027];
      const tela = await abrir();
      expect(porTestID(tela.root, `enfeites-${festa}`)).toHaveLength(1);
      expect(textos(tela.root)).toEqual(expect.arrayContaining([saudacao, TEXTOS.carregando]));
      act(() => tela.unmount());
    }
  });

  it('fora das festas não há enfeite nem saudação, e o claro pinta o fundo por cima do escuro da abertura nativa', async () => {
    mockVisual = ['CLARO', null, 2027];
    const tela = await abrir();
    expect(tela.root.findAll((n) => String(n.props.testID ?? '').startsWith('enfeites-'))).toHaveLength(0);
    expect(textos(tela.root)).not.toContain('Feliz Natal!');
    expect(StyleSheet.flatten(porTestID(tela.root, 'abertura-do-app')[0].props.style).backgroundColor).toBe('#0A0A0A');
    expect(tela.root.findAll((n) => typeof n.type === 'string' && StyleSheet.flatten(n.props.style)?.backgroundColor === '#F5F5F4').length).toBeGreaterThan(0);
    act(() => tela.unmount());
  });
});

describe('TelaDeCarregamento', () => {
  const montar = (props: Partial<Parameters<typeof TelaDeCarregamento>[0]> = {}) => {
    let tela!: ReactTestRenderer;
    act(() => {
      tela = create(<TelaDeCarregamento largura={390} altura={844} variacao="anilhas" relogio={null} inicio={Date.now()} {...props} />);
    });
    return tela;
  };

  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  it('passadas 8 s troca a variação pela mensagem de demora com "Tentar de novo"', () => {
    const tela = montar();
    expect(porTestID(tela.root, 'carregamento-anilhas')).toHaveLength(1);
    act(() => jest.advanceTimersByTime(TEMPO.demoraMs - 1));
    expect(textos(tela.root)).not.toContain(TEXTOS.demora);
    act(() => jest.advanceTimersByTime(1));
    expect(textos(tela.root)).toEqual(expect.arrayContaining([TEXTOS.demora, TEXTOS.demoraAjuda, TEXTOS.tentarDeNovo]));
    expect(porTestID(tela.root, 'carregamento-anilhas')).toHaveLength(0);
    const [botao] = porTestID(tela.root, 'carregamento-tentar-de-novo');
    expect(botao.props.accessibilityRole).toBe('button');
    act(() => tela.unmount());
  });

  it('conta as 8 s do início recebido, não da montagem', () => {
    const tela = montar({ inicio: Date.now() - TEMPO.demoraMs });
    expect(textos(tela.root)).toContain(TEXTOS.demora);
    act(() => tela.unmount());
  });

  it('sem conexão troca o título', () => {
    const tela = montar({ inicio: Date.now() - TEMPO.demoraMs, semConexao: true });
    expect(textos(tela.root)).toContain(TEXTOS.semConexao);
    expect(textos(tela.root)).not.toContain(TEXTOS.demora);
    act(() => tela.unmount());
  });

  it('"Tentar de novo" recarrega; se falhar, volta ao carregamento e espera mais 8 s', async () => {
    mockReload.mockRejectedValueOnce(new Error('sem expo-updates'));
    const tela = montar({ inicio: Date.now() - TEMPO.demoraMs });
    const [botao] = tela.root.findAll((n) => n.props.testID === 'carregamento-tentar-de-novo' && typeof n.props.onPress === 'function');
    await act(async () => {
      botao.props.onPress();
    });
    expect(mockReload).toHaveBeenCalled();
    expect(porTestID(tela.root, 'carregamento-anilhas')).toHaveLength(1);
    act(() => jest.advanceTimersByTime(TEMPO.demoraMs));
    expect(textos(tela.root)).toContain(TEXTOS.demora);
    act(() => tela.unmount());
  });

  it('Frases não mostra "Carregando…" (as frases fazem o papel)', () => {
    const tela = montar({ variacao: 'frases' });
    expect(textos(tela.root)).not.toContain(TEXTOS.carregando);
    expect(textos(tela.root)).toEqual(expect.arrayContaining([...TEXTOS.frases]));
    act(() => tela.unmount());
  });
});
