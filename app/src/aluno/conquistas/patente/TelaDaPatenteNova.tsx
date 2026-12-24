import { useEffect, useId, useRef, useState, type Ref, type RefObject } from 'react';
import { AccessibilityInfo, Linking, Modal, Platform, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import Animated, { FadeIn, ReduceMotion, useAnimatedStyle } from 'react-native-reanimated';
import type Svg from 'react-native-svg';

import type { PatenteNova } from '../../../api/gamificacaoTipos';
import { dimensoesDoCartao } from '../../../dominio/cartaoDoTreino';
import { BOTOES_EM, fracaoDaBarra, temposDaPatente, textosDaPatente, type FaceDaPatente } from '../../../dominio/comemoracaoDaPatente';
import { entrando, parte } from '../../../dominio/desenhoDaPatente';
import { nomeDaPatente, textoDoXp } from '../../../dominio/gamificacao';
import { primeiroNome } from '../../../dominio/inscricoes';
import { mostrarViaOvertraining } from '../../../dominio/viaOvertraining';
import { semPapelNoModal } from '../../../fotos/VisualizadorDeFotos';
import { useAluno } from '../../../offline/AlunoProvider';
import { logoComoDataUri } from '../../../pdf/logo';
import { useSessao } from '../../../sessao/SessaoProvider';
import { PalcoEscuro, useTema } from '../../../tema/TemaProvider';
import { ALVO_TOQUE, espaco, LUZ_DA_PATENTE } from '../../../tema/tokens';
import { Botao } from '../../../ui/Botao';
import { useMargemDaJanela } from '../../../ui/FaixaDeAtualizacao';
import { useFolhaNoHistorico } from '../../../ui/historicoDasFolhas';
import { Texto } from '../../../ui/Texto';
import { useCarregar } from '../../../ui/useCarregar';
import { useMovimentoReduzido } from '../../../ui/useMovimentoReduzido';
import { vibrar } from '../../../ui/vibrar';
import { textoDoErroDoCartao } from '../../cartao/erroDoCartao';
import { exportarCartao, modosDeSaida, SEM_PERMISSAO_DA_GALERIA } from '../../cartao/exportarCartao';
import { CartaoDaPatenteNova, ID_DO_CARTAO_DA_PATENTE } from './CartaoDaPatenteNova';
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

export interface Subida extends Pick<PatenteNova, 'para' | 'seguinte' | 'xp'> { de: FaceDaPatente & { nome: string }; xpDeHoje?: number }
interface Props { subida: Subida; aoMostrar?: () => void; aoFechar: () => void }

/**
 * A comemoração da patente nova em tela cheia, escura nos dois temas: o símbolo antigo racha e quebra, o novo chega com os
 * enfeites, e a barra recomeça. Os botões aparecem em 1,2 s e tocar na tela antes disso pula para o fim: ninguém espera.
 * Diálogo modal; "Continuar", Esc e o voltar fecham. Com "Reduzir animações", nasce pronta e parada.
 */
export default function TelaDaPatenteNova(props: Props) {
  return <PalcoEscuro><Conteudo {...props} /></PalcoEscuro>;
}

function Conteudo({ subida, aoMostrar, aoFechar }: Props) {
  const { de, para, seguinte, xp, xpDeHoje } = subida;
  const { cores } = useTema();
  const { width, height } = useWindowDimensions();
  const margem = useMargemDaJanela();
  const parado = useMovimentoReduzido();
  const tempos = temposDaPatente(para.codigo);
  const [acabou, setAcabou] = useState(parado);
  const [comBotoes, setComBotoes] = useState(parado);
  const [engasgou, setEngasgou] = useState(false);
  const { cena, vida, pular } = useRelogioDaCena({
    fim: tempos.fim, marca: tempos.estoura, parado, continua: true,
    aoMarcar: vibrar.sucesso, aoAcabar: () => setAcabou(true), aoEngasgar: () => setEngasgou(true),
  });
  const textos = textosDaPatente(para, xp, seguinte);
  const portal = useId();
  useFolhaNoHistorico(aoFechar, { nome: portal, elemento: null });

  useEffect(() => {
    if (parado) return;
    const espera = setTimeout(() => setComBotoes(true), BOTOES_EM * 1000);
    return () => clearTimeout(espera);
  }, [parado]);
  // Uma vez, na abertura: sem o relógio andando, a vibração acompanha o símbolo que já está na tela.
  const abertura = useRef({ parado, falado: textos.falado, aoMostrar });
  useEffect(() => {
    abertura.current.aoMostrar?.();
    if (abertura.current.parado) vibrar.sucesso();
    if (Platform.OS !== 'web') AccessibilityInfo.announceForAccessibility(abertura.current.falado);
  }, []);
  // Web: o foco entra no diálogo (o nome dele é a frase inteira) e volta para onde estava ao fechar.
  const dialogo = useRef<View>(null);
  const [quemAbriu] = useState(() => (Platform.OS === 'web' ? document.activeElement : null));
  useEffect(() => {
    if (Platform.OS !== 'web') return;
    dialogo.current?.focus();
    return () => { if (quemAbriu instanceof HTMLElement && quemAbriu.isConnected) quemAbriu.focus(); };
  }, [quemAbriu]);

  const u = Math.min(ESCALAS[1], Math.max(ESCALAS[0], Math.min(width / PREVIA.largura, height / PREVIA.altura)));
  const palco = { cena, vida, tempos, u, x: width / 2, y: Math.max(CENTRO * height, 212 * u + margem.top) };
  const { estoura, tremeATela, carrega } = tempos;
  const tremor = useAnimatedStyle(() => {
    const t = cena.get();
    const forca = (t < estoura ? entrando(parte(t, carrega[0], carrega[1] - carrega[0])) * 2.2 : (1 - parte(t, estoura, tremeATela[1] - estoura)) * TREMOR_DA_TELA) * u;
    return { transform: [{ translateX: Math.sin(t * 95) * forca }, { translateY: Math.cos(t * 83) * forca * 0.8 }] };
  });
  const ganho = useAnimatedStyle(() => ({ opacity: parte(cena.get(), 0, 0.2) * (1 - parte(cena.get(), estoura - 0.2, 0.2)) }));

  const svg = useRef<Svg>(null);
  return (
    <Modal ref={semPapelNoModal} transparent visible animationType="none" statusBarTranslucent navigationBarTranslucent onRequestClose={aoFechar}>
      <View ref={dialogo} testID="patente-nova" role="dialog" aria-modal aria-label={textos.falado} tabIndex={-1} accessibilityViewIsModal style={estilos.raiz}>
        {comBotoes ? <CartaoAtras ref={svg} subida={subida} /> : null}
        <View style={[StyleSheet.absoluteFill, { backgroundColor: cores.fundo }]} />
        <ScrollView bounces={false} showsVerticalScrollIndicator={false} contentContainerStyle={{ minHeight: height }}>
          <Animated.View
            onStartShouldSetResponder={() => !acabou}
            onResponderRelease={() => { setComBotoes(true); pular(); }}
            style={[estilos.cena, { paddingTop: palco.y + TEXTOS_ABAIXO * u, paddingBottom: margem.bottom + espaco(2) }, tremor]}
          >
            <PalcoDaPatente palco={palco} de={de} para={para} poucas={engasgou || width < 340 || height < 560} acabou={acabou} parado={parado} altura={height} />
            {xpDeHoje ? (
              <Animated.View aria-hidden importantForAccessibility="no-hide-descendants" style={[estilos.ganho, { top: Math.max(margem.top + espaco(2), palco.y - 202 * u) }, ganho]}>
                <Texto cor={LUZ_DA_PATENTE[para.codigo]} style={estilos.textoDoGanho}>{`+${textoDoXp(xpDeHoje)} no treino de hoje`}</Texto>
              </Animated.View>
            ) : null}
            <TextosDaSubida cena={cena} tempos={tempos} de={de} para={para} nomeAntigo={nomeDaPatente(de)} textos={textos} fracao={fracaoDaBarra(xp, para)} />
            <View style={estilos.acoes}>
              {comBotoes ? (
                <Animated.View entering={parado ? undefined : FadeIn.duration(300).reduceMotion(ReduceMotion.System)}>
                  <Acoes svg={svg} nome={nomeDaPatente(para)} aoFechar={aoFechar} />
                </Animated.View>
              ) : null}
            </View>
          </Animated.View>
        </ScrollView>
      </View>
    </Modal>
  );
}

/** O cartão dos Stories, montado atrás do fundo: a imagem sai dele, e ninguém o vê aqui. */
function CartaoAtras({ subida: { para }, ref }: { subida: Subida; ref: Ref<Svg> }) {
  const { usuario } = useSessao();
  const { pacote } = useAluno();
  const marca = pacote?.pacote.marca ?? null;
  const logo = useCarregar(marca?.logoUrl ?? null, () => logoComoDataUri(marca));
  return (
    <View style={estilos.atras}>
      <CartaoDaPatenteNova ref={ref} largura={90} dados={{
        patente: para, primeiroNome: primeiroNome(pacote?.pacote.aluno.nome ?? usuario?.nome), nomeDaConsultoria: marca?.nome ?? '',
        corPrimaria: marca?.corPrimaria ?? null, logo: logo.dados ?? null, via: mostrarViaOvertraining(marca),
      }} />
    </View>
  );
}

/** "Compartilhar" (ou "Baixar imagem", onde o navegador não compartilha arquivo) e "Continuar". */
function Acoes({ svg, nome, aoFechar }: { svg: RefObject<Svg | null>; nome: string; aoFechar: () => void }) {
  const [saindo, setSaindo] = useState(false);
  const [aviso, setAviso] = useState<string | null>(null);
  const compartilha = modosDeSaida().includes('stories');
  const sair = async () => {
    setSaindo(true);
    setAviso(null);
    try {
      setAviso(await exportarCartao(svg.current, 'patente-stories.png', compartilha ? 'stories' : 'baixar', dimensoesDoCartao('9:16'),
        { id: ID_DO_CARTAO_DA_PATENTE, titulo: `Patente ${nome}` }));
    } catch (erro) {
      setAviso(textoDoErroDoCartao(erro));
    } finally {
      setSaindo(false);
    }
  };
  return (
    <View style={estilos.botoes}>
      <Botao rotulo={compartilha ? 'Compartilhar' : 'Baixar imagem'} cheio carregando={saindo} aoTocar={() => void sair()} style={estilos.pilula} />
      <Botao rotulo="Continuar" tipo="fantasma" cheio aoTocar={aoFechar} style={estilos.pilula} />
      <View role="status" accessibilityLiveRegion="polite">{aviso ? <Texto variante="pequeno" style={estilos.aviso}>{aviso}</Texto> : null}</View>
      {aviso === SEM_PERMISSAO_DA_GALERIA ? <Botao rotulo="Abrir ajustes" tipo="fantasma" cheio aoTocar={() => void Linking.openSettings()} /> : null}
    </View>
  );
}

const estilos = StyleSheet.create({
  raiz: { flex: 1, overflow: 'hidden', outlineWidth: 0 },
  atras: { position: 'absolute', left: 0, top: 0 },
  cena: { flexGrow: 1, alignItems: 'center', paddingHorizontal: espaco(3) },
  ganho: { position: 'absolute', left: 0, right: 0, alignItems: 'center' },
  textoDoGanho: { fontSize: 17, lineHeight: 22 },
  // O lugar dos botões já existe antes deles: nada se mexe quando aparecem.
  acoes: { width: LARGURA_DA_BARRA, maxWidth: '100%', minHeight: 2 * (ALVO_TOQUE + 4) + espaco(1), marginTop: espaco(3) },
  botoes: { gap: espaco(1) },
  pilula: { borderRadius: 24, minHeight: 48 },
  aviso: { textAlign: 'center' },
});
