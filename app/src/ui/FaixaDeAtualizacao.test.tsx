/* eslint-disable @typescript-eslint/no-require-imports */
import { useEffect } from 'react';
import { Text } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';

import { entrarNaTroca } from '../api/repetirNaTroca';
import { ComFaixaDeAtualizacao } from './FaixaDeAtualizacao';

jest.mock('lucide-react-native', () => new Proxy({}, { get: () => () => null }));
jest.mock('./Texto', () => ({ Texto: ({ children }: { children?: unknown }) => require('react').createElement(require('react-native').Text, null, children) }));
jest.mock('../tema/TemaProvider', () => ({ useTema: () => ({ cores: require('../tema/tokens').CLARO, bordas: { bloco: 1 } }) }));

beforeAll(() => { (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true; });

const montagens = jest.fn();
function Tela() {
  useEffect(() => { montagens(); }, []);
  return <Text>Formulário</Text>;
}

it('liga e desliga com a troca sem remontar a tela de baixo', () => {
  let r!: ReactTestRenderer;
  const metricas = { frame: { x: 0, y: 0, width: 390, height: 800 }, insets: { top: 20, left: 0, right: 0, bottom: 0 } };
  act(() => { r = create(<SafeAreaProvider initialMetrics={metricas}><ComFaixaDeAtualizacao><Tela /></ComFaixaDeAtualizacao></SafeAreaProvider>); });
  const faixa = () => r.root.findAll((n) => n.props.testID === 'faixa-de-atualizacao' && typeof n.type === 'string');
  expect(faixa()).toHaveLength(0);

  let sair!: () => void;
  act(() => { sair = entrarNaTroca(); });
  expect(faixa()).toHaveLength(1);
  expect(faixa()[0].props.role).toBe('status');

  act(() => sair());
  expect(faixa()).toHaveLength(0);
  expect(montagens).toHaveBeenCalledTimes(1);
});
