import { StyleSheet, View } from 'react-native';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';

import { Campo } from './Campo';
import { CampoQueCresce } from './CampoQueCresce';

jest.mock('./Campo', () => ({ Campo: jest.fn(() => null) }));
jest.mock('../tema/TemaProvider', () => ({ useTema: () => ({ fatorTexto: 1 }) }));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

function montar(preencher?: boolean) {
  (Campo as unknown as jest.Mock).mockClear();
  let r!: ReactTestRenderer;
  act(() => { r = create(<CampoQueCresce rotulo="Fase" valor="" aoMudar={() => undefined} linhas={3} maximoDeLinhas={12} preencher={preencher} />); });
  const involucro = (StyleSheet.flatten(r.root.findByType(View).props.style) as { flexGrow?: number } | undefined)?.flexGrow;
  const doCampo = (Campo as unknown as jest.Mock).mock.calls[0][0] as { preencher?: boolean };
  return { involucro, campo: doCampo.preencher };
}

it('com preencher, o involucro cresce e o Campo recebe a prop', () => {
  expect(montar(true)).toEqual({ involucro: 1, campo: true });
});

it('sem preencher, nada cresce', () => {
  expect(montar()).toEqual({ involucro: undefined, campo: undefined });
});
