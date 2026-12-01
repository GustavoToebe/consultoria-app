/* eslint-disable @typescript-eslint/no-require-imports */
import { act, create, type ReactTestRenderer } from 'react-test-renderer';

import { Paginacao } from './Paginacao';

const RN = require('react-native') as typeof import('react-native');

/** A peça de paginação (T-006): some com uma página, pontas desabilitadas com o motivo, atual com `aria-current`. */
jest.mock('@rn-primitives/slot', () => jest.requireActual('../aluno/primitivosFalsos.apoioTeste').primitivosFalsos());
jest.mock('lucide-react-native', () => new Proxy({}, { get: () => () => null }));
jest.mock('./useMovimentoReduzido', () => ({ useMovimentoReduzido: () => true }));
jest.mock('./Texto', () => ({ Texto: ({ children }: { children?: unknown }) => require('react').createElement(require('react-native').Text, null, children) }));
jest.mock('../tema/TemaProvider', () => ({ useTema: () => ({ cores: require('../tema/tokens').ESCURO, fatorTexto: 1 }) }));

beforeAll(() => { (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true; });

function montar(largura: number, total: number, pagina: number, aoMudar = jest.fn()) {
  jest.spyOn(RN, 'useWindowDimensions').mockReturnValue({ width: largura, height: 900, scale: 1, fontScale: 1 });
  let r!: ReactTestRenderer;
  act(() => { r = create(<Paginacao total={total} pagina={pagina} aoMudar={aoMudar} rotulo="Paginação dos modelos" alvo="inicio" />); });
  return r;
}
const botoes = (r: ReactTestRenderer) => r.root.findAll((n) => typeof n.type === 'string' && n.props.accessibilityRole === 'button');
const botao = (r: ReactTestRenderer, nome: string) => botoes(r).find((n) => n.props.accessibilityLabel === nome)!;
const tocar = (r: ReactTestRenderer, nome: string) => r.root.findAll((n) => n.props.accessibilityLabel === nome && typeof n.props.onPress === 'function')[0].props.onPress();
const textos = (r: ReactTestRenderer) => r.root.findAllByType(RN.Text).map((t) => [t.props.children].flat().join(''));

afterEach(() => jest.restoreAllMocks());

it('com até 20 itens (uma página) não aparece', () => {
  expect(montar(1280, 20, 1).toJSON()).toBeNull();
  expect(montar(1280, 0, 1).toJSON()).toBeNull();
});

it('larga: intervalo, números, atual com aria-current e Anterior desabilitado com o motivo na primeira', () => {
  const aoMudar = jest.fn();
  const r = montar(1280, 47, 1, aoMudar);
  expect(r.root.findAll((n) => n.props.role === 'navigation' && n.props['aria-label'] === 'Paginação dos modelos')).not.toHaveLength(0);
  expect(textos(r)).toContain('1–20 de 47');
  expect(r.root.findAll((n) => n.props['aria-current'] === 'page', { deep: false }).map((n) => n.props['aria-label'])).toEqual(['Página 1']);
  expect(botao(r, 'Anterior').props.accessibilityState.disabled).toBe(true);
  expect(textos(r)).toContain('Esta já é a primeira página.');
  expect(botao(r, 'Próxima').props.accessibilityState.disabled).toBe(false);
  act(() => tocar(r, 'Página 3'));
  act(() => tocar(r, 'Próxima'));
  expect(aoMudar.mock.calls).toEqual([[3], [2]]);
});

it('compacta: "Página 3 de 3", Próxima desabilitada na última, sem números', () => {
  const r = montar(390, 47, 3);
  expect(textos(r)).toEqual(expect.arrayContaining(['Página 3 de 3', '41–47 de 47', 'Esta já é a última página.']));
  expect(botao(r, 'Próxima').props.accessibilityState.disabled).toBe(true);
  expect(botao(r, 'Página 1')).toBeUndefined();
});

it('página além da última vale a última', () => {
  const r = montar(1280, 47, 9);
  expect(textos(r)).toContain('41–47 de 47');
});
