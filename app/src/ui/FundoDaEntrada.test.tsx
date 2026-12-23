/* eslint-disable @typescript-eslint/no-require-imports */
import { DesenhoDoFundoDaEntrada, FundoDaEntrada } from './FundoDaEntrada';
import { VERMELHO_MARCA } from './MarcaDoProduto';

// Fora das festas (o relógio da máquina não decide o teste); os enfeites têm os deles no `AberturaDoApp.test.tsx` e no e2e.
jest.mock('./EnfeitesDaFesta', () => ({ useFestaDeHoje: () => null, EnfeitesDaFesta: () => null }));
jest.mock('../tema/TemaProvider', () => ({
  useTema: () => ({ cores: require('../tema/tokens').ESCURO, modo: 'ESCURO', fatorTexto: 1 }),
}));

const Renderer = require('react-test-renderer') as typeof import('react-test-renderer');
const React = require('react') as typeof import('react');

function montar(elemento: React.ReactElement) {
  let raiz!: import('react-test-renderer').ReactTestRenderer;
  Renderer.act(() => { raiz = Renderer.create(elemento); });
  return raiz;
}

/** Os retângulos arredondados dos cartões-fantasma (rx = 12) e a cor de cada um. */
const fantasmas = (raiz: import('react-test-renderer').ReactTestRenderer) =>
  raiz.root.findAll((x) => x.props.rx === 12 && typeof x.props.fill === 'string' && typeof x.props.width === 'number');

describe('DesenhoDoFundoDaEntrada', () => {
  it('em tela larga desenha os cartões-fantasma, o do meio no vermelho da marca', () => {
    const raiz = montar(<DesenhoDoFundoDaEntrada largura={1920} altura={1080} />);
    const todos = fantasmas(raiz);
    expect(todos.length).toBeGreaterThanOrEqual(6);
    expect(todos.filter((f) => f.props.fill === VERMELHO_MARCA).length).toBeGreaterThanOrEqual(2);
  });

  it('com a cor da consultoria, o destaque usa a cor dela', () => {
    const raiz = montar(<DesenhoDoFundoDaEntrada largura={1920} altura={1080} corDeDestaque="#1E88E5" />);
    const cores = new Set(fantasmas(raiz).map((f) => f.props.fill));
    expect(cores.has('#1E88E5')).toBe(true);
    expect(cores.has(VERMELHO_MARCA)).toBe(false);
  });

  it('não passa `focusable` para o SVG (na web virava aviso do React) e fica fora da acessibilidade', () => {
    const raiz = montar(<DesenhoDoFundoDaEntrada largura={800} altura={600} />);
    const svg = raiz.root.findByType(require('react-native-svg').default);
    expect(svg.props.focusable).toBeUndefined();
    expect(svg.props.accessible).toBe(false);
  });
});

describe('FundoDaEntrada', () => {
  it('não desenha antes de medir, desenha depois e não recebe toque', () => {
    const raiz = montar(<FundoDaEntrada />);
    const camada = raiz.root.find((x) => x.props.testID === 'fundo-da-entrada' && typeof x.props.onLayout === 'function');
    expect(fantasmas(raiz)).toHaveLength(0);
    Renderer.act(() => { camada.props.onLayout({ nativeEvent: { layout: { width: 1920, height: 1080, x: 0, y: 0 } } }); });
    expect(fantasmas(raiz).length).toBeGreaterThanOrEqual(6);
    const estilo = require('react-native').StyleSheet.flatten(camada.props.style);
    expect(estilo.pointerEvents).toBe('none');
    expect(camada.props.accessible).toBe(false);
  });
});
