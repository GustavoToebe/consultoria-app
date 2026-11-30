import * as Clipboard from 'expo-clipboard';
import { Check, Copy, X } from 'lucide-react-native';
import { useEffect, useRef, useState } from 'react';
import { Modal, Platform, Pressable, StyleSheet, useWindowDimensions, View, type AccessibilityActionEvent, type LayoutChangeEvent, type TextInput, type ViewStyle } from 'react-native';
import { Gesture, GestureDetector, GestureHandlerRootView } from 'react-native-gesture-handler';

import {
  CORES_DO_MARCADOR, corDaMatiz, DEGRADE_DA_MATIZ, DEGRADE_DA_SATURACAO, DEGRADE_DO_BRILHO, hexDaTag, hexParaHsv, hsvDoHex, hsvParaHex, lerHex,
  MENSAGEM_HEX_INVALIDO, passoDoHsv, textoDaMatiz, textoDoQuadrado, type Hsv,
} from '../../dominio/corDaTag';
import { lugarDaListaDeTags, type Retangulo } from '../../dominio/selosDaLinhaDeAluno';
import { useTema } from '../../tema/TemaProvider';
import { ALVO_TOQUE, espaco, RAIO, RAIO_CONTROLE } from '../../tema/tokens';
import { Botao } from '../../ui/Botao';
import { Campo } from '../../ui/Campo';
import { IconeBotao } from '../../ui/IconeBotao';
import { Texto } from '../../ui/Texto';
import { ChipDeTag } from './ChipDeTag';

const LARGURA = 304;
const FOLGA = 16;
const ALTURA_DO_QUADRADO = 160;
const MARCADOR = 20;

/** Degradê: CSS na web, `experimental_backgroundImage` no nativo (o molde de `GraficoDaAgua.degrade`). */
const degrade = (imagem: string): ViewStyle => (Platform.OS === 'web'
  ? ({ backgroundImage: imagem } as unknown as ViewStyle)
  : { experimental_backgroundImage: imagem });

type Tecla = { key: string; shiftKey?: boolean; preventDefault?: () => void };
const fracao = (n: number, total: number) => (total > 0 ? Math.min(1, Math.max(0, n / total)) : 0);

/**
 * O marcador dos dois controles: anel branco com fio preto por fora, visível sobre qualquer cor do degradê (é o desenho
 * do controle, não cor do tema), com a cor escolhida dentro.
 */
function Marcador({ cor, x, y }: { cor: string; x: number; y: number }) {
  return (
    <View pointerEvents="none" style={[estilos.marcador, { left: x - MARCADOR / 2, top: y - MARCADOR / 2, borderColor: CORES_DO_MARCADOR.fio, backgroundColor: CORES_DO_MARCADOR.anel }]}>
      <View style={[estilos.miolo, { backgroundColor: cor }]} />
    </View>
  );
}

/**
 * Quadrado de saturação (horizontal) e brilho (vertical) da matiz atual. Toque ou arraste em qualquer ponto; teclado:
 * setas (← → saturação, ↑ ↓ brilho), Shift = passo de 10, Page Up/Down = brilho de 10 em 10. É um `slider` com o texto
 * "Saturação 45%, brilho 80%"; no celular, aumentar/diminuir mexem no brilho e o campo HEX é a alternativa.
 */
function QuadradoDeSaturacao({ hsv, aoMudar }: { hsv: Hsv; aoMudar: (h: Hsv) => void }) {
  const { cores } = useTema();
  const [tam, setTam] = useState({ w: 0, h: 0 });
  const aplicar = (x: number, y: number) => aoMudar({ ...hsv, s: fracao(x, tam.w) * 100, v: (1 - fracao(y, tam.h)) * 100 });
  const gesto = Gesture.Pan().runOnJS(true).minDistance(0)
    .onBegin((e) => aplicar(e.x, e.y))
    .onUpdate((e) => aplicar(e.x, e.y));
  const aoTeclar = (e: Tecla) => {
    const eixo = e.key === 'ArrowLeft' || e.key === 'ArrowRight' ? 's' : e.key === 'ArrowUp' || e.key === 'ArrowDown' || e.key === 'PageUp' || e.key === 'PageDown' ? 'v' : null;
    if (!eixo) return;
    e.preventDefault?.();
    const direcao = e.key === 'ArrowRight' || e.key === 'ArrowUp' || e.key === 'PageUp' ? 1 : -1;
    aoMudar(passoDoHsv(hsv, eixo, direcao, !!e.shiftKey || e.key.startsWith('Page')));
  };
  const aoAcessibilidade = (e: AccessibilityActionEvent) => {
    if (e.nativeEvent.actionName === 'increment') aoMudar(passoDoHsv(hsv, 'v', 1, true));
    if (e.nativeEvent.actionName === 'decrement') aoMudar(passoDoHsv(hsv, 'v', -1, true));
  };
  return (
    <GestureDetector gesture={gesto} touchAction="none">
      <View
        role="slider" aria-label="Saturação e brilho" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(hsv.s)} aria-valuetext={textoDoQuadrado(hsv)}
        accessible accessibilityRole="adjustable" accessibilityLabel="Saturação e brilho" accessibilityValue={{ text: textoDoQuadrado(hsv) }}
        accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]} onAccessibilityAction={aoAcessibilidade}
        {...(Platform.OS === 'web' ? { tabIndex: 0 as const, onKeyDown: aoTeclar } : null)}
        onLayout={(e) => setTam({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height })}
        style={estilos.quadrado}>
        {/* O degradê fica numa camada própria com o canto cortado; o marcador, fora dela, aparece inteiro na borda. */}
        <View pointerEvents="none" style={[StyleSheet.absoluteFill, estilos.fundoDoQuadrado, { backgroundColor: corDaMatiz(hsv.h), borderColor: cores.bordaCampo }]}>
          <View style={[StyleSheet.absoluteFill, degrade(DEGRADE_DA_SATURACAO)]} />
          <View style={[StyleSheet.absoluteFill, degrade(DEGRADE_DO_BRILHO)]} />
        </View>
        {tam.w > 0 ? <Marcador cor={hsvParaHex(hsv)} x={(hsv.s / 100) * tam.w} y={(1 - hsv.v / 100) * tam.h} /> : null}
      </View>
    </GestureDetector>
  );
}

/** Barra de matiz (0 a 359 graus), alvo de 44 px de altura; setas (Shift = 10), Home, End e Page Up/Down. */
function BarraDeMatiz({ hsv, aoMudar }: { hsv: Hsv; aoMudar: (h: Hsv) => void }) {
  const [largura, setLargura] = useState(0);
  const aplicar = (x: number) => aoMudar({ ...hsv, h: Math.min(359, fracao(x, largura) * 360) });
  const gesto = Gesture.Pan().runOnJS(true).minDistance(0)
    .onBegin((e) => aplicar(e.x))
    .onUpdate((e) => aplicar(e.x));
  const aoTeclar = (e: Tecla) => {
    if (e.key === 'Home' || e.key === 'End') {
      e.preventDefault?.();
      aoMudar({ ...hsv, h: e.key === 'Home' ? 0 : 359 });
      return;
    }
    const direcao = e.key === 'ArrowRight' || e.key === 'ArrowUp' || e.key === 'PageUp' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowDown' || e.key === 'PageDown' ? -1 : 0;
    if (!direcao) return;
    e.preventDefault?.();
    aoMudar(passoDoHsv(hsv, 'h', direcao, !!e.shiftKey || e.key.startsWith('Page')));
  };
  const aoAcessibilidade = (e: AccessibilityActionEvent) => {
    if (e.nativeEvent.actionName === 'increment') aoMudar(passoDoHsv(hsv, 'h', 1, true));
    if (e.nativeEvent.actionName === 'decrement') aoMudar(passoDoHsv(hsv, 'h', -1, true));
  };
  return (
    <GestureDetector gesture={gesto} touchAction="none">
      <View
        role="slider" aria-label="Matiz" aria-valuemin={0} aria-valuemax={359} aria-valuenow={Math.round(hsv.h) % 360} aria-valuetext={textoDaMatiz(hsv.h)}
        accessible accessibilityRole="adjustable" accessibilityLabel="Matiz" accessibilityValue={{ min: 0, max: 359, now: Math.round(hsv.h) % 360, text: textoDaMatiz(hsv.h) }}
        accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]} onAccessibilityAction={aoAcessibilidade}
        {...(Platform.OS === 'web' ? { tabIndex: 0 as const, onKeyDown: aoTeclar } : null)}
        onLayout={(e) => setLargura(e.nativeEvent.layout.width)}
        style={estilos.barra}>
        <View pointerEvents="none" style={[estilos.trilha, degrade(DEGRADE_DA_MATIZ)]} />
        {largura > 0 ? <Marcador cor={corDaMatiz(hsv.h)} x={(hsv.h / 360) * largura} y={ALVO_TOQUE / 2} /> : null}
      </View>
    </GestureDetector>
  );
}

/**
 * "Cor personalizada" (o seletor do Google): quadrado de saturação e brilho, barra de matiz e o campo HEX com "Copiar".
 * Mudou num, os outros acompanham; o HSV manda enquanto está aberto (o hex só o refaz quando o campo tem 6 dígitos
 * válidos, e a matiz fica quando o hex não tem matiz). Cada mudança vai a `aoMudar` (a prévia "Como aparece" ao vivo);
 * só "Usar esta cor" grava (uma vez). Esc, tocar fora, o X e "Cancelar" desistem; quem abriu devolve o foco ao botão.
 * Caixa ancorada como a das outras tags da linha (`Modal` transparente, trava de foco e Esc dele).
 */
export function SeletorDeCorPersonalizada({ ancora, cor, nomeDaTag, aoMudar, aoAplicar, aoCancelar }: {
  ancora: Retangulo; cor: string; nomeDaTag: string;
  aoMudar: (hex: string) => void; aoAplicar: (hex: string) => void; aoCancelar: () => void;
}) {
  const { cores, bordas } = useTema();
  const { width, height } = useWindowDimensions();
  const [altura, setAltura] = useState(0);
  const caixa = useRef<View>(null);
  const campo = useRef<TextInput>(null);
  const [hsv, setHsv] = useState(() => hexParaHsv(cor));
  const [hex, setHex] = useState(() => hexDaTag(cor));
  const [texto, setTexto] = useState(() => hexDaTag(cor));
  const [erro, setErro] = useState<string | null>(null);
  const [copiado, setCopiado] = useState(false);
  const largura = Math.min(LARGURA, width - 2 * FOLGA);
  const lugar = lugarDaListaDeTags(ancora, { largura, altura }, { largura: width, altura: height }, FOLGA);

  const focouAoAbrir = useRef(false);
  const aoMedirACaixa = (e: LayoutChangeEvent) => {
    const h = Math.round(e.nativeEvent.layout.height);
    setAltura(h);
    // O foco entra no quadrado (o primeiro controle), não em volta da caixa. Na web o `Modal` nasce escondido e a trava de
    // foco dele (e a da `Folha` de baixo, no celular) só passa a ser desta caixa um render depois, pondo o foco no X (o
    // primeiro botão): um foco único se perdia. Então, da primeira medida com altura até a primeira tecla ou toque na caixa
    // (no máximo 1,5 s), o foco que estiver fora da caixa ou no X volta ao quadrado; num campo da caixa, fica.
    const el = caixa.current as unknown as HTMLElement | null;
    if (Platform.OS !== 'web' || focouAoAbrir.current || h <= 0 || !el) return;
    focouAoAbrir.current = true;
    const ate = Date.now() + 1500;
    let mexeu = false;
    const parar = () => { mexeu = true; };
    el.addEventListener('keydown', parar, { capture: true, once: true });
    el.addEventListener('pointerdown', parar, { capture: true, once: true });
    const vigiar = () => {
      if (mexeu || !el.isConnected) return;
      const ativo = document.activeElement;
      if (!el.contains(ativo) || ativo === el.querySelector('[role="button"],button')) el.querySelector<HTMLElement>('[role="slider"]')?.focus();
      if (Date.now() < ate) requestAnimationFrame(vigiar);
    };
    vigiar();
  };
  useEffect(() => {
    if (!copiado) return undefined;
    const relogio = setTimeout(() => setCopiado(false), 2000);
    return () => clearTimeout(relogio);
  }, [copiado]);

  const usar = (novo: string) => {
    setHex(novo);
    setErro(null);
    aoMudar(novo);
  };
  const mudarHsv = (novo: Hsv) => {
    const h = hsvParaHex(novo);
    setHsv(novo);
    setTexto(h);
    usar(h);
  };
  // Enquanto digita, só 6 dígitos válidos mexem nos outros controles (3 dígitos valem ao sair do campo e no Enter).
  const mudarTexto = (t: string) => {
    setTexto(t);
    setErro(null);
    const lido = t.replace(/[\s#]/g, '').length === 6 ? lerHex(t) : null;
    if (lido) {
      setHsv(hsvDoHex(lido, hsv));
      usar(lido);
    }
  };
  /** Confere o campo (sair dele, Enter, "Usar esta cor"); devolve o hex válido ou `null` com o erro no campo. */
  const conferir = (): string | null => {
    const lido = lerHex(texto);
    if (!lido) {
      setErro(MENSAGEM_HEX_INVALIDO);
      return null;
    }
    setTexto(lido);
    if (lido !== hex) {
      setHsv(hsvDoHex(lido, hsv));
      usar(lido);
    }
    return lido;
  };
  const aplicar = () => {
    const lido = conferir();
    if (lido) aoAplicar(lido);
    else campo.current?.focus();
  };
  const copiar = () => {
    void Clipboard.setStringAsync(hex).then((ok) => setCopiado(ok !== false), () => setCopiado(false));
  };

  return (
    <Modal transparent visible animationType="none" statusBarTranslucent onRequestClose={aoCancelar}>
      <GestureHandlerRootView style={estilos.raiz}>
        {/* Na web o fundo não pode receber foco: a trava do `Modal` o escolheria ao dar a volta no Tab (como na `Folha`). */}
        {Platform.OS === 'web'
          ? <View style={StyleSheet.absoluteFill} aria-hidden {...({ onClick: aoCancelar } as object)} />
          : <Pressable style={StyleSheet.absoluteFill} onPress={aoCancelar} accessible={false} focusable={false} />}
        <View ref={caixa} role="dialog" aria-modal aria-label="Cor personalizada" accessibilityViewIsModal
          onLayout={aoMedirACaixa}
          style={[estilos.caixa, {
            left: lugar.esquerda, top: lugar.topo, width: largura, maxHeight: height - 2 * FOLGA,
            backgroundColor: cores.superficie2, borderColor: cores.divisor, borderWidth: bordas.bloco,
          }]}>
          <View style={estilos.topo}>
            <Texto variante="rotulo" cor={cores.texto}>Cor personalizada</Texto>
            <IconeBotao Icone={X} compacto rotulo="Fechar sem mudar a cor" aoTocar={aoCancelar} />
          </View>
          <QuadradoDeSaturacao hsv={hsv} aoMudar={mudarHsv} />
          <BarraDeMatiz hsv={hsv} aoMudar={mudarHsv} />
          <Campo ref={campo} rotulo="Código HEX" valor={texto} aoMudar={mudarTexto} erro={erro} mono maxLength={9}
            autoCapitalize="characters" autoCorrect={false} autoComplete="off" spellCheck={false}
            onBlur={() => { conferir(); }} submitBehavior="submit" returnKeyType="done" onSubmitEditing={() => { conferir(); }}
            acao={<IconeBotao Icone={copiado ? Check : Copy} compacto rotulo={copiado ? 'Código copiado' : `Copiar o código ${hex}`} aoTocar={copiar} />} />
          {/* Anunciado sem tirar o foco do botão de copiar. */}
          <View aria-live="polite" accessibilityLiveRegion="polite">
            {copiado ? <Texto variante="pequeno">Código {hex} copiado.</Texto> : null}
          </View>
          <View style={estilos.previa} accessible accessibilityLabel={`Prévia: ${nomeDaTag}`}>
            <Texto variante="pequeno">Prévia</Texto>
            <ChipDeTag tag={{ id: 'previa-personalizada', nome: nomeDaTag, cor: hex }} larguraMaxima={largura - 2 * espaco(2) - 64} />
          </View>
          <View style={estilos.acoes}>
            <Botao rotulo="Cancelar" tipo="secundario" tamanho="pequeno" aoTocar={aoCancelar} />
            <Botao rotulo="Usar esta cor" rotuloAcessivel={`Usar a cor ${hex}`} tamanho="pequeno" aoTocar={aplicar} />
          </View>
        </View>
      </GestureHandlerRootView>
    </Modal>
  );
}

const estilos = StyleSheet.create({
  raiz: { flex: 1 },
  // Sem `overflow: hidden`: cortaria o anel de foco dos controles.
  caixa: { position: 'absolute', borderRadius: RAIO, padding: espaco(2), paddingTop: espaco(1), gap: espaco(1.5) },
  topo: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginRight: -espaco(1) },
  quadrado: { height: ALTURA_DO_QUADRADO, borderRadius: RAIO_CONTROLE },
  fundoDoQuadrado: { borderRadius: RAIO_CONTROLE, borderWidth: 1, overflow: 'hidden' },
  barra: { height: ALVO_TOQUE, justifyContent: 'center', borderRadius: RAIO_CONTROLE },
  trilha: { height: 12, borderRadius: 6 },
  marcador: { position: 'absolute', width: MARCADOR, height: MARCADOR, borderRadius: MARCADOR / 2, borderWidth: 1, padding: 2 },
  miolo: { flex: 1, borderRadius: MARCADOR / 2 },
  previa: { flexDirection: 'row', alignItems: 'center', gap: espaco(1) },
  acoes: { flexDirection: 'row', justifyContent: 'flex-end', flexWrap: 'wrap', gap: espaco(1) },
});
