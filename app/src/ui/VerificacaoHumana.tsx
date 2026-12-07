import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AccessibilityInfo, Platform, StyleSheet, View } from 'react-native';
import { WebView, type WebViewMessageEvent } from 'react-native-webview';

import {
  ANUNCIO_DO_DESAFIO,
  erroHttpFatalDoWidget,
  htmlDoWidget,
  lerMensagemDoWidget,
  navegacaoPermitida,
  ORIGEM_DO_WIDGET,
  reagirAoWidget,
  TEXTO_FALHA_AO_CARREGAR,
} from '../dominio/verificacaoHumana';
import { useTema } from '../tema/TemaProvider';
import { MensagemErro } from './Estados';
import { Texto } from './Texto';
import type { PropsVerificacaoHumana } from './verificacaoHumanaTipos';

const RENOVAR_NA_PAGINA = 'window.renovarWidget && window.renovarWidget(); true;';
const ORIGENS_PERMITIDAS = ['https://*', 'about:*'];

/**
 * Widget do Turnstile no celular: roda dentro de um WebView com a origem do app na web (`baseUrl`), porque o Turnstile só
 * funciona em página http(s) do hostname cadastrado. A página (`htmlDoWidget`) avisa o app por mensagem; o WebView só
 * navega para a Cloudflare. O token vai só a `onToken`, nunca a log. Com `interaction-only` o quadro quase sempre fica
 * escondido: o WebView continua montado, mas fora do fluxo e sem ocupar espaço, e só entra na tela (com um anúncio ao
 * leitor de tela) quando a página avisa uma altura maior que 0.
 */
export function VerificacaoHumana({ siteKey, onToken, chave, aoReconferir, aoFalhar }: PropsVerificacaoHumana) {
  const { modo } = useTema();
  const tema = modo === 'CLARO' ? 'light' : 'dark';
  const html = useMemo(() => htmlDoWidget(siteKey, tema), [siteKey, tema]);
  const webview = useRef<WebView>(null);
  const aoToken = useRef(onToken);
  const falhasSeguidas = useRef(0);
  const espera = useRef<ReturnType<typeof setTimeout> | null>(null);
  const chaveAplicada = useRef(chave);
  const [altura, setAltura] = useState(0);
  const [falhou, setFalhou] = useState(false);
  const [tentativa, setTentativa] = useState(0);

  const aoReconferirAtual = useRef(aoReconferir);
  const aoFalharAtual = useRef(aoFalhar);

  useEffect(() => {
    aoToken.current = onToken;
    aoReconferirAtual.current = aoReconferir;
    aoFalharAtual.current = aoFalhar;
  });

  // Desistiu: confere a configuração de novo (se a verificação foi desligada, a tela solta o botão).
  useEffect(() => {
    aoFalharAtual.current?.(falhou || !html);
    if (falhou) aoReconferirAtual.current?.();
  }, [falhou, html]);

  // O desafio apareceu: avisa o leitor de tela uma vez (no iOS a região viva não é lida; nos outros, sim).
  const visivel = altura > 0;
  useEffect(() => {
    if (visivel && Platform.OS === 'ios') AccessibilityInfo.announceForAccessibility(ANUNCIO_DO_DESAFIO);
  }, [visivel]);

  const cancelarEspera = useCallback(() => {
    if (espera.current !== null) {
      clearTimeout(espera.current);
      espera.current = null;
    }
  }, []);

  const renovar = useCallback(
    (atrasoMs: number) => {
      cancelarEspera();
      const pedir = () => {
        espera.current = null;
        webview.current?.injectJavaScript(RENOVAR_NA_PAGINA);
      };
      if (atrasoMs > 0) {
        espera.current = setTimeout(pedir, atrasoMs);
      } else {
        pedir();
      }
    },
    [cancelarEspera],
  );

  // Chave inválida ou tema novo (a página recarrega): o token que a tela tinha não vale mais.
  useEffect(() => {
    aoToken.current(null);
  }, [html]);

  // Depois de cada envio a tela muda `chave`: desafio novo.
  useEffect(() => {
    if (chave === chaveAplicada.current) return;
    chaveAplicada.current = chave;
    falhasSeguidas.current = 0;
    renovar(0);
  }, [chave, renovar]);

  useEffect(() => cancelarEspera, [cancelarEspera]);

  const falhar = useCallback(() => {
    cancelarEspera();
    aoToken.current(null);
    setFalhou(true);
  }, [cancelarEspera]);

  const aoMensagem = useCallback(
    (evento: WebViewMessageEvent) => {
      const mensagem = lerMensagemDoWidget(evento.nativeEvent.data);
      if (!mensagem) return;
      const reacao = reagirAoWidget(mensagem, falhasSeguidas.current);
      falhasSeguidas.current = reacao.falhas;
      if (reacao.token !== undefined) aoToken.current(reacao.token);
      if (reacao.altura !== undefined) setAltura(reacao.altura);
      if (reacao.falhou) setFalhou(true);
      if (reacao.renovar) renovar(reacao.atrasoMs);
    },
    [renovar],
  );

  const tentarDeNovo = () => {
    aoReconferir?.();
    falhasSeguidas.current = 0;
    setAltura(0);
    setFalhou(false);
    setTentativa((n) => n + 1);
  };

  if (!html) {
    // Chave que não casa com o formato: nada é montado (a tela fica esperando o token e explica por quê).
    return <MensagemErro texto={TEXTO_FALHA_AO_CARREGAR} />;
  }
  if (falhou) {
    return <MensagemErro texto={TEXTO_FALHA_AO_CARREGAR} tentarDeNovo={tentarDeNovo} />;
  }
  // Escondido: fora do fluxo (não abre vão no `gap` do cartão), 1 px e transparente, sem toque nem leitor de tela. O WebView
  // não é desmontado ao trocar, só o estilo muda. A região viva fica fora da caixa escondida, sempre montada.
  return (
    <>
      <Texto style={estilos.soParaLeitor} accessibilityLiveRegion="polite">{visivel ? ANUNCIO_DO_DESAFIO : ''}</Texto>
      <View style={visivel ? estilos.caixa : estilos.escondida} pointerEvents={visivel ? 'auto' : 'none'} testID="caixa-da-verificacao"
        accessibilityElementsHidden={!visivel} importantForAccessibility={visivel ? 'auto' : 'no-hide-descendants'}>
        <WebView
          key={tentativa}
          ref={webview}
          source={{ html, baseUrl: ORIGEM_DO_WIDGET }}
          style={[estilos.webview, { height: Math.max(altura, 1) }]}
          originWhitelist={ORIGENS_PERMITIDAS}
          javaScriptEnabled
          domStorageEnabled
          onShouldStartLoadWithRequest={(pedido) => navegacaoPermitida(pedido.url)}
          onMessage={aoMensagem}
          onError={falhar}
          onHttpError={(e) => {
            if (erroHttpFatalDoWidget(e.nativeEvent.url, e.nativeEvent.statusCode)) falhar();
          }}
          setSupportMultipleWindows={false}
          javaScriptCanOpenWindowsAutomatically={false}
          mixedContentMode="never"
          allowsLinkPreview={false}
          scrollEnabled={false}
          bounces={false}
          overScrollMode="never"
          showsVerticalScrollIndicator={false}
          showsHorizontalScrollIndicator={false}
          accessibilityLabel="Verificação de segurança"
        />
      </View>
    </>
  );
}

const estilos = StyleSheet.create({
  caixa: { alignSelf: 'stretch' },
  escondida: { position: 'absolute', left: 0, right: 0, top: 0, height: 1, opacity: 0, overflow: 'hidden' },
  soParaLeitor: { position: 'absolute', width: 1, height: 1, overflow: 'hidden', opacity: 0 },
  webview: { backgroundColor: 'transparent', width: '100%' },
});
