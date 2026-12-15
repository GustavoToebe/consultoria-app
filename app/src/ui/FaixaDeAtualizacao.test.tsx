/* eslint-disable @typescript-eslint/no-require-imports */
import { useEffect } from 'react';
import { AccessibilityInfo, Text } from 'react-native';
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';

import { entrarNaTroca } from '../api/repetirNaTroca';
import { ComFaixaDeAtualizacao, ComMargemDaJanela, TEXTO_DA_FAIXA_DE_ATUALIZACAO, TEXTO_NEUTRO_DA_ATUALIZACAO } from './FaixaDeAtualizacao';

let mockCaminho = '/treinador/alunos';
jest.mock('expo-router', () => ({ usePathname: () => mockCaminho }));
jest.mock('lucide-react-native', () => new Proxy({}, { get: () => () => null }));
jest.mock('./Texto', () => ({ Texto: ({ children }: { children?: unknown }) => require('react').createElement(require('react-native').Text, null, children) }));
jest.mock('../tema/TemaProvider', () => ({ useTema: () => ({ cores: require('../tema/tokens').CLARO, bordas: { bloco: 1 } }) }));

beforeAll(() => { (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true; });

const montagens = jest.fn();
function Tela() {
  useEffect(() => { montagens(); }, []);
  return <Text testID="margem-tela">{useSafeAreaInsets().top}</Text>;
}
/** Peça dentro de um Modal (folha, visualizador): volta a ter a margem da janela. */
function DentroDoModal() {
  return <Text testID="margem-modal">{useSafeAreaInsets().top}</Text>;
}

const metricas = { frame: { x: 0, y: 0, width: 390, height: 800 }, insets: { top: 20, left: 0, right: 0, bottom: 0 } };
function montar(): ReactTestRenderer {
  let r!: ReactTestRenderer;
  act(() => {
    r = create(
      <SafeAreaProvider initialMetrics={metricas}>
        <ComFaixaDeAtualizacao><Tela /><ComMargemDaJanela><DentroDoModal /></ComMargemDaJanela></ComFaixaDeAtualizacao>
      </SafeAreaProvider>,
    );
  });
  return r;
}
const nativos = (r: ReactTestRenderer, testID: string) => r.root.findAll((n) => n.props.testID === testID && typeof n.type === 'string');
const textos = (r: ReactTestRenderer) => r.root.findAllByType(Text).map((t) => t.props.children);
const margens = (r: ReactTestRenderer) => ({ tela: r.root.findByProps({ testID: 'margem-tela' }).props.children, modal: r.root.findByProps({ testID: 'margem-modal' }).props.children });

it('liga e desliga com a troca sem remontar a tela de baixo; a região viva fica sempre montada', () => {
  const anunciar = jest.spyOn(AccessibilityInfo, 'announceForAccessibility').mockImplementation(() => undefined);
  const r = montar();
  expect(nativos(r, 'faixa-de-atualizacao')).toHaveLength(0);
  const regiao = nativos(r, 'regiao-da-atualizacao');
  expect(regiao).toHaveLength(1);
  expect(regiao[0].props.role).toBe('status');
  expect(regiao[0].props.accessibilityLiveRegion).toBe('polite');
  expect(margens(r)).toEqual({ tela: 20, modal: 20 });

  let sair!: () => void;
  act(() => { sair = entrarNaTroca(); });
  expect(nativos(r, 'faixa-de-atualizacao')).toHaveLength(1);
  expect(textos(r)).toContain(TEXTO_DA_FAIXA_DE_ATUALIZACAO);
  // A faixa fica com a margem de cima; dentro do Modal (que cobre a faixa) a margem continua a da janela.
  expect(margens(r)).toEqual({ tela: 0, modal: 20 });
  expect(anunciar).toHaveBeenCalledTimes(1);
  expect(anunciar).toHaveBeenCalledWith(TEXTO_DA_FAIXA_DE_ATUALIZACAO);

  act(() => sair());
  expect(nativos(r, 'faixa-de-atualizacao')).toHaveLength(0);
  expect(nativos(r, 'regiao-da-atualizacao')).toHaveLength(1);
  expect(montagens).toHaveBeenCalledTimes(1);
  expect(anunciar).toHaveBeenCalledTimes(1);
  anunciar.mockRestore();
});

it('fora da área do treinador (página pública, aluno) o texto não cita o nome do app', () => {
  mockCaminho = '/publico/anamnese';
  const r = montar();
  let sair!: () => void;
  act(() => { sair = entrarNaTroca(); });
  expect(textos(r)).toContain(TEXTO_NEUTRO_DA_ATUALIZACAO);
  act(() => sair());
  mockCaminho = '/treinador/alunos';
});
