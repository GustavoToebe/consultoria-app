/* eslint-disable @typescript-eslint/no-require-imports */
import { AccessibilityInfo, StyleSheet } from 'react-native';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';

import { ANUNCIO_DO_DESAFIO } from '../dominio/verificacaoHumana';
import { VerificacaoHumana } from './VerificacaoHumana';

/** O WebView vira uma `View` com as mesmas props: o teste manda as mensagens da página pelo `onMessage`. */
jest.mock('react-native-webview', () => {
  const React = require('react');
  const { View } = require('react-native');
  const WebView = React.forwardRef(function WebViewFalso(props: object, _ref: unknown) {
    return React.createElement(View, { ...props, testID: 'webview' });
  });
  return { WebView };
});
jest.mock('./Texto', () => ({ Texto: ({ children }: { children?: unknown }) => require('react').createElement(require('react-native').Text, null, children) }));
jest.mock('../tema/TemaProvider', () => ({ useTema: () => ({ modo: 'CLARO', cores: require('../tema/tokens').CLARO, fatorTexto: 1 }) }));
jest.mock('./Estados', () => ({ MensagemErro: ({ texto }: { texto: string }) => require('react').createElement(require('react-native').Text, null, texto) }));

beforeAll(() => { (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true; });

const CHAVE = '0x4AAAAAAAexemplo_chave-1';

function montar() {
  let r!: ReactTestRenderer;
  const aoFalhar = jest.fn();
  act(() => { r = create(<VerificacaoHumana siteKey={CHAVE} onToken={() => undefined} chave={0} aoFalhar={aoFalhar} />); });
  const caixa = () => r.root.find((n) => n.props.testID === 'caixa-da-verificacao' && typeof n.type !== 'string');
  const webview = () => r.root.find((n) => n.props.testID === 'webview' && typeof n.type !== 'string');
  const mensagem = (dados: object) => act(() => webview().props.onMessage({ nativeEvent: { data: JSON.stringify(dados) } }));
  const textos = () => r.root.findAll((n) => typeof n.type !== 'string' && typeof n.props.children === 'string').map((n) => n.props.children as string);
  return { caixa, webview, mensagem, textos, aoFalhar };
}

it('sem desafio (interaction-only) o quadro fica fora do fluxo: não ocupa espaço nem chega ao leitor de tela', () => {
  const w = montar();
  const estilo = StyleSheet.flatten(w.caixa().props.style);
  expect(estilo.position).toBe('absolute');
  expect(estilo.opacity).toBe(0);
  expect(w.caixa().props.accessibilityElementsHidden).toBe(true);
  expect(w.caixa().props.importantForAccessibility).toBe('no-hide-descendants');
  expect(w.textos()).not.toContain(ANUNCIO_DO_DESAFIO);
  expect(w.aoFalhar).toHaveBeenLastCalledWith(false);
});

it('desafio visível cresce a área com a altura da página e anuncia; altura 0 colapsa de novo', () => {
  const anunciar = jest.spyOn(AccessibilityInfo, 'announceForAccessibility').mockImplementation(() => undefined);
  const w = montar();
  w.mensagem({ tipo: 'altura', altura: 70 });
  const aberta = StyleSheet.flatten(w.caixa().props.style);
  expect(aberta.position).toBeUndefined();
  expect(StyleSheet.flatten(w.webview().props.style).height).toBe(70);
  expect(w.caixa().props.accessibilityElementsHidden).toBe(false);
  expect(w.webview().props.accessibilityLabel).toBe('Verificação de segurança');
  expect(w.textos()).toContain(ANUNCIO_DO_DESAFIO);
  expect(anunciar).toHaveBeenCalledWith(ANUNCIO_DO_DESAFIO);

  w.mensagem({ tipo: 'altura', altura: 0 });
  expect(StyleSheet.flatten(w.caixa().props.style).position).toBe('absolute');
  expect(w.textos()).not.toContain(ANUNCIO_DO_DESAFIO);
  anunciar.mockRestore();
});

it('falha que não se resolve avisa a tela (aoFalhar) e mostra o erro com "Tentar de novo"', () => {
  const w = montar();
  w.mensagem({ tipo: 'falha' });
  expect(w.aoFalhar).toHaveBeenLastCalledWith(true);
  expect(w.textos()).toContain('Não foi possível carregar a verificação de segurança.');
});
