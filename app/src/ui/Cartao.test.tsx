/* eslint-disable @typescript-eslint/no-require-imports */
import { useEffect, type ReactNode } from 'react';
import { View } from 'react-native';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';

import { Cartao } from './Cartao';

jest.mock('../components/ui/card', () => {
  const { View: V } = require('react-native') as typeof import('react-native');
  return { Card: ({ children }: { children?: ReactNode }) => <V>{children}</V> };
});
jest.mock('./Texto', () => ({ Texto: () => null }));
jest.mock('lucide-react-native', () => new Proxy({}, { get: () => () => null }));
jest.mock('../tema/TemaProvider', () => ({
  useTema: () => ({ cores: require('../tema/tokens').CLARO, bordas: { bloco: 1, item: 1 }, preferencias: { contraste: 'PADRAO' } }),
}));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const botao = (r: ReactTestRenderer) => r.root.findAll((n) => n.props.accessibilityRole === 'button' && typeof n.props.onPress === 'function')[0];
const corpo = (r: ReactTestRenderer) => r.root.findAll((n) => String(n.type) === 'View' && n.props.testID === 'corpo').length;

function montar(props: { recolhivel?: boolean; recolhido?: boolean }) {
  let r!: ReactTestRenderer;
  act(() => { r = create(<Cartao titulo="Observações" {...props}><View testID="corpo" /></Cartao>); });
  return r;
}

it('recolhível nasce fechado', () => {
  const r = montar({ recolhivel: true });
  expect(botao(r).props.accessibilityState).toEqual({ expanded: false });
  expect(corpo(r)).toBe(0);
});

it('recolhido={false} nasce aberto', () => {
  const r = montar({ recolhivel: true, recolhido: false });
  expect(botao(r).props.accessibilityState).toEqual({ expanded: true });
  expect(corpo(r)).toBe(1);
});

it('tocar no título alterna', () => {
  const r = montar({ recolhivel: true });
  act(() => botao(r).props.onPress());
  expect(corpo(r)).toBe(1);
  expect(botao(r).props.accessibilityLabel).toBe('Observações, expandido');
  act(() => botao(r).props.onPress());
  expect(corpo(r)).toBe(0);
});

describe('aoLadoDoTitulo', () => {
  const peca = (r: ReactTestRenderer) => r.root.findAll((n) => String(n.type) === 'View' && n.props.testID === 'peca');
  const linha = (r: ReactTestRenderer) => r.root.findAll((n) => String(n.type) === 'View' && n.props.testID === 'linha-do-titulo');
  const com = (recolhivel?: boolean) => {
    let r!: ReactTestRenderer;
    act(() => { r = create(<Cartao titulo="Seus dados" recolhivel={recolhivel} aoLadoDoTitulo={<View testID="peca" />}><View testID="corpo" /></Cartao>); });
    return r;
  };

  it('aparece na linha do título', () => {
    const r = com();
    expect(linha(r)).toHaveLength(1);
    expect(peca(r)).toHaveLength(1);
  });

  it('no recolhível fica fora do botão que recolhe', () => {
    const r = com(true);
    expect(peca(r)).toHaveLength(1);
    expect(botao(r).findAll((n) => n.props.testID === 'peca')).toHaveLength(0);
  });

  it('`null` reserva o lugar: a peça chegar ou sair não remonta o título', () => {
    const montagem = jest.fn();
    function Marcador() { useEffect(montagem, []); return null; }
    const cartao = (peca: ReactNode) => <Cartao titulo="Seus dados" marcador={<Marcador />} aoLadoDoTitulo={peca}><View testID="corpo" /></Cartao>;
    let r!: ReactTestRenderer;
    act(() => { r = create(cartao(null)); });
    act(() => r.update(cartao(<View testID="peca" />)));
    act(() => r.update(cartao(null)));
    expect(montagem).toHaveBeenCalledTimes(1);
  });

  it('sem a prop, nada muda: não há a linha do título', () => {
    expect(linha(montar({}))).toHaveLength(0);
    expect(linha(montar({ recolhivel: true }))).toHaveLength(0);
  });
});

describe('preencher', () => {
  const { StyleSheet } = require('react-native') as typeof import('react-native');
  // O invólucro do corpo: a `View` mais funda que ainda contém os filhos.
  const crescimentoDoCorpo = (preencher?: boolean) => {
    let r!: ReactTestRenderer;
    act(() => { r = create(<Cartao titulo="Ciclo" preencher={preencher}><View testID="corpo" /></Cartao>); });
    const acima = r.root.findAll((n) => String(n.type) === 'View' && n.props.testID !== 'corpo' && n.findAll((f) => f.props.testID === 'corpo').length > 0);
    return (StyleSheet.flatten(acima[acima.length - 1].props.style) as { flexGrow?: number }).flexGrow;
  };

  it('o corpo cresce com a prop', () => expect(crescimentoDoCorpo(true)).toBe(1));
  it('sem a prop, o corpo não cresce', () => expect(crescimentoDoCorpo()).toBeUndefined());
});

it('com aoAlternar o estado é de quem chama: tocar no título só avisa (12/12)', () => {
  const aoAlternar = jest.fn();
  let r!: ReactTestRenderer;
  act(() => { r = create(<Cartao titulo="Resumo da semana" recolhivel recolhido={false} aoAlternar={aoAlternar}><View testID="corpo" /></Cartao>); });
  act(() => botao(r).props.onPress());
  expect(aoAlternar).toHaveBeenCalledTimes(1);
  expect(botao(r).props.accessibilityState).toEqual({ expanded: true });
  expect(corpo(r)).toBe(1);
  act(() => r.update(<Cartao titulo="Resumo da semana" recolhivel recolhido aoAlternar={aoAlternar}><View testID="corpo" /></Cartao>));
  expect(botao(r).props.accessibilityState).toEqual({ expanded: false });
  expect(corpo(r)).toBe(0);
});

it('sem recolhivel não há botão e o corpo aparece', () => {
  const r = montar({});
  expect(botao(r)).toBeUndefined();
  expect(corpo(r)).toBe(1);
});
