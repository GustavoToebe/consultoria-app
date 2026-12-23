/* eslint-disable @typescript-eslint/no-require-imports */
import { act, create, type ReactTestRenderer } from 'react-test-renderer';

import { atalhoRespostasProntas } from './AtalhoRespostasProntas';

const mockPush = jest.fn();
jest.mock('expo-router', () => ({ router: { push: (...a: unknown[]) => mockPush(...a) } }));
jest.mock('lucide-react-native', () => new Proxy({}, { get: () => () => null }));
jest.mock('../../ui/Botao', () => ({
  Botao: ({ rotulo, aoTocar }: { rotulo: string; aoTocar: () => void }) =>
    require('react').createElement(require('react-native').Pressable, { accessibilityLabel: rotulo, onPress: aoTocar }),
}));

beforeAll(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
});

describe('atalho "Respostas prontas" em Interessados', () => {
  it('com LAYOUT_LER aparece e leva direto a Negócio › Layouts', () => {
    const pode = jest.fn((codigo: string) => codigo === 'LAYOUT_LER');
    const atalho = atalhoRespostasProntas(pode);
    expect(atalho).toBeDefined();
    let r!: ReactTestRenderer;
    act(() => {
      r = create(atalho!);
    });
    const botao = r.root.findByProps({ accessibilityLabel: 'Respostas prontas' });
    act(() => botao.props.onPress());
    expect(mockPush).toHaveBeenCalledWith('/treinador/layouts?tipo=INTERESSADO');
  });

  it('sem LAYOUT_LER não aparece, mesmo com permissão de alterar inscrições', () => {
    const pode = (codigo: string) => codigo === 'INSCRICAO_ALTERAR';
    expect(atalhoRespostasProntas(pode)).toBeUndefined();
  });
});
