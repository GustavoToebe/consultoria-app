/* eslint-disable @typescript-eslint/no-require-imports */
import { ScrollView, StyleSheet, Text } from 'react-native';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';

import { RolagemComTopo } from './RolagemComTopo';

jest.mock('./useMovimentoReduzido', () => ({ useMovimentoReduzido: () => true }));
jest.mock('lucide-react-native', () => ({ ArrowUp: () => null }));
jest.mock('../tema/TemaProvider', () => ({ useTema: () => ({ cores: require('../tema/tokens').CLARO, preferencias: { animacoes: false } }) }));

beforeAll(() => { (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true; });

it('conteúdo medido antes da janela não liga a folga do fim (ela não desliga sozinha e a tela pulava ao toque)', () => {
  let r!: ReactTestRenderer;
  act(() => { r = create(<RolagemComTopo preencher><Text>x</Text></RolagemComTopo>); });
  const rolagem = () => r.root.findByType(ScrollView);
  act(() => { rolagem().props.onContentSizeChange(390, 1126); });
  act(() => { rolagem().props.onLayout({ nativeEvent: { layout: { height: 759 } } }); });
  // Sobram 367 px para rolar: menos que os 400 do botão, sem folga.
  expect(StyleSheet.flatten(rolagem().props.contentContainerStyle)?.paddingBottom).toBeUndefined();
});
