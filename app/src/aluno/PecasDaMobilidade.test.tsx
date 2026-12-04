/* eslint-disable @typescript-eslint/no-require-imports */
import { act, create, type ReactTestRenderer } from 'react-test-renderer';

import { StyleSheet } from 'react-native';

import { ESCURO } from '../tema/tokens';
import { CartaoDaSecaoDaMobilidade, CartaoDasOrientacoesDaMobilidade, LINHAS_DAS_ORIENTACOES } from './PecasDaMobilidade';

/**
 * Orientações da mobilidade (04/12): 3 linhas à vista e "Ver mais" só quando o texto passa disso. Quem decide são as duas
 * cópias de medida (inteira e cortada); o jest não mede, então o `onLayout` delas é chamado à mão.
 */
jest.mock('lucide-react-native', () =>
  new Proxy({}, { get: (_alvo, nome) => (nome === '__esModule' ? true : (props: object) => require('react').createElement('Icone', { nome, ...props })) }));
jest.mock('@rn-primitives/slot', () => jest.requireActual('./primitivosFalsos.apoioTeste').primitivosFalsos());
jest.mock('../ui/Texto', () => ({ Texto: (props: object) => require('react').createElement(require('react-native').Text, props) }));
jest.mock('../ui/Cartao', () => ({ Cartao: ({ children }: { children?: unknown }) => require('react').createElement(require('react-native').View, null, children) }));
jest.mock('../tema/TemaProvider', () => {
  const t = require('../tema/tokens');
  return { useTema: () => ({ cores: t.ESCURO, fatorTexto: 1 }) };
});

beforeAll(() => { (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true; });

const TEXTO = 'Faça antes do treino, sem pressa.';

function montar(texto: string | null = TEXTO) {
  let r!: ReactTestRenderer;
  act(() => { r = create(<CartaoDasOrientacoesDaMobilidade texto={texto} />); });
  return r;
}
const medir = (r: ReactTestRenderer, inteira: number, cortada: number) => act(() => {
  r.root.findByProps({ testID: 'orientacoes-medida-inteira' }).props.onLayout({ nativeEvent: { layout: { height: inteira } } });
  r.root.findByProps({ testID: 'orientacoes-medida-cortada' }).props.onLayout({ nativeEvent: { layout: { height: cortada } } });
});
const verMais = (r: ReactTestRenderer) => r.root.findAll((n) => n.props.accessibilityRole === 'button' && typeof n.props.onPress === 'function');
/** O texto que se lê (não as cópias de medida, que têm `testID`). */
const visivel = (r: ReactTestRenderer) => r.root.findAll((n) => n.props.children === TEXTO && !n.props.testID && typeof n.type !== 'string')[0];

it('sem texto (nulo ou em branco), nada aparece', () => {
  expect(montar(null).toJSON()).toBeNull();
  expect(montar('   ').toJSON()).toBeNull();
});

it('texto que cabe em 3 linhas: sem "Ver mais"', () => {
  const r = montar();
  medir(r, 66, 66);
  expect(verMais(r)).toHaveLength(0);
});

it('texto que passa de 3 linhas: nasce cortado, "Ver mais" abre e "Ver menos" fecha, com o estado anunciado', () => {
  const r = montar();
  expect(visivel(r).props.numberOfLines).toBe(LINHAS_DAS_ORIENTACOES);
  medir(r, 132, 66);
  const [botao] = verMais(r);
  expect(botao.props.accessibilityLabel).toBe('Ver mais das orientações');
  expect(botao.props.accessibilityState).toMatchObject({ expanded: false });
  act(() => botao.props.onPress());
  const [aberto] = verMais(r);
  expect(aberto.props.accessibilityLabel).toBe('Ver menos das orientações');
  expect(aberto.props.accessibilityState).toMatchObject({ expanded: true });
  expect(visivel(r).props.numberOfLines).toBeUndefined();
  act(() => aberto.props.onPress());
  expect(visivel(r).props.numberOfLines).toBe(LINHAS_DAS_ORIENTACOES);
});

it('diferença de arredondamento (até 1 px) não conta como passar', () => {
  const r = montar();
  medir(r, 66.5, 66);
  expect(verMais(r)).toHaveLength(0);
});

it('as cópias de medida saem da árvore depois de medir e voltam quando o texto muda (a prévia ao vivo)', () => {
  const r = montar();
  medir(r, 132, 66);
  expect(r.root.findAllByProps({ testID: 'orientacoes-medida-inteira' })).toHaveLength(0);
  act(() => r.update(<CartaoDasOrientacoesDaMobilidade texto="Outro texto." />));
  expect(r.root.findAllByProps({ testID: 'orientacoes-medida-inteira' }).length).toBeGreaterThan(0);
  expect(verMais(r)).toHaveLength(0);
});

describe('linha do item feito (D9, regra de 11/11)', () => {
  const secao = { uid: 's', titulo: 'Quadril', itens: [
    { uid: 'antes', nome: 'Feito de antes', prescricao: '2 x 10', videoUrl: null },
    { uid: 'agora', nome: 'Marcado agora', prescricao: '2 x 10', videoUrl: null },
    { uid: 'nao', nome: 'Não feito', prescricao: '2 x 10', videoUrl: null },
  ] };
  const fundo = (r: ReactTestRenderer, uid: string) =>
    StyleSheet.flatten(r.root.findByProps({ testID: `mobilidade-item-${uid}` }).props.style).backgroundColor;

  it('só a linha marcada nesta abertura é verde; a feita de antes e a não feita ficam neutras', () => {
    let r!: ReactTestRenderer;
    act(() => { r = create(<CartaoDaSecaoDaMobilidade secao={secao} aoVerVideo={() => {}} feitos={new Set(['antes', 'agora'])} marcadosAgora={new Set(['agora'])} />); });
    expect(fundo(r, 'agora')).toBe(ESCURO.sucessoSuave);
    expect(fundo(r, 'antes')).toBe('transparent');
    expect(fundo(r, 'nao')).toBe('transparent');
  });

  it('marcado agora e depois desmarcado (fora de `feitos`) não fica verde; sem `marcadosAgora` (prévia), nada é verde', () => {
    let r!: ReactTestRenderer;
    act(() => { r = create(<CartaoDaSecaoDaMobilidade secao={secao} aoVerVideo={() => {}} feitos={new Set(['antes'])} marcadosAgora={new Set(['agora'])} />); });
    expect(fundo(r, 'agora')).toBe('transparent');
    act(() => r.update(<CartaoDaSecaoDaMobilidade secao={secao} aoVerVideo={() => {}} feitos={new Set(['antes', 'agora'])} />));
    expect(fundo(r, 'antes')).toBe('transparent');
    expect(fundo(r, 'agora')).toBe('transparent');
  });
});
