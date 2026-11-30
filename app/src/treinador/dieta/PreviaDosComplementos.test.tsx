import type { ReactNode } from 'react';
import { Text } from 'react-native';

import { ComPrevia } from './PreviaDosComplementos';

/**
 * A prévia dos complementos na coluna do editor (30/11): minimizada só o "Prévia" (a caixa fica montada e vazia); aberta,
 * a prévia com o "Minimizar prévia" dentro; os dois gravam a preferência pelo `aoAlternar`.
 */
jest.mock('lucide-react-native', () => new Proxy({}, { get: () => () => null }));
jest.mock('../../aluno/CartoesDosComplementos', () => ({ CartoesDosComplementos: () => null }));
jest.mock('@rn-primitives/slot', () => jest.requireActual('../../aluno/primitivosFalsos.apoioTeste').primitivosFalsos());
jest.mock('@rn-primitives/label', () => jest.requireActual('../../aluno/primitivosFalsos.apoioTeste').primitivosFalsos());
jest.mock('@rn-primitives/portal', () => jest.requireActual('../../aluno/primitivosFalsos.apoioTeste').primitivosFalsos());
jest.mock('../../tema/TemaProvider', () => ({
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  useTema: () => ({ cores: require('../../tema/tokens').ESCURO, bordas: { bloco: 2, item: 2 }, fatorTexto: 1, preferencias: { animacoes: false } }),
}));

// eslint-disable-next-line @typescript-eslint/no-require-imports
const Renderer = require('react-test-renderer') as typeof import('react-test-renderer');
type Arvore = import('react-test-renderer').ReactTestRenderer;

const previa = (acao: ReactNode) => <>{acao}<Text>Cartão do aluno</Text></>;

function montar(lugar: 'lado' | 'embaixo' | 'minimizada', aoAlternar: (abrir: boolean) => void): Arvore {
  let arvore: Arvore | undefined;
  Renderer.act(() => {
    arvore = Renderer.create(<ComPrevia lugar={lugar} aoAlternar={aoAlternar} previa={previa}><Text>Editor</Text></ComPrevia>);
  });
  return arvore!;
}
const comTexto = (a: Arvore, t: string) => a.root.findAll((n) => n.props.children === t && n.type === Text);
const botao = (a: Arvore, rotulo: string) => a.root.findAll((n) => n.props.accessibilityLabel === rotulo && typeof n.props.onPress === 'function');

describe('ComPrevia', () => {
  it('minimizada: só o "Prévia"; tocar pede para abrir', () => {
    const aoAlternar = jest.fn();
    const a = montar('minimizada', aoAlternar);
    expect(comTexto(a, 'Editor')).toHaveLength(1);
    expect(comTexto(a, 'Cartão do aluno')).toHaveLength(0);
    expect(botao(a, 'Minimizar prévia')).toHaveLength(0);
    Renderer.act(() => { botao(a, 'Mostrar prévia para o aluno')[0]!.props.onPress(); });
    expect(aoAlternar).toHaveBeenCalledWith(true);
  });

  it.each(['lado', 'embaixo'] as const)('%s: a prévia com o "Minimizar prévia", que pede para fechar', (lugar) => {
    const aoAlternar = jest.fn();
    const a = montar(lugar, aoAlternar);
    expect(comTexto(a, 'Cartão do aluno')).toHaveLength(1);
    expect(botao(a, 'Mostrar prévia para o aluno')).toHaveLength(0);
    Renderer.act(() => { botao(a, 'Minimizar prévia')[0]!.props.onPress(); });
    expect(aoAlternar).toHaveBeenCalledWith(false);
  });
});
