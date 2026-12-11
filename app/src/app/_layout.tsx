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
import { BebasNeue_400Regular } from '@expo-google-fonts/bebas-neue/400Regular';
import { MetalMania_400Regular } from '@expo-google-fonts/metal-mania/400Regular';
import { Oswald_700Bold } from '@expo-google-fonts/oswald/700Bold';
// Fontes do nome da marca de 09/12: um peso de cada, pelo caminho do peso (como as de cima).
import { Anton_400Regular } from '@expo-google-fonts/anton/400Regular';
import { ArchivoBlack_400Regular } from '@expo-google-fonts/archivo-black/400Regular';
import { BlackOpsOne_400Regular } from '@expo-google-fonts/black-ops-one/400Regular';
import { Graduate_400Regular } from '@expo-google-fonts/graduate/400Regular';
import { PermanentMarker_400Regular } from '@expo-google-fonts/permanent-marker/400Regular';
import { RussoOne_400Regular } from '@expo-google-fonts/russo-one/400Regular';
import { SairaExtraCondensed_700Bold } from '@expo-google-fonts/saira-extra-condensed/700Bold';
import { UnifrakturMaguntia_400Regular } from '@expo-google-fonts/unifrakturmaguntia/400Regular';
// As quatro de 10/12 (Elegante, Arredondada, Futurista e Quadrinhos), do mesmo jeito.
import { Bangers_400Regular } from '@expo-google-fonts/bangers/400Regular';
import { Orbitron_800ExtraBold } from '@expo-google-fonts/orbitron/800ExtraBold';
import { PlayfairDisplay_900Black } from '@expo-google-fonts/playfair-display/900Black';
import { Righteous_400Regular } from '@expo-google-fonts/righteous/400Regular';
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
import { TemaProvider, useTema } from '../tema/TemaProvider';
import { AvisoProvider } from '../ui/Aviso';
import { capturaDoGatilho } from '../ui/focoDaFolha';

SplashScreen.preventAutoHideAsync().catch(() => undefined);

// O index.html do export sai em inglês; leitor de tela e tradutor do navegador precisam saber que é português.
if (Platform.OS === 'web' && typeof document !== 'undefined') {
  document.documentElement.lang = 'pt-BR';
}

export default function Raiz() {
  const [fontesProntas, erroFontes] = useFonts({
    Geist_400Regular,
    Geist_500Medium,
    Geist_600SemiBold,
    Geist_700Bold,
    GeistMono_500Medium,
    GeistMono_600SemiBold,
    MetalMania_400Regular,
    BebasNeue_400Regular,
    Oswald_700Bold,
    Anton_400Regular,
    ArchivoBlack_400Regular,
    SairaExtraCondensed_700Bold,
    RussoOne_400Regular,
    BlackOpsOne_400Regular,
    UnifrakturMaguntia_400Regular,
    PermanentMarker_400Regular,
    Graduate_400Regular,
    PlayfairDisplay_900Black,
    Righteous_400Regular,
    Orbitron_800ExtraBold,
    Bangers_400Regular,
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
  return (
    <View testID="raiz-do-tema" style={{ flex: 1, backgroundColor: cores.fundo }} {...capturaDoGatilho}>
      <StatusBar style={modo === 'ESCURO' ? 'light' : 'dark'} />
      <BarraDeTituloPwa>
        <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: cores.fundo } }} />
        <BarraAtualizacaoPwa />
      </BarraDeTituloPwa>
    </View>
  );
}
