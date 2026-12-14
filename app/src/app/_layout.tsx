import { GestureHandlerRootView } from 'react-native-gesture-handler';
import '../../global.css';
import { PortalHost } from '@rn-primitives/portal';
// Só os pesos usados (o import pela raiz do pacote levaria os 18 pesos da Geist para o bundle).
import { Geist_400Regular } from '@expo-google-fonts/geist/400Regular';
import { Geist_500Medium } from '@expo-google-fonts/geist/500Medium';
import { Geist_600SemiBold } from '@expo-google-fonts/geist/600SemiBold';
import { Geist_700Bold } from '@expo-google-fonts/geist/700Bold';
// Geist Mono só nos números (visual-ponytail, 17/11): cargas, kcal, repetições e indicadores alinhados em colunas.
import { GeistMono_500Medium } from '@expo-google-fonts/geist-mono/500Medium';
import { GeistMono_600SemiBold } from '@expo-google-fonts/geist-mono/600SemiBold';
import { useFonts } from 'expo-font';
import { Stack, usePathname } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { Platform, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { tituloDaPagina } from '../dominio/telas';
import { BarraAtualizacaoPwa } from '../pwa/BarraAtualizacaoPwa';
import { BarraDeTituloPwa } from '../pwa/BarraDeTituloPwa';
import { iniciarPwaWeb, sincronizarThemeColorWeb } from '../pwa/estadoPwa';
import { SessaoProvider, useSessao } from '../sessao/SessaoProvider';
import { carregarFamilia } from '../tema/fontesDaMarca';
import { TemaProvider, useTema } from '../tema/TemaProvider';
import { AvisoProvider } from '../ui/Aviso';
import { ComFaixaDeAtualizacao } from '../ui/FaixaDeAtualizacao';
import { capturaDoGatilho } from '../ui/focoDaFolha';
import { FAMILIAS } from '../ui/MarcaTitulo';

SplashScreen.preventAutoHideAsync().catch(() => undefined);

// O index.html do export sai em inglês; leitor de tela e tradutor do navegador precisam saber que é português.
if (Platform.OS === 'web' && typeof document !== 'undefined') {
  document.documentElement.lang = 'pt-BR';
}

export default function Raiz() {
  // Só as 6 do texto seguram a abertura; as 15 do nome da marca carregam quando aparecem (`tema/fontesDaMarca`).
  const [fontesProntas, erroFontes] = useFonts({
    Geist_400Regular,
    Geist_500Medium,
    Geist_600SemiBold,
    Geist_700Bold,
    GeistMono_500Medium,
    GeistMono_600SemiBold,
  });

  useEffect(() => {
    if (fontesProntas || erroFontes) {
      SplashScreen.hideAsync().catch(() => undefined);
    }
  }, [fontesProntas, erroFontes]);

  if (!fontesProntas && !erroFontes) {
    return null;
  }
  return (
    <GestureHandlerRootView style={{flex:1}}><SafeAreaProvider>
      <SessaoProvider>
        <TemaProvider>
          <AvisoProvider>
            <Conteudo />
            <PortalHost />
          </AvisoProvider>
        </TemaProvider>
      </SessaoProvider>
    </SafeAreaProvider></GestureHandlerRootView>
  );
}

function Conteudo() {
  const { cores, modo, preferencias } = useTema();
  // Web: `color-scheme` na raiz faz o navegador desenhar barras de rolagem (e as folhas, que são portais) no escuro.
  const barrasEscuras = modo === 'ESCURO' && preferencias.barrasEscuras;
  useEffect(() => {
    if (Platform.OS !== 'web') return;
    document.documentElement.style.colorScheme = barrasEscuras ? 'dark' : 'light';
  }, [barrasEscuras]);
  useEffect(() => iniciarPwaWeb(), []);
  useEffect(() => {
    sincronizarThemeColorWeb(cores.fundo);
  }, [cores.fundo]);
  // Título da aba do navegador: "Tela · Consultoria" (antes era sempre "Treinos", e várias abas abertas se confundiam).
  const caminho = usePathname();
  const { marca } = useSessao();
  useEffect(() => {
    // A loja pública põe o próprio título (a marca é a da página, não a de quem está logado).
    if (Platform.OS !== 'web' || caminho.startsWith('/loja/')) return;
    document.title = tituloDaPagina(caminho, marca?.nome);
  }, [caminho, marca?.nome]);
  // A fonte do nome da marca da sessão começa a carregar assim que a marca chega (depois do login): o menu a usa direto.
  const fonteDaMarca = marca ? FAMILIAS[marca.fonteTitulo] : undefined;
  useEffect(() => {
    void carregarFamilia(fonteDaMarca);
  }, [fonteDaMarca]);
  return (
    <View testID="raiz-do-tema" style={{ flex: 1, backgroundColor: cores.fundo }} {...capturaDoGatilho}>
      <StatusBar style={modo === 'ESCURO' ? 'light' : 'dark'} />
      <BarraDeTituloPwa>
        <ComFaixaDeAtualizacao>
          <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: cores.fundo } }} />
        </ComFaixaDeAtualizacao>
        <BarraAtualizacaoPwa />
      </BarraDeTituloPwa>
    </View>
  );
}
