/* eslint-disable @typescript-eslint/no-require-imports */
import { selosDaSerie } from './serieDoAluno';
import { SeloDoTipo } from './PartesDaSerie';
import { CONFIGURACAO_PADRAO } from '../dominio/metodologiaPadrao';
import { serie } from '../dominio/exemplosDeTreino.apoioTeste';

/** Modo daltônico (cores-e-acessibilidade-21-12): o selo do tipo ganha a letra e a forma; sem o modo, só o selo de sempre. */
jest.mock('lucide-react-native', () => new Proxy({}, { get: () => () => null }));
jest.mock('@rn-primitives/slot', () => jest.requireActual('./primitivosFalsos.apoioTeste').primitivosFalsos());
jest.mock('react-native-svg', () => {
  const { createElement } = require('react');
  const { Text, View } = require('react-native');
  const caixa = ({ children }: { children?: unknown }) => createElement(View, null, children);
  return { __esModule: true, default: caixa, Circle: () => null, Rect: () => null, Polygon: () => null, Text: ({ children }: { children?: unknown }) => createElement(Text, { testID: 'letra' }, children) };
});
let mockPreferencias: { corDasSeries: 'TIPO' | 'ACAO'; modoDaltonico: boolean; contraste: 'PADRAO' | 'ALTO' } = { corDasSeries: 'TIPO', modoDaltonico: false, contraste: 'PADRAO' };
jest.mock('../tema/TemaProvider', () => ({
  useTema: () => ({ cores: require('../tema/tokens').ESCURO, variante: 'escuro', identificacao: require('../tema/tokens').coresDeIdentificacao(require('../tema/tokens').ESCURO, 'escuro'), bordas: { bloco: 2, item: 2 }, fatorTexto: 1, preferencias: mockPreferencias }),
}));
jest.mock('./TipoDaSerieComExplicacao', () => ({ TipoDaSerieComExplicacao: () => null }));
jest.mock('./SeloComExplicacao', () => ({ SeloComExplicacao: () => null }));
jest.mock('../ui/Selo', () => ({
  Selo: (p: { texto: string }) => require('react').createElement(require('react-native').Text, { testID: 'selo' }, p.texto),
}));

const Renderer = require('react-test-renderer') as typeof import('react-test-renderer');

function letras(modoDaltonico: boolean) {
  mockPreferencias = { ...mockPreferencias, modoDaltonico };
  const tipo = selosDaSerie(serie('a', { tipo: 'WORKING' }), CONFIGURACAO_PADRAO, mockPreferencias).tipo!;
  let r!: import('react-test-renderer').ReactTestRenderer;
  Renderer.act(() => { r = Renderer.create(<SeloDoTipo tipo={tipo} />); });
  return { letras: r.root.findAll((n) => n.props.testID === 'letra' && typeof n.type === 'string').map((n) => n.props.children), selos: r.root.findAll((n) => n.props.testID === 'selo' && typeof n.type === 'string').length };
}

describe('marcador do tipo no selo', () => {
  it('modo daltônico: a letra do tipo aparece antes do selo', () => {
    expect(letras(true)).toEqual({ letras: ['W'], selos: 1 });
  });
  it('sem o modo daltônico, nada muda: só o selo', () => {
    expect(letras(false)).toEqual({ letras: [], selos: 1 });
  });
});
