/* eslint-disable @typescript-eslint/no-require-imports */
import type { TextInput } from 'react-native';

import { Label } from '../components/ui/label';
import { Campo } from './Campo';

jest.mock('../tema/TemaProvider', () => ({
  useTema: () => ({ cores: require('../tema/tokens').ESCURO, fatorTexto: 1 }),
}));
jest.mock('lucide-react-native', () => new Proxy({}, { get: () => () => null }));
jest.mock('@rn-primitives/label', () => jest.requireActual('../aluno/primitivosFalsos.apoioTeste').primitivosFalsos());
jest.mock('@rn-primitives/slot', () => jest.requireActual('../aluno/primitivosFalsos.apoioTeste').primitivosFalsos());
jest.mock('./Texto', () => ({
  Texto: ({ children }: { children?: unknown }) => require('react').createElement(require('react-native').Text, null, children),
}));

const Renderer = require('react-test-renderer') as typeof import('react-test-renderer');
const React = require('react') as typeof import('react');
const RN = require('react-native') as typeof import('react-native');
const { ALVO_TOQUE } = require('../tema/tokens') as typeof import('../tema/tokens');

function montar(ref?: React.Ref<TextInput>) {
  let raiz!: import('react-test-renderer').ReactTestRenderer;
  Renderer.act(() => {
    raiz = Renderer.create(<Campo ref={ref} rotulo="Observações" valor="" aoMudar={() => undefined} />);
  });
  return raiz;
}

describe('Campo', () => {
  it('tocar no rótulo leva o foco ao campo de texto', () => {
    const campo = React.createRef<TextInput>();
    const raiz = montar(campo);
    Renderer.act(() => { raiz.root.findByType(Label).props.onPress(); });
    expect(campo.current?.focus).toHaveBeenCalledTimes(1);
  });

  it('o ref de quem usa continua chegando ao campo, objeto ou função', () => {
    const objeto = React.createRef<TextInput>();
    montar(objeto);
    expect(objeto.current).not.toBeNull();
    const funcao = jest.fn();
    montar(funcao);
    expect(funcao).toHaveBeenCalledWith(expect.anything());
  });
});

describe('ajuda para o leitor de tela no celular', () => {
  const dica = (props: Partial<React.ComponentProps<typeof Campo>>) => {
    let raiz!: import('react-test-renderer').ReactTestRenderer;
    Renderer.act(() => { raiz = Renderer.create(<Campo rotulo="Nome" valor="" aoMudar={() => undefined} {...props} />); });
    return raiz.root.findByType(RN.TextInput).props.accessibilityHint;
  };
  const deFora = { id: 'de-fora', texto: 'Escrita pelo treinador.' };
  it('a de fora não some quando o campo também tem a dele; com erro, só o erro', () => {
    expect(dica({ ajudaForaDoCampo: deFora, ajuda: 'De 1 a 10.' })).toBe('Escrita pelo treinador. De 1 a 10.');
    expect(dica({ ajudaForaDoCampo: deFora })).toBe('Escrita pelo treinador.');
    expect(dica({ ajuda: 'De 1 a 10.' })).toBe('De 1 a 10.');
    expect(dica({ ajudaForaDoCampo: deFora, ajuda: 'De 1 a 10.', erro: 'Informe o nome.' })).toBe('Informe o nome.');
    expect(dica({})).toBeUndefined();
  });
});

function alturaMinima(linhas: number): number {
  let raiz!: import('react-test-renderer').ReactTestRenderer;
  Renderer.act(() => {
    raiz = Renderer.create(<Campo rotulo="Nome" valor="" aoMudar={() => undefined} linhas={linhas} />);
  });
  const estilo = RN.StyleSheet.flatten(raiz.root.findByType(RN.TextInput).props.style) as { minHeight: number };
  return estilo.minHeight;
}

describe('preencher', () => {
  const crescimento = (preencher?: boolean) => {
    let raiz!: import('react-test-renderer').ReactTestRenderer;
    Renderer.act(() => {
      raiz = Renderer.create(<Campo rotulo="Texto" valor="" aoMudar={() => undefined} linhas={3} preencher={preencher} />);
    });
    const entrada = raiz.root.findByType(RN.TextInput);
    // A caixa e cada `View` acima dela dentro do campo (as duas do `Campo`).
    const views = raiz.root.findAll((n) => String(n.type) === 'View' && n.findAll((f) => f === entrada).length > 0);
    return [entrada, ...views].map((n) => (RN.StyleSheet.flatten(n.props.style) as { flexGrow?: number } | undefined)?.flexGrow);
  };

  it('com a prop, a caixa e os dois níveis do campo crescem', () => {
    expect(crescimento(true)).toEqual([1, 1, 1]);
  });

  it('sem a prop, nada cresce', () => {
    expect(crescimento()).toEqual([undefined, undefined, undefined]);
  });
});

describe('Campo de várias linhas', () => {
  it('com uma linha não fica abaixo do alvo de toque (a conta dava 42)', () => {
    expect(alturaMinima(1)).toBe(ALVO_TOQUE);
  });

  it('com mais linhas segue a conta das linhas', () => {
    expect(alturaMinima(2)).toBe(64);
    expect(alturaMinima(5)).toBe(130);
  });
});
