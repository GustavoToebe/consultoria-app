import { File, Paths } from 'expo-file-system';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { WebView, type WebViewMessageEvent } from 'react-native-webview';

import { novoUid } from '../../../dominio/uid';
import { apagarTemporaria } from './fotosLocais';
import type { Pintor } from './aplicarAjuste';
import { COR_DA_TARJA, htmlDoPintor, lerRespostaDoPintor } from './paginaDoPintor';

const ESPERA_MAXIMA = 20_000;

type Pendente = { resolver: (base64: string) => void; recusar: (erro: Error) => void; espera: ReturnType<typeof setTimeout> };

/**
 * Celular: o `expo-image-manipulator` não desenha, então a tarja é pintada num `<canvas>` dentro de um WebView escondido
 * (o `react-native-webview` já está no app: nada de módulo nativo novo, sai por OTA). A página é local, sem rede (CSP
 * `default-src 'none'`), não navega para lugar nenhum e a foto só passa pela mensagem: nunca sai do aparelho. O JPEG
 * pintado vai para um arquivo do cache, que `descartar` apaga.
 */
export function usePintorDeTarjas(): { pintar: Pintor; elemento: ReactNode } {
  const webview = useRef<WebView>(null);
  const pendentes = useRef(new Map<string, Pendente>());
  // A página avisa quando o `window.pintar` existe; o pedido espera por isso (dentro do mesmo prazo).
  const [pronto] = useState(() => {
    let avisar = (): void => undefined;
    const promessa = new Promise<void>((r) => { avisar = r; });
    return { promessa, avisar: () => avisar() };
  });

  useEffect(() => {
    const abertos = pendentes.current;
    return () => {
      for (const p of abertos.values()) {
        clearTimeout(p.espera);
        p.recusar(new Error('A folha fechou antes de cobrir a foto.'));
      }
      abertos.clear();
    };
  }, []);

  const aoMensagem = (ev: WebViewMessageEvent) => {
    const resposta = lerRespostaDoPintor(ev.nativeEvent.data);
    if (!resposta) return;
    if (resposta.tipo === 'pronto') {
      pronto.avisar();
      return;
    }
    const p = pendentes.current.get(resposta.id);
    if (!p) return;
    pendentes.current.delete(resposta.id);
    clearTimeout(p.espera);
    if (resposta.tipo === 'pintada') p.resolver(resposta.base64);
    else p.recusar(new Error('Não foi possível cobrir a foto. Tente de novo.'));
  };

  const pintar: Pintor = async (jpegBase64, retangulos) => {
    const id = novoUid();
    const base64 = await new Promise<string>((resolver, recusar) => {
      const espera = setTimeout(() => {
        pendentes.current.delete(id);
        recusar(new Error('Cobrir a foto demorou demais. Tente de novo.'));
      }, ESPERA_MAXIMA);
      pendentes.current.set(id, { resolver, recusar, espera });
      const pedido = JSON.stringify({ id, base64: jpegBase64, retangulos, cor: COR_DA_TARJA });
      void pronto.promessa.then(() => {
        if (pendentes.current.has(id)) webview.current?.injectJavaScript(`window.pintar(${pedido});true;`);
      });
    });
    const arquivo = new File(Paths.cache, `tarja-${id}.jpg`);
    arquivo.write(base64, { encoding: 'base64' });
    return { uri: arquivo.uri, descartar: () => apagarTemporaria(arquivo.uri) };
  };

  const elemento = (
    <View style={estilos.escondido} pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <WebView
        ref={webview}
        source={{ html: htmlDoPintor() }}
        originWhitelist={['about:*']}
        onShouldStartLoadWithRequest={(pedido) => pedido.url.startsWith('about:')}
        onMessage={aoMensagem}
        javaScriptEnabled
        incognito
        cacheEnabled={false}
        setSupportMultipleWindows={false}
        javaScriptCanOpenWindowsAutomatically={false}
        mixedContentMode="never"
        allowsLinkPreview={false}
        scrollEnabled={false}
        style={estilos.webview}
      />
    </View>
  );
  return { pintar, elemento };
}

const estilos = StyleSheet.create({
  escondido: { position: 'absolute', left: 0, top: 0, width: 1, height: 1, opacity: 0, overflow: 'hidden' },
  webview: { width: 1, height: 1, backgroundColor: 'transparent' },
});
