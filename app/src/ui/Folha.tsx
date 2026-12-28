import Animated, { Easing, useAnimatedStyle, useSharedValue, withSpring, withTiming } from 'react-native-reanimated';
import { Gesture, GestureDetector, GestureHandlerRootView } from 'react-native-gesture-handler';
import { scheduleOnRN } from 'react-native-worklets';
import { useMovimentoReduzido } from './useMovimentoReduzido';
import { X } from 'lucide-react-native';
import { PortalHost } from '@rn-primitives/portal';
import { useEffect, useCallback, useId, useLayoutEffect, useMemo, useRef, useState, type ReactNode, type RefObject } from 'react';
import { KeyboardAvoidingView, Modal, Platform, Pressable, StyleSheet, useWindowDimensions, View, type ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useTema } from '../tema/TemaProvider';
import { espaco, LARGURA_FOLHA_LARGA, LARGURA_MENU_LATERAL, LINHA_DA_FAIXA, RAIO, VEU } from '../tema/tokens';
import { cancelarConfirmacaoDoTopo, marcarFolhaDoTopoFechando, useFolhaNoHistorico } from './historicoDasFolhas';
import { ajusteDoRodape } from './ancoraDoRodape';
import { ComMargemDaJanela, TEXTO_NEUTRO_DA_ATUALIZACAO, useEmTroca } from './FaixaDeAtualizacao';
import { capturaDoGatilho, useDevolverFocoNoNativo } from './focoDaFolha';
import { IconeBotao } from './IconeBotao';
import { RodapeDeAcoes } from './LinhaDeAcoes';
import { PortalDaFolha, usePortalDaFolha } from './portalDaFolha';
import { RolagemComTopo } from './RolagemComTopo';
import { useRegistroDoRodapeDaFolha } from './rodapeFixoDaPagina';
import { useTecladoDaWeb } from './tecladoDaWeb';
import { Texto } from './Texto';

/**
 * Larguras das folhas no PC: pequena (600, padrão) para formulário simples (convite, confirmação); média
 * (`LARGURA_FOLHA_LARGA`) para escolha entre opções, resultado e editores com lista; conteúdo grande (`LARGURA_EDITOR`).
 */
export const LARGURA_FOLHA = 600;
/**
 * Painel lateral (filtros, `docs/planos/filtros-laterais.md` D3): 460 px no PC, entre os 400 e 480 do guia; cabe o rodapé
 * "Limpar filtros · Cancelar · Aplicar filtros" numa linha com a margem de 24 px.
 */
export const LARGURA_PAINEL_LATERAL = 460;
/** Entrada do painel lateral (D1: curta e discreta); com movimento reduzido não há animação. */
const DURACAO_DA_ENTRADA = 180;

/**
 * Esc na web: o `Modal` do react-native-web fecha no `keyup` do Esc, e a camada por cima da Folha que trata a tecla (a
 * confirmação, o balão do ⓘ ou do gráfico, a lista de um campo, o arraste) fecha já no `keydown` e o marca como tratado
 * (`preventDefault`). Sem olhar isso, o `keyup` desse mesmo Esc chegava ao Modal da Folha de baixo e a fechava junto. Vale
 * o primeiro `keydown` do toque: segurar o Esc repete o `keydown`, e a repetição (a camada de cima já fechou) não solta a
 * Folha. Na captura da `window`, antes de todos; o `defaultPrevented` é lido no `keyup`, com o `keydown` já tratado. Menu
 * ou escolha que é outro `Modal` por cima não precisa disto: só o `Modal` de cima ouve o `keyup`.
 */
let escDoToque: KeyboardEvent | null = null;
let escTratado = false;
if (Platform.OS === 'web' && typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
  window.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !e.repeat) escDoToque = e; }, true);
  window.addEventListener('keyup', (e) => {
    if (e.key !== 'Escape') return;
    escTratado = !!escDoToque?.defaultPrevented;
    escDoToque = null;
  }, true);
}
/** O Esc do `keyup` em curso já foi tratado por uma camada de cima (a confirmação, o balão, o arraste). */
export const escDeOutraCamada = () => escTratado;

export { usePortalDaFolha, type PortalDaFolhaValor } from './portalDaFolha';

interface Props {
  visivel: boolean;
  titulo: string;
  /**
   * Linha menor sob o título, na mesma faixa (11/12, o registro aberto da lista de treinos concluídos: "Segunda · Costas ·
   * 19/10/2026"). Entra também no nome do diálogo ("título, subtítulo").
   */
  subtitulo?: string;
  /** Peça à esquerda do título, na faixa (a foto ou as iniciais da pessoa, como no registro do treino). */
  iconeDoTitulo?: ReactNode;
  aoFechar: () => void;
  /**
   * O que o ✕ faz, quando é mais do que fechar esta folha: a de detalhe aberta por cima de uma lista fecha as duas (a volta à
   * lista é o ← do `iconeDoTitulo`). Esc, voltar e o toque fora continuam no `aoFechar`.
   */
  aoFecharNoX?: () => void;
  children: ReactNode;
  /** Botões fixos no rodapé (fora da rolagem), a ação principal por último; arranjo do `RodapeDeAcoes`. */
  rodape?: ReactNode;
  /** Situação ou mensagem do rodapé (erro ao salvar, status): à esquerda das ações no PC, acima delas no celular. */
  statusDoRodape?: ReactNode;
  /** Ação do cabeçalho, ao lado do X (ex.: menu ⋯); fica fixa enquanto o conteúdo rola. */
  acaoNoTopo?: ReactNode;
  /** Faixa fixa logo abaixo do cabeçalho, fora da rolagem (ex.: o aviso da prévia "Ver como o aluno"). */
  faixa?: ReactNode;
  /** Largura no PC (centralizada); padrão `LARGURA_FOLHA` (600). A média é `LARGURA_FOLHA_LARGA`; conteúdo grande (pasta com planos e registros) usa `LARGURA_EDITOR`. */
  largura?: number;
  /**
   * Painel lateral (filtros): no PC entra pela direita com a altura da janela (`LARGURA_PAINEL_LATERAL`), sem arrastar,
   * com o rodapé no pé; no celular é a folha de baixo de sempre, que já ocupa a largura. `largura` vale no lugar da padrão
   * (o "Ver treino" usa 560).
   */
  lateral?: boolean;
  /**
   * Folha de detalhe (com `lateral`): no PC abre onde a preferência "Detalhes abrem" manda, na lateral (padrão) ou no centro,
   * com `LARGURA_FOLHA_LARGA` e véu; sem `lateral`, "Na lateral" mantém a folha central de sempre. Lida
   * ao abrir: trocar a preferência com a folha aberta vale na próxima. No celular não muda nada. O painel de filtros não a usa.
   */
  detalhe?: boolean;
  /** No celular ocupa a tela inteira (editor longo, como o do perfil de acesso), com o rodapé no pé; no PC não muda nada. */
  telaCheiaNoCelular?: boolean;
  /** Ocupa toda a janela quando a edição precisa manter a prévia e as ações à vista também em paisagem. */
  telaCheiaNaJanela?: boolean;
  /**
   * Com `telaCheiaNoCelular`: o corpo estica até o rodapé (o filho pode ter `flex: 1` e medir a altura que sobra), como o
   * "Ajustar foto" do aluno, em que a foto ocupa o que sobra e nada rola. Sem ela, nada muda.
   */
  corpoQuePreenche?: boolean;
  /**
   * Coluna à direita do corpo, fora da rolagem dele (com a própria rolagem e largura, de quem passa): o painel "Filtros" da
   * folha "Escolher exercício" com espaço (`dominio/painelDeFiltrosDaEscolha`). Com ela, o corpo vira a coluna flexível
   * de uma linha; sem ela, a folha é a de sempre. A coluna existe só na folha centralizada.
   */
  aoLado?: ReactNode;
  /**
   * Web: reserva a faixa da barra de rolagem dos dois lados do corpo (`scrollbar-gutter: stable both-edges`, 16/12), para a
   * largura do corpo não mudar quando a barra aparece. Para folha cujo conteúdo decide colunas pela largura medida (a lista
   * de compras piscava: a barra tirava ~15 px, as colunas mudavam, o conteúdo encolhia e a barra sumia).
   */
  reservarBarra?: boolean;
}

/**
 * Painel por cima da tela: centralizado no PC, folha que sobe de baixo no celular. Usado para escolher da
 * biblioteca, aplicar receita e formulários curtos. Fecha no X, tocando fora ou no voltar do Android. Para o leitor
 * de tela é um diálogo modal com o nome do título; na web o foco entra no primeiro controle do conteúdo e, ao fechar,
 * volta a quem abriu a folha; no celular, com leitor de tela, também volta (`ui/focoDaFolha.ts`).
 */
export function Folha({ visivel, titulo, subtitulo, iconeDoTitulo, aoFechar, aoFecharNoX, children, rodape, statusDoRodape, largura, acaoNoTopo, faixa, lateral, detalhe, telaCheiaNoCelular, telaCheiaNaJanela, corpoQuePreenche, aoLado, reservarBarra }: Props) {
  // Quem estava com o foco ao abrir (web). Ao fechar, o foco volta para ele (C3): na hora em que o painel sai (a folha
  // inteira deixou a tela) e de novo no `onDismiss`, quando a camada do Modal some. Antes disso a trava de foco do Modal,
  // que fica um render a mais depois do `visible={false}`, puxaria o foco de volta para dentro.
  const quemAbriuRef = useRef<HTMLElement | null>(null);
  // Marca antes do `aoFechar`: no celular o diálogo que nascer neste toque não pode ir para dentro desta Folha.
  const fechar = useCallback(() => {
    marcarFolhaDoTopoFechando();
    aoFechar();
  }, [aoFechar]);
  // O voltar com uma confirmação por cima fecha só a confirmação.
  const voltar = useCallback(() => { if (!cancelarConfirmacaoDoTopo()) fechar(); }, [fechar]);
  // Folha aberta de dentro do painel de filtros (a lista "Situação"): o painel já escurece a tela, um segundo véu escureceria
  // duas vezes. As outras folhas aninhadas do sistema seguem como antes até haver captura de cada uma.
  const dentroDeOutra = usePortalDaFolha()?.lateral === true;
  // Na web o `onRequestClose` só vem do Esc (o `keyup` que o Modal ouve); o Esc que outra camada já tratou não fecha esta.
  const aoPedirParaFechar = Platform.OS === 'web' ? () => { if (!escDeOutraCamada()) voltar(); } : voltar;
  return <Modal ref={semPapelNoModal} transparent visible={visivel} animationType="none" onRequestClose={aoPedirParaFechar} onDismiss={() => devolverFoco(quemAbriuRef)}>
    {/* O Modal cobre a faixa "Estamos atualizando": a folha usa a margem segura da janela inteira. */}
    {visivel ? <ComMargemDaJanela><Painel titulo={titulo} subtitulo={subtitulo} iconeDoTitulo={iconeDoTitulo} aoFechar={fechar} aoFecharNoX={aoFecharNoX} aoVoltar={voltar} rodape={rodape} statusDoRodape={statusDoRodape} largura={largura} acaoNoTopo={acaoNoTopo} faixa={faixa} lateral={lateral} detalhe={detalhe} telaCheiaNoCelular={telaCheiaNoCelular} telaCheiaNaJanela={telaCheiaNaJanela} corpoQuePreenche={corpoQuePreenche} aoLado={aoLado} reservarBarra={reservarBarra} semVeu={dentroDeOutra} quemAbriuRef={quemAbriuRef}>{children}</Painel></ComMargemDaJanela> : null}
  </Modal>;
}

/**
 * O diálogo é o painel (C3). Na web o `Modal` do react-native-web também põe `role=dialog` e `aria-modal`, sem nome, na
 * camada de tela cheia em volta: o leitor de tela anunciava dois diálogos. O `ref` do `Modal` é essa camada; o papel
 * sai dela e volta a sair quando o react-native-web o repõe (ao empilhar outra folha por cima e tirá-la).
 */
export function semPapelNoModal(modal: Modal | null) {
  if (Platform.OS !== 'web' || typeof MutationObserver === 'undefined' || !modal) return;
  const no = modal as unknown as HTMLElement;
  const limpar = () => {
    if (no.hasAttribute('role')) no.removeAttribute('role');
    if (no.hasAttribute('aria-modal')) no.removeAttribute('aria-modal');
  };
  limpar();
  const observador = new MutationObserver(limpar);
  observador.observe(no, { attributes: true, attributeFilter: ['role', 'aria-modal'] });
  return () => observador.disconnect();
}

function devolverFoco(quemAbriuRef: RefObject<HTMLElement | null>) {
  const alvo = quemAbriuRef.current;
  // Fechar esta folha abrindo outro diálogo ("Mover para" → Aceitar): o foco já está nele e fica lá. Já o diálogo que
  // contém quem abriu (a Folha mãe, com esta por cima) não conta: o foco volta ao gatilho dentro dela.
  const atual = typeof document === 'undefined' ? null : document.activeElement;
  const dialogoDoFoco = atual?.closest?.('[role="dialog"], [role="alertdialog"]');
  if (!alvo?.isConnected || (dialogoDoFoco && !dialogoDoFoco.contains(alvo))) return;
  alvo.focus();
}

/** Arraste no cabeçalho para preservar a rolagem e os campos dentro do conteúdo: no PC move a folha, no celular fecha. */
function Painel({titulo,subtitulo,iconeDoTitulo,aoFechar,aoFecharNoX,aoVoltar,children,rodape,statusDoRodape,largura:larguraPedida,acaoNoTopo,faixa,lateral:lateralPedida,detalhe,telaCheiaNoCelular,telaCheiaNaJanela,corpoQuePreenche,aoLado,reservarBarra,semVeu,quemAbriuRef}:Omit<Props,'visivel'> &{ aoVoltar: () => void; semVeu: boolean; quemAbriuRef: RefObject<HTMLElement | null> }) {
  const { cores, bordas, preferencias } = useTema();
  const { width, height } = useWindowDimensions();
  // "Detalhes abrem" lido ao abrir (a folha "Aparência e preferências" é ela mesma um detalhe: não pula de lugar ao escolher).
  // `preferencias?.`: só a folha de detalhe lê, e os testes de outras folhas não a simulam.
  const [noCentro] = useState(() => !!detalhe && preferencias?.detalhesAbrem === 'CENTRO');
  // A margem de baixo vale em todas as plataformas: no Android com edge-to-edge (SDK 57) o `Modal` desenha por baixo dos
  // botões de navegação, e é esta folga que mantém o painel e o rodapé (botões) acima deles.
  const margem = useSafeAreaInsets();
  // A faixa da troca de versão fica atrás do Modal: a linha no topo da folha explica o salvar que está demorando.
  const emTroca = useEmTroca();
  const centralizado = !telaCheiaNaJanela && width >= LARGURA_MENU_LATERAL;
  // Detalhe no centro (só no PC): janela de `LARGURA_FOLHA_LARGA`, no lugar da lateral ou da de 600.
  const centroDoDetalhe = centralizado && noCentro;
  const lateral = !!lateralPedida && !centroDoDetalhe;
  const largura = centroDoDetalhe ? LARGURA_FOLHA_LARGA : larguraPedida;
  // Painel lateral no PC (no celular a folha de baixo já serve: ocupa a largura, topo e rodapé fixos).
  const aDireita = centralizado && !!lateral;
  // No centro (PC), com ou sem `largura`, a folha tem a altura do conteúdo até 90% da janela e só o corpo rola (25/11: a
  // altura fixa deixava um vão entre o último campo e o rodapé no monitor alto). O painel lateral e a tela cheia do celular
  // têm a altura da janela: ali o corpo ocupa o que sobra, para o rodapé ficar no pé.
  const telaCheia = telaCheiaNaJanela || (!centralizado && !!telaCheiaNoCelular);
  const alturaFixa = aDireita || telaCheia;
  // Corpo em linha com a coluna `aoLado` (só na folha centralizada). A rolagem fica sempre como o primeiro filho da área:
  // abrir e fechar a coluna não remonta a lista nem perde a rolagem e o foco dela.
  const emLinha = aoLado !== undefined && centralizado && !aDireita;
  const reduzido = useMovimentoReduzido();
  // Web do celular: o teclado só encolhe a área visível; a folha encolhe junto (o rodapé fica acima dele e a rolagem do
  // corpo traz o campo focado de volta). Teclado fechado = 0, nada muda. No nativo é o `KeyboardAvoidingView`.
  const tecladoDaWeb = useTecladoDaWeb();
  const portal = useId();
  const [elementoPortal, setElementoPortal] = useState<HTMLElement | null>(null);
  const hostDoPortal = useRef<View | null>(null);
  const guardarElementoPortal = useCallback((no: View | null) => {
    hostDoPortal.current = no;
    setElementoPortal(Platform.OS === 'web' ? (no as unknown as HTMLElement | null) : null);
  }, []);
  const valorPortal = useMemo(() => ({ nome: portal, elemento: elementoPortal, lateral: !!lateral }), [portal, elementoPortal, lateral]);
  useFolhaNoHistorico(aoVoltar, valorPortal);
  useDevolverFocoNoNativo();
  const conteudo = useRef<View>(null);
  const fechar = useRef<View>(null);
  // Folha centralizada (PC): o erro ou status do rodapé que aparece, some ou cresce faz a folha crescer só para cima, e a
  // ação não sai do lugar (P4; `ui/ancoraDoRodape.ts`). Medido no layout effect, antes da pintura: o `onLayout` da web
  // chega depois (ResizeObserver + setTimeout) e a ação pularia um quadro. No nativo (tablet) fica centralizada como antes.
  const rodapeRef = useRef<View>(null);
  const medidas = useRef<{ rodape: number; painel: number } | null>(null);
  const [ajuste, setAjuste] = useState(0);
  // Celular: o rodapé informa onde está para o toast subir acima das ações (inerte na web, que sonda o DOM).
  const medirRodape = useRegistroDoRodapeDaFolha(portal, !!(rodape || statusDoRodape), rodapeRef, hostDoPortal);
  const aoMedirLayout = Platform.OS === 'web' ? undefined : medirRodape;
  const ancorar = Platform.OS === 'web' && centralizado && !aDireita;
  useLayoutEffect(() => {
    const rodape = rodapeRef.current as unknown as HTMLElement | null;
    const painel = rodape?.parentElement;
    const fundo = painel?.parentElement;
    if (!ancorar || !rodape || !painel || !fundo) {
      medidas.current = null;
      setAjuste(0);
      return;
    }
    const agora = { rodape: rodape.offsetHeight, painel: painel.offsetHeight };
    const antes = medidas.current ?? agora;
    medidas.current = agora;
    const folga = fundo.clientHeight - 2 * espaco(2) - agora.painel;
    setAjuste((atual) => ajusteDoRodape({ ajuste: atual, deltaRodape: agora.rodape - antes.rodape, deltaPainel: agora.painel - antes.painel, folga }));
    // O rodapé, o status e o corpo chegam como elementos novos a cada render de quem abriu: mede de novo a cada um.
  }, [ancorar, rodape, statusDoRodape, children, width, height]);
  // Entrada só do painel lateral (D1 de filtros-laterais): desliza da direita e o véu clareia em `DURACAO_DA_ENTRADA`.
  // Com movimento reduzido nasce pronto. A saída é imediata: o foco volta a quem abriu sem esperar animação (D8).
  const animarEntrada = aDireita && !reduzido;
  const entrada = useSharedValue(animarEntrada ? 0 : 1);
  useEffect(() => {
    entrada.set(animarEntrada ? withTiming(1, { duration: DURACAO_DA_ENTRADA, easing: Easing.out(Easing.cubic) }) : 1);
  }, [animarEntrada, entrada]);
  const veuDaEntrada = useAnimatedStyle(() => ({ opacity: entrada.get() }));
  // O deslocamento vertical serve ao arrastar-para-fechar no celular; o horizontal, ao mover a folha no PC.
  const deslocamento = useSharedValue(0);
  const altura = useSharedValue(height * 0.88);
  // No PC o painel também anda para os lados: o cabeçalho é a alça para mover a folha e ver o que está por trás dela.
  const deslocamentoX = useSharedValue(0);
  // A tela segue montada ao cruzar 768 px: a folha movida no PC não pode levar o deslocamento para a folha de baixo.
  useEffect(() => {
    if (centralizado) return;
    deslocamentoX.set(0);
    deslocamento.set(0);
  }, [centralizado, deslocamentoX, deslocamento]);
  const baseX = useSharedValue(0);
  const baseY = useSharedValue(0);
  const larguraDoPainel = useSharedValue(largura ?? LARGURA_FOLHA);
  // Na web, transform mesmo em zero cria uma camada. No monitor 21:9 essa camada pintava o painel cortado. Em repouso
  // vai `transform: []` (vira `''` e tira o inline): `{}` não serve, porque a web do reanimated junta o estilo novo ao
  // anterior e deixava o último quadro da animação no elemento (o painel parava a 0,7 px da borda).
  const web = Platform.OS === 'web';
  const movimento = useAnimatedStyle(() => {
    const x = deslocamentoX.get() + (1 - entrada.get()) * (largura ?? LARGURA_PAINEL_LATERAL);
    const y = deslocamento.get();
    if (web && x === 0 && y === 0) return { transform: [] };
    return { transform: [{ translateX: x }, { translateY: y }] };
  });
  // O cabeçalho nunca sai da janela: sobram ao menos 64 px na horizontal e a barra de título na vertical.
  const mover=Gesture.Pan().enabled(centralizado && !aDireita).minDistance(4)
    .onStart(()=>{baseX.set(deslocamentoX.get());baseY.set(deslocamento.get());})
    .onUpdate(evento=>{
      const folgaX=(width+larguraDoPainel.get())/2-64;
      const topo=-(height-altura.get())/2-ajuste;
      const base=(height+altura.get())/2-48-ajuste;
      deslocamentoX.set(Math.min(folgaX,Math.max(-folgaX,baseX.get()+evento.translationX)));
      deslocamento.set(Math.min(base,Math.max(topo,baseY.get()+evento.translationY)));
    });
  const gestoDeFechar=Gesture.Pan().enabled(Platform.OS !== 'web' && !centralizado)
    .activeOffsetY(10)
    .onUpdate(evento=>{deslocamento.set(Math.max(0,evento.translationY));})
    .onEnd(evento=>{
      if (evento.translationY > altura.get()*0.3 || evento.velocityY > 1000) {
        scheduleOnRN(aoFechar);
      } else deslocamento.set(reduzido ? 0 : withSpring(0,{damping:18,stiffness:260}));
    });
  // Decidido ao abrir: girar a tela depois não move o foco de novo.
  const [focarConteudo] = useState(centralizado);
  // Lido no primeiro render, antes de o foco entrar aqui (um campo com `autoFocus` já o pega no commit). O `Modal` da
  // web também guarda quem tinha o foco, mas só depois disso: ao fechar devolvia a um controle que saiu da tela (`body`).
  const [quemAbriu] = useState(() => (web ? (document.activeElement as HTMLElement | null) : null));
  useEffect(() => {
    quemAbriuRef.current = quemAbriu;
    return () => devolverFoco(quemAbriuRef);
  }, [quemAbriu, quemAbriuRef]);
  useEffect(() => {
    if (Platform.OS !== 'web') return;
    // O foco entra no primeiro controle do conteúdo (campo ou botão); sem nenhum, no X de fechar. Nunca no fundo.
    // Na folha de baixo (celular) o foco vai ao X: focar um campo abriria o teclado por cima da lista.
    const raiz = focarConteudo ? (conteudo.current as unknown as HTMLElement | null) : null;
    const primeiro = raiz?.querySelector?.<HTMLElement>('input, textarea, select, button, a[href], [tabindex="0"]');
    const alvo = primeiro ?? (fechar.current as unknown as HTMLElement | null)?.querySelector?.<HTMLElement>('button, [tabindex="0"]');
    alvo?.focus?.();
  }, [focarConteudo]);
  return (
    <PortalDaFolha.Provider value={valorPortal}>
    <GestureHandlerRootView style={{flex:1}} {...capturaDoGatilho}>
      <KeyboardAvoidingView style={[estilos.fundoArea, tecladoDaWeb ? { paddingBottom: tecladoDaWeb } : null]} behavior={Platform.OS === 'web' ? undefined : 'padding'}>
      <View style={[estilos.fundo, (semVeu || aDireita) && estilos.semVeu, aDireita ? [estilos.fundoLateral, { paddingTop: margem.top }] : centralizado ? estilos.fundoCentral : estilos.fundoInferior]}>
        {/* Véu em camada própria: a opacidade no fundo apagaria o painel junto. */}
        {aDireita && !semVeu ? <Animated.View style={[StyleSheet.absoluteFill, estilos.veu, veuDaEntrada]} pointerEvents="none" /> : null}
        {web
          // Na web o fundo não entra no Tab nem na trava de foco do Modal, que o escolhia ao dar a volta (o X e o Esc
          // fecham pelo teclado); clicar fora continua fechando.
          ? <View style={StyleSheet.absoluteFill} aria-hidden {...({ onClick: aoFechar } as object)} />
          : <Pressable style={StyleSheet.absoluteFill} onPress={aoFechar} accessibilityLabel="Fechar painel" importantForAccessibility="no-hide-descendants" />}
        <Animated.View
          onLayout={evento => { altura.set(evento.nativeEvent.layout.height); larguraDoPainel.set(evento.nativeEvent.layout.width); aoMedirLayout?.(); }}
          accessibilityViewIsModal
          role="dialog"
          aria-modal
          aria-label={subtitulo ? `${titulo}, ${subtitulo}` : titulo}
          style={[
            estilos.painel, movimento,
            aDireita
              ? [estilos.painelLateral, largura ? { width: largura } : null, { borderLeftWidth: bordas.bloco }]
              : centralizado
                ? [estilos.painelCentral, largura ? { width: largura } : null, ajuste ? { top: ajuste } : null]
                : [estilos.painelInferior, { paddingBottom: margem.bottom }, telaCheia ? [estilos.painelTelaCheia, { paddingTop: margem.top }] : null],
            { backgroundColor: cores.superficie, borderColor: cores.divisor },
            aDireita ? null : { borderWidth: bordas.bloco },
          ]}>
          {/* Faixa do título (reunião de 29/10): o topo da folha se separa do conteúdo, como nos cartões; o X tem moldura,
              como as ações na faixa do exercício (protótipo de 30/10). */}
          <View style={[estilos.topo, { backgroundColor: cores.superficie3, borderBottomColor: cores.bordaCampo }]}>
            {/* A alça é só a área do título: arrastar a partir do X ou do menu ⋯ não move nem fecha a folha. */}
            <GestureDetector gesture={centralizado ? mover : gestoDeFechar}><View style={[estilos.alca, centralizado && !aDireita && estilos.topoArrastavel, iconeDoTitulo ? estilos.alcaComIcone : null]}>
              {iconeDoTitulo}
              {subtitulo ? (
                <View style={estilos.titulos}>
                  <Texto variante="bloco" nivel={2} numberOfLines={2}>{titulo}</Texto>
                  <Texto variante="pequeno" style={estilos.tabular} numberOfLines={2}>{subtitulo}</Texto>
                </View>
              ) : <Texto variante="bloco" nivel={2}>{titulo}</Texto>}
            </View></GestureDetector>
            <View style={estilos.acoesTopo}>
              {acaoNoTopo}
              <View ref={fechar} collapsable={false}><IconeBotao Icone={X} rotulo="Fechar" aoTocar={aoFecharNoX ?? aoFechar} moldura /></View>
            </View>
          </View>
          {/* Região viva sempre montada (só o conteúdo muda), como a da faixa: o leitor de tela anuncia ao aparecer. */}
          <View testID="regiao-da-atualizacao-na-folha" role="status" aria-live="polite" accessibilityLiveRegion="polite">
            {emTroca ? (
              <View testID="atualizacao-na-folha" style={[estilos.faixa, { borderBottomColor: cores.divisor }]}>
                <Texto variante="pequeno">{TEXTO_NEUTRO_DA_ATUALIZACAO}</Texto>
              </View>
            ) : null}
          </View>
          {faixa ? <View style={[estilos.faixa, { borderBottomColor: cores.divisor }]}>{faixa}</View> : null}
          <View ref={conteudo} collapsable={false} style={[estilos.area, alturaFixa && estilos.areaQuePreenche, emLinha && estilos.areaEmLinha]}>
            <RolagemComTopo contentContainerStyle={[estilos.conteudo, aDireita && estilos.conteudoLateral, telaCheia && corpoQuePreenche && estilos.conteudoQuePreenche]} preencher={alturaFixa || emLinha} reservarBarra={reservarBarra}>{children}</RolagemComTopo>
            {emLinha ? aoLado : null}
          </View>
          {rodape || statusDoRodape ? (
            // Marca do rodapé (web: `data-rodape-da-folha`): o `ui/Aviso` mede o topo dele para ficar acima das ações.
            <View ref={rodapeRef} onLayout={aoMedirLayout} style={[estilos.rodape, aDireita && estilos.rodapeLateral, { borderColor: cores.divisor }]} {...({ dataSet: { rodapeDaFolha: 'sim' } } as object)}>
              <RodapeDeAcoes status={statusDoRodape} empilhar={!centralizado}>{rodape}</RodapeDeAcoes>
            </View>
          ) : null}
        </Animated.View>
      </View>
      </KeyboardAvoidingView>
      <View ref={guardarElementoPortal} onLayout={aoMedirLayout} style={StyleSheet.absoluteFill} pointerEvents="box-none"><PortalHost name={portal} /></View>
    </GestureHandlerRootView>
    </PortalDaFolha.Provider>
  );
}

const estilos = StyleSheet.create({
  fundoArea: { flex: 1 },
  fundo: { flex: 1, backgroundColor: VEU },
  semVeu: { backgroundColor: 'transparent' },
  veu: { backgroundColor: VEU },
  fundoCentral: { alignItems: 'center', justifyContent: 'center', padding: espaco(2) },
  fundoInferior: { justifyContent: 'flex-end' },
  fundoLateral: { alignItems: 'flex-end' },
  painel: { overflow: 'hidden' },
  painelCentral: { width: LARGURA_FOLHA, maxWidth: '100%', maxHeight: '90%', borderRadius: RAIO },
  painelInferior: { maxHeight: '88%', borderTopLeftRadius: RAIO, borderTopRightRadius: RAIO },
  painelTelaCheia: { height: '100%', maxHeight: '100%', borderTopLeftRadius: 0, borderTopRightRadius: 0 },
  // Colado à direita e na altura da janela: sem cantos nem bordas onde encosta na janela, só a da esquerda.
  painelLateral: { flex: 1, width: LARGURA_PAINEL_LATERAL, maxWidth: '100%' },
  topo: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingLeft: espaco(2),
    paddingRight: espaco(1.5),
    paddingVertical: espaco(1),
    borderBottomWidth: LINHA_DA_FAIXA,
  },
  // Alça de arrastar no PC: cursor de mão e sem selecionar o título ao puxar.
  // Os tipos do RN só conhecem `auto` e `pointer` no cursor; o react-native-web aceita qualquer valor do CSS.
  topoArrastavel: { cursor: 'grab', userSelect: 'none' } as unknown as ViewStyle,
  // Ocupa a altura toda do cabeçalho (as margens negativas anulam o respiro vertical do `topo`).
  alca: { flex: 1, alignSelf: 'stretch', justifyContent: 'center', marginVertical: -espaco(1), paddingVertical: espaco(1) },
  alcaComIcone: { flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-start', gap: espaco(1.5) },
  titulos: { flexShrink: 1, minWidth: 0, gap: 2 },
  tabular: { fontVariant: ['tabular-nums'] },
  acoesTopo: { flexDirection: 'row', alignItems: 'center', gap: espaco(0.5) },
  faixa: { paddingHorizontal: espaco(2), paddingVertical: espaco(1), borderBottomWidth: 1 },
  // O botão "voltar ao início" do `RolagemComTopo` é absoluto dentro desta área, logo nunca sai do painel.
  area: { flexShrink: 1, minHeight: 0 },
  areaQuePreenche: { flexGrow: 1, flexBasis: 0 },
  areaEmLinha: { flexDirection: 'row' },
  // A folga do topo (16 px) também deixa o anel de foco (2 px + recuo de 2 px) do primeiro controle inteiro.
  conteudo: { padding: espaco(2), gap: espaco(1.5) },
  conteudoQuePreenche: { flexGrow: 1 },
  // Painel lateral no PC: margem de 24 px (D3), também no rodapé, para as bordas fecharem.
  conteudoLateral: { padding: espaco(3) },
  rodape: { padding: espaco(2), borderTopWidth: 1 },
  rodapeLateral: { paddingHorizontal: espaco(3) },
});
