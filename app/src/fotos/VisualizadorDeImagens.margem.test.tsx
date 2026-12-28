/* eslint-disable @typescript-eslint/no-require-imports */
import type { ReactNode } from 'react';
import { StyleSheet } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';

import { entrarNaTroca } from '../api/repetirNaTroca';
import { espaco } from '../tema/tokens';
import { ComFaixaDeAtualizacao } from '../ui/FaixaDeAtualizacao';
import { VisualizadorDeImagens } from './VisualizadorDeImagens';

jest.mock('expo-router', () => ({ usePathname: () => '/aluno' }));
jest.mock('lucide-react-native', () => new Proxy({}, { get: () => () => null }));
jest.mock('../tema/TemaProvider', () => ({ useTema: () => ({ cores: require('../tema/tokens').CLARO, bordas: { bloco: 1 } }) }));
jest.mock('../ui/Texto', () => ({ Texto: ({ children }: { children?: ReactNode }) => require('react').createElement(require('react-native').Text, null, children) }));
jest.mock('../ui/IconeBotao', () => ({ IconeBotao: () => null }));
jest.mock('../ui/historicoDasFolhas', () => ({ useFolhaNoHistorico: () => undefined }));
jest.mock('./FotoNoPalco', () => ({ FotoNoPalco: () => null }));
jest.mock('./VisualizadorDeFotos', () => ({ SetaDoPalco: () => null, useFocoDoDialogo: () => undefined }));
jest.mock('../ui/Folha', () => ({ semPapelNoModal: () => undefined }));
jest.mock('react-native-gesture-handler', () => {
  const { View } = require('react-native');
  const pan = new Proxy({}, { get: () => () => pan });
  return { Gesture: { Pan: () => pan }, GestureDetector: ({ children }: { children: ReactNode }) => children, GestureHandlerRootView: View };
});

beforeAll(() => { (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true; });

const metricas = { frame: { x: 0, y: 0, width: 390, height: 800 }, insets: { top: 20, left: 0, right: 0, bottom: 0 } };
const imagens = [{ chave: 'a', descricao: 'Foto fictícia', carregar: () => Promise.resolve(new Blob()) }];

/** O topo do visualizador: a View com `paddingTop` (a faixa da troca não tem `borderBottomColor` do campo). */
function paddingDoTopo(r: ReactTestRenderer): number {
  const topo = r.root.findAll((n) => typeof n.type === 'string' && StyleSheet.flatten(n.props.style)?.borderBottomColor === require('../tema/tokens').CLARO.bordaCampo);
  return StyleSheet.flatten(topo[0].props.style).paddingTop as number;
}

it('com a faixa "Estamos atualizando" ligada, o topo do visualizador (dentro do Modal) mantém a margem da janela', () => {
  let r!: ReactTestRenderer;
  act(() => {
    r = create(
      <SafeAreaProvider initialMetrics={metricas}>
        <ComFaixaDeAtualizacao>
          <VisualizadorDeImagens imagens={imagens} inicial={0} titulo="Foto de teste" aoFechar={() => undefined} />
        </ComFaixaDeAtualizacao>
      </SafeAreaProvider>,
    );
  });
  expect(paddingDoTopo(r)).toBe(espaco(1) + 20);
  let sair!: () => void;
  act(() => { sair = entrarNaTroca(); });
  expect(r.root.findAll((n) => n.props.testID === 'faixa-de-atualizacao' && typeof n.type === 'string')).toHaveLength(1);
  expect(paddingDoTopo(r)).toBe(espaco(1) + 20);
  act(() => sair());
});
