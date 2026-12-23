/* eslint-disable @typescript-eslint/no-require-imports */
import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import { StyleSheet } from 'react-native';

import { textoSobre } from '../tema/tokens';
import { ComCorDoFormulario } from './corDoFormulario';
import { OpcoesDoFormulario } from './OpcoesDoFormulario';

jest.mock('lucide-react-native', () => new Proxy({}, { get: () => () => null }));
jest.mock('./Texto', () => ({ Texto: ({ children }: { children?: unknown }) => require('react').createElement(require('react-native').Text, null, children) }));
jest.mock('./Campo', () => ({ useAnunciarErro: () => undefined, MensagemDeErro: ({ erro }: { erro: string }) => require('react').createElement(require('react-native').Text, null, erro) }));
jest.mock('../tema/TemaProvider', () => ({ useTema: () => ({ cores: require('../tema/tokens').CLARO, fatorTexto: 1 }) }));

beforeAll(() => { (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true; });

const OPCOES = [{ valor: 'a', rotulo: 'Treino' }, { valor: 'b', rotulo: 'Dieta' }];

function montar(marca: string | null, extra: { multipla?: boolean; erro?: string } = {}) {
  const aoTocar = jest.fn();
  let r!: ReactTestRenderer;
  act(() => { r = create(<ComCorDoFormulario marca={marca}><OpcoesDoFormulario rotulo="Pergunta" opcoes={OPCOES} marcadas={['a']} aoTocar={aoTocar} {...extra} /></ComCorDoFormulario>); });
  const opcao = (rotulo: string) => r.root.find((n) => n.props.accessibilityLabel === rotulo && typeof n.props.onPress === 'function');
  const fundo = (rotulo: string) => StyleSheet.flatten(opcao(rotulo).props.style({ pressed: false })).backgroundColor;
  return { aoTocar, opcao, fundo, texto: () => JSON.stringify(r.toJSON()) };
}

it('a escolhida é cheia na cor da marca; a outra não', () => {
  const { fundo } = montar('#C62828');
  expect(fundo('Treino')).toBe('#C62828');
  expect(textoSobre('#C62828')).toBe('#FFFFFF');
  expect(fundo('Dieta')).not.toBe('#C62828');
});

it('sem cor da consultoria a escolhida fica no neutro do tema', () => {
  expect(montar(null).fundo('Treino')).toBe(require('../tema/tokens').CLARO.sobre);
});

it('tocar avisa a opção, inclusive a já escolhida (quem chama desmarca); papel e estado certos', () => {
  const uma = montar('#C62828');
  act(() => uma.opcao('Treino').props.onPress());
  expect(uma.aoTocar).toHaveBeenCalledWith('a');
  expect(uma.opcao('Treino').props).toMatchObject({ accessibilityRole: 'radio', accessibilityState: { checked: true } });
  expect(montar('#C62828', { multipla: true }).opcao('Dieta').props).toMatchObject({ accessibilityRole: 'checkbox', accessibilityState: { checked: false } });
});

it('o erro aparece em texto embaixo', () => {
  expect(montar('#C62828', { erro: 'Escolha uma opção.' }).texto()).toContain('Escolha uma opção.');
});
