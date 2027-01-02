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
import { useCallback, useEffect, useState } from 'react';
import { Platform, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { AberturaDoApp } from '../abertura/AberturaDoApp';
import { tituloDaPagina } from '../dominio/telas';
import { AtualizacaoDesktop } from '../desktop/AtualizacaoDesktop';
import { BarraJanelaPublicaDesktop } from '../desktop/BarraJanelaPublicaDesktop';
import { rotuloDaJanela } from '../desktop/painelFlutuante';
import { ErrorBoundaryDesktop } from '../desktop/ErrorBoundaryDesktop';
import { BarraAtualizacaoPwa } from '../pwa/BarraAtualizacaoPwa';
import { BarraDeTituloPwa } from '../pwa/BarraDeTituloPwa';
import { invocarComandoDesktop } from '../plataforma/ponteDesktop';
import { iniciarPwaWeb, sincronizarThemeColorWeb } from '../pwa/estadoPwa';
import { trocarIconeDaAba } from '../abertura/festas';
import { useTelaEsperando } from '../roteador/areas';
import { SessaoProvider, useSessao } from '../sessao/SessaoProvider';
import { JanelaDoPainel } from '../treinador/painelFlutuante/JanelaDoPainel';
import { repassarRedeAoNetInfo } from '../ui/redeNaWeb';
import { useFestaAgora } from '../ui/EnfeitesDaFesta';
import { carregarFamilia } from '../tema/fontesDaMarca';
import { TemaProvider, useTema } from '../tema/TemaProvider';
import { AvisoProvider } from '../ui/Aviso';
import { ComFaixaDeAtualizacao } from '../ui/FaixaDeAtualizacao';
import { capturaDoGatilho } from '../ui/focoDaFolha';
import '../ui/focoDoTeclado';
// Anota o link "Escolher plano" do e-mail antes de a guarda redirecionar para a entrada.
import '../dominio/destinoDoLink';
import { FAMILIAS } from '../ui/MarcaTitulo';

SplashScreen.preventAutoHideAsync().catch(() => undefined);

// O index.html do export sai em inglês; leitor de tela e tradutor do navegador precisam saber que é português.
if (Platform.OS === 'web' && typeof document !== 'undefined') {
  document.documentElement.lang = 'pt-BR';
  repassarRedeAoNetInfo(window);
}

// Abertura animada só na abertura a frio (abrir o app, carregar a página): voltar do segundo plano ou navegar entre telas
// não a repete, porque este módulo e a `Raiz` continuam montados. No celular a tela é o componente `AberturaDoApp`; na web
// ela é o HTML do `public/index.html` (fora do `#root`), e o app só avisa quando está pronto (`window.__abertura.pronto`).
let aberturaJaFeita = false;
const ABERTURA_NO_CELULAR = Platform.OS !== 'web';

// Só as 6 do texto seguram a abertura; as 15 do nome da marca carregam quando aparecem (`tema/fontesDaMarca`).
const FONTES = { Geist_400Regular, Geist_500Medium, Geist_600SemiBold, Geist_700Bold, GeistMono_500Medium, GeistMono_600SemiBold };

/** O painel flutuante do app de computador é outra janela com este mesmo pacote: sem sessão, sem rotas e sem a API. */
export default function Raiz() {
  return rotuloDaJanela() === 'painel' ? <RaizDoPainel /> : <RaizDoApp />;
}

function RaizDoPainel() {
  const [fontesProntas, erroFontes] = useFonts(FONTES);
  useEffect(() => {
    void SplashScreen.hideAsync().catch(() => undefined);
  }, []);
  return fontesProntas || erroFontes ? <JanelaDoPainel /> : null;
}

function RaizDoApp() {
  const [fontesProntas, erroFontes] = useFonts(FONTES);
  const [sessaoPronta, setSessaoPronta] = useState(false);
  const [aberturaViva, setAberturaViva] = useState(ABERTURA_NO_CELULAR && !aberturaJaFeita);
  const fontesOk = fontesProntas || !!erroFontes;
  const telaEsperando = useTelaEsperando();
  const pronto = fontesOk && sessaoPronta && !telaEsperando;

  // A abertura nativa só some depois de a tela JS idêntica estar desenhada (sem salto). Sem a tela JS, some com as fontes.
  const esconderAberturaNativa = useCallback(() => SplashScreen.hideAsync().catch(() => undefined), []);
  useEffect(() => {
    if (!aberturaViva && fontesOk) void esconderAberturaNativa();
  }, [aberturaViva, fontesOk, esconderAberturaNativa]);

  // Web: o HTML acelera a animação (se ainda corre) e sai com fade assim que o app está pronto.
  useEffect(() => {
    if (Platform.OS !== 'web' || !pronto) return undefined;
    // Sem o `abertura-inicial.js` (falhou ao carregar), a camada do HTML sairia nunca: tira na mão.
    if (window.__abertura) window.__abertura.pronto();
    else document.getElementById('abertura')?.remove();
    // Desktop: a principal só aparece agora (`inicio.rs`), quando o quadro sem a camada acima chegou à tela (dois quadros).
    // O prazo curto vale onde a janela escondida não desenha (macOS). No navegador a ponte recusa sem efeito.
    let avisado = false;
    const avisar = () => {
      if (avisado) return;
      avisado = true;
      void invocarComandoDesktop<void>('inicio_principal_pronta').catch(() => undefined);
    };
    let quadro = requestAnimationFrame(() => {
      quadro = requestAnimationFrame(avisar);
    });
    const reserva = setTimeout(avisar, 300);
    return () => {
      cancelAnimationFrame(quadro);
      clearTimeout(reserva);
    };
  }, [pronto]);

  const aoTerminarAbertura = useCallback(() => {
    aberturaJaFeita = true;
    setAberturaViva(false);
  }, []);

  return (
    <View style={{ flex: 1 }}>
      {!fontesOk && <BarraJanelaPublicaDesktop />}
      {fontesOk && (
        <GestureHandlerRootView style={{flex:1}}><SafeAreaProvider>
          <SessaoProvider>
            <AvisaSessaoPronta aoMudar={setSessaoPronta} />
            <TemaProvider>
              <AvisoProvider>
                <Conteudo />
                <PortalHost />
              </AvisoProvider>
            </TemaProvider>
          </SessaoProvider>
        </SafeAreaProvider></GestureHandlerRootView>
      )}
      {aberturaViva && (
        <AberturaDoApp pronto={pronto} aoTerminar={aoTerminarAbertura} aoPrimeiroQuadro={esconderAberturaNativa} />
      )}
    </View>
  );
}

/** Diz à abertura quando a sessão deixou de carregar (renovação do login ou perfil salvo). */
function AvisaSessaoPronta({ aoMudar }: { aoMudar: (pronta: boolean) => void }) {
  const { situacao } = useSessao();
  useEffect(() => {
    aoMudar(situacao !== 'carregando');
  }, [situacao, aoMudar]);
  return null;
}

function Conteudo() {
  const { cores, modo, preferencias } = useTema();
  // Web: `color-scheme` na raiz faz o navegador desenhar barras de rolagem (e as folhas, que são portais) no escuro.
  const barrasEscuras = modo === 'ESCURO' && preferencias.barrasEscuras;
  useEffect(() => {
    if (Platform.OS !== 'web') return;
    document.documentElement.style.colorScheme = barrasEscuras ? 'dark' : 'light';
    // A barra fina do `global.css`: clara só no escuro com a preferência desligada.
    document.documentElement.dataset.barras = modo === 'ESCURO' && !barrasEscuras ? 'claras' : 'tema';
  }, [barrasEscuras, modo]);
  useEffect(() => iniciarPwaWeb(), []);
  useEffect(() => {
    sincronizarThemeColorWeb(cores.fundo);
  }, [cores.fundo]);
  // Título da aba do navegador: "Tela · Consultoria" (antes era sempre "Treinos", e várias abas abertas se confundiam).
  const caminho = usePathname();
  const { marca, situacao } = useSessao();
  const festa = useFestaAgora();
  useEffect(() => {
    if (Platform.OS === 'web') trocarIconeDaAba(document, situacao === 'autenticado' ? festa : null);
  }, [situacao, festa]);
  useEffect(() => {
    // A loja pública põe o próprio título (a marca é a da página, não a de quem está logado).
    if (Platform.OS !== 'web' || caminho.startsWith('/loja/')) return;
    // O perfil do profissional e a página da consultoria escrevem o próprio título (com o nome de quem é).
    if (['/profissionais/', '/consultorias/', '/t/'].some((pagina) => caminho.startsWith(pagina))) return;
    // A vitrine de consultorias e a busca de profissionais são de todos: não levam o nome da consultoria de quem está logado.
    document.title = tituloDaPagina(caminho, caminho === '/consultorias' || caminho === '/profissionais' || caminho.startsWith('/reservar') ? null : marca?.nome);
  }, [caminho, marca?.nome]);
  // A fonte do nome da marca da sessão começa a carregar assim que a marca chega (depois do login): o menu a usa direto.
  const fonteDaMarca = marca ? FAMILIAS[marca.fonteTitulo] : undefined;
  useEffect(() => {
    void carregarFamilia(fonteDaMarca);
  }, [fonteDaMarca]);
  return (
    <View testID="raiz-do-tema" style={{ flex: 1, backgroundColor: cores.fundo }} {...capturaDoGatilho}>
      <ErrorBoundaryDesktop>
        <StatusBar style={modo === 'ESCURO' ? 'light' : 'dark'} />
        <BarraJanelaPublicaDesktop caminho={caminho} />
        <BarraDeTituloPwa>
          <ComFaixaDeAtualizacao>
            <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: cores.fundo } }} />
          </ComFaixaDeAtualizacao>
          <BarraAtualizacaoPwa />
        </BarraDeTituloPwa>
      </ErrorBoundaryDesktop>
      {/* Fora do limite de erro: a janela com a tela quebrada continua respondendo ao "Sair" e à atualização. */}
      <AtualizacaoDesktop />
    </View>
  );
}
