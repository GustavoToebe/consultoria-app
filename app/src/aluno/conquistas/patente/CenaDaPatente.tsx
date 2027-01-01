import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { AccessibilityInfo, Modal, Platform, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import Animated, { FadeIn, ReduceMotion, useAnimatedStyle } from 'react-native-reanimated';

import type { EstiloDoElo } from '../../../api/gamificacaoTipos';
import { BOTOES_EM, temposDaPatente, type FaceDaPatente } from '../../../dominio/comemoracaoDaPatente';
import { entrando, parte } from '../../../dominio/desenhoDaPatente';
import { nomeDaPatente } from '../../../dominio/gamificacao';
import { PalcoEscuro, useTema } from '../../../tema/TemaProvider';
import { ALVO_TOQUE, espaco, LUZ_DA_PATENTE } from '../../../tema/tokens';
import { useMargemDaJanela } from '../../../ui/FaixaDeAtualizacao';
import { semPapelNoModal } from '../../../ui/Folha';
import { useFolhaNoHistorico } from '../../../ui/historicoDasFolhas';
import { Texto } from '../../../ui/Texto';
import { useMovimentoReduzido } from '../../../ui/useMovimentoReduzido';
import { vibrar } from '../../../ui/vibrar';
import { PalcoDaPatente } from './PalcoDaPatente';
import { useRelogioDaCena } from './relogio';
import { LARGURA_DA_BARRA, TextosDaSubida } from './TextosDaSubida';

/** A tela da prévia, de onde vêm as medidas. */
const PREVIA = { largura: 390, altura: 792 };
/** Numa janela larga a cena cresce um pouco, não até tomar a tela; numa baixa (celular deitado), encolhe e a tela rola. */
const ESCALAS = [0.55, 1.25] as const;
/** Onde fica o centro do símbolo, na altura; e onde começam os textos, abaixo dele. */
const CENTRO = 0.37;
const TEXTOS_ABAIXO = 142;
const TREMOR_DA_TELA = 7;
const nada = () => undefined;

interface PropsDaTela {
  testID: string;
  /** O nome do diálogo: a frase inteira do que a tela conta. Mudou (o passo seguinte), é lido de novo. */
  falado: string;
  aoFechar: () => void;
  children: ReactNode;
}

/** A tela cheia da gamificação, escura nos dois temas: diálogo modal, com o foco dentro dele; Esc e o voltar fecham. */
export const TelaCheia = (props: PropsDaTela) => <PalcoEscuro><Dialogo {...props} /></PalcoEscuro>;

function Dialogo({ testID, falado, aoFechar, children }: PropsDaTela) {
  const portal = useId();
  useFolhaNoHistorico(aoFechar, { nome: portal, elemento: null });
  // Web: o foco entra no diálogo e volta para onde estava ao fechar.
  const dialogo = useRef<View>(null);
  const [quemAbriu] = useState(() => (Platform.OS === 'web' ? document.activeElement : null));
  useEffect(() => {
    if (Platform.OS === 'web') dialogo.current?.focus();
    else AccessibilityInfo.announceForAccessibility(falado);
  }, [falado]);
  useEffect(() => () => { if (Platform.OS === 'web' && quemAbriu instanceof HTMLElement && quemAbriu.isConnected) quemAbriu.focus(); }, [quemAbriu]);
  return (
    <Modal ref={semPapelNoModal} transparent visible animationType="none" statusBarTranslucent navigationBarTranslucent onRequestClose={aoFechar}>
      <View ref={dialogo} testID={testID} role="dialog" aria-modal aria-label={falado} tabIndex={-1} accessibilityViewIsModal style={estilos.raiz}>{children}</View>
    </Modal>
  );
}

/**
 * A cena da patente dentro da `TelaCheia`: o símbolo antigo racha e quebra, o novo chega com os enfeites. Os botões aparecem
 * em 1,2 s e tocar na tela antes disso pula para o fim: ninguém espera. Com "Reduzir animações" (ou `quieta`), nasce pronta e
 * parada. Sem `fracao`, não há barra.
 */
export function CenaDaPatente({ de, para, estilo, textos, fracao = null, ganho, quieta = false, atras, acoes, aoMostrar, children }: {
  de: FaceDaPatente & { nome: string };
  para: FaceDaPatente;
  /** O desenho do elo que o aluno escolheu. */
  estilo?: EstiloDoElo;
  textos: { antes: string; nome: string; falta: string };
  fracao?: number | null;
  /** A linha de cima, enquanto o símbolo antigo carrega. */
  ganho?: string;
  quieta?: boolean;
  /** Montado atrás do fundo quando os botões aparecem (o cartão que vira imagem). */
  atras?: ReactNode;
  acoes: ReactNode;
  /** Na montagem. */
  aoMostrar?: () => void;
  /** Entra com a última linha dos textos, acima dos botões. */
  children?: ReactNode;
}) {
  const { cores } = useTema();
  const { width, height } = useWindowDimensions();
  const margem = useMargemDaJanela();
  const reduzido = useMovimentoReduzido();
  const parado = reduzido || quieta;
  const tempos = temposDaPatente(para.codigo);
  const [cenaAcabou, setAcabou] = useState(false);
  const [botoesNaTela, setComBotoes] = useState(false);
  // "Reduzir animações" pode ser ligado com a tela aberta: vale na hora.
  const [acabou, comBotoes] = [cenaAcabou || parado, botoesNaTela || parado];
  const [engasgou, setEngasgou] = useState(false);
  const { cena, vida, pular } = useRelogioDaCena({
    fim: tempos.fim, marca: tempos.estoura, parado, continua: true,
    aoMarcar: quieta ? nada : vibrar.sucesso, aoAcabar: () => setAcabou(true), aoEngasgar: () => setEngasgou(true),
  });

  useEffect(() => {
    const espera = setTimeout(() => setComBotoes(true), BOTOES_EM * 1000);
    return () => clearTimeout(espera);
  }, []);
  // Uma vez, na abertura.
  const abertura = useRef(aoMostrar);
  useEffect(() => { abertura.current?.(); }, []);

  const u = Math.min(ESCALAS[1], Math.max(ESCALAS[0], Math.min(width / PREVIA.largura, height / PREVIA.altura)));
  const palco = { cena, vida, tempos, u, x: width / 2, y: Math.max(CENTRO * height, 212 * u + margem.top) };
  const { estoura, tremeATela, carrega, recomeca } = tempos;
  const tremor = useAnimatedStyle(() => {
    const t = cena.get();
    const forca = (t < estoura ? entrando(parte(t, carrega[0], carrega[1] - carrega[0])) * 2.2 : (1 - parte(t, estoura, tremeATela[1] - estoura)) * TREMOR_DA_TELA) * u;
    return { transform: [{ translateX: Math.sin(t * 95) * forca }, { translateY: Math.cos(t * 83) * forca * 0.8 }] };
  });
  const linhaDoGanho = useAnimatedStyle(() => ({ opacity: parte(cena.get(), 0, 0.2) * (1 - parte(cena.get(), estoura - 0.2, 0.2)) }));
  const conteudo = useAnimatedStyle(() => ({ opacity: parte(cena.get(), recomeca[0] + 0.1, 0.3) }));

  return (
    <>
      {comBotoes ? atras : null}
      <View style={[StyleSheet.absoluteFill, { backgroundColor: cores.fundo }]} />
      <ScrollView bounces={false} showsVerticalScrollIndicator={false} contentContainerStyle={{ minHeight: height }}>
        <Animated.View
          onStartShouldSetResponder={() => !acabou}
          onResponderRelease={() => { setComBotoes(true); pular(); }}
          style={[estilos.cena, { paddingTop: palco.y + TEXTOS_ABAIXO * u, paddingBottom: margem.bottom + espaco(2) }, tremor]}
        >
          <PalcoDaPatente palco={palco} de={de} para={para} estilo={estilo} poucas={engasgou || width < 340 || height < 560} acabou={acabou} parado={parado} altura={height} />
          {ganho ? (
            <Animated.View aria-hidden importantForAccessibility="no-hide-descendants" style={[estilos.ganho, { top: Math.max(margem.top + espaco(2), palco.y - 202 * u) }, linhaDoGanho]}>
              <Texto cor={LUZ_DA_PATENTE[para.codigo]} style={estilos.textoDoGanho}>{ganho}</Texto>
            </Animated.View>
          ) : null}
          <TextosDaSubida cena={cena} tempos={tempos} de={de} para={para} nomeAntigo={nomeDaPatente(de)} textos={textos} fracao={fracao} />
          {children ? <Animated.View style={[estilos.conteudo, conteudo]}>{children}</Animated.View> : null}
          <View style={estilos.acoes}>
            {comBotoes ? (
              <Animated.View entering={parado ? undefined : FadeIn.duration(300).reduceMotion(ReduceMotion.System)}>{acoes}</Animated.View>
            ) : null}
          </View>
        </Animated.View>
      </ScrollView>
    </>
  );
}

const estilos = StyleSheet.create({
  raiz: { flex: 1, overflow: 'hidden', outlineWidth: 0 },
  cena: { flexGrow: 1, alignItems: 'center', paddingHorizontal: espaco(3) },
  ganho: { position: 'absolute', left: 0, right: 0, alignItems: 'center' },
  textoDoGanho: { fontSize: 17, lineHeight: 22 },
  conteudo: { alignSelf: 'stretch', alignItems: 'center', gap: espaco(1), marginTop: espaco(2.5) },
  // O lugar dos botões já existe antes deles: nada se mexe quando aparecem.
  acoes: { width: LARGURA_DA_BARRA, maxWidth: '100%', minHeight: 2 * (ALVO_TOQUE + 4) + espaco(1), marginTop: espaco(3) },
});
