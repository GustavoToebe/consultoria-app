import * as Clipboard from 'expo-clipboard';
import { Check, Copy, X } from 'lucide-react-native';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Modal, Platform, Pressable, StyleSheet, useWindowDimensions, View, type AccessibilityActionEvent, type LayoutChangeEvent, type TextInput, type ViewStyle } from 'react-native';
// O `ScrollView` do gesture-handler: no nativo, o arrasto do quadrado e da matiz não vira rolagem.
import { Gesture, GestureDetector, GestureHandlerRootView, ScrollView } from 'react-native-gesture-handler';

import {
  CORES_DO_MARCADOR, corDaMatiz, DEGRADE_DA_MATIZ, DEGRADE_DA_SATURACAO, DEGRADE_DO_BRILHO, hexDaTag, hexParaHsv, hsvDoHex, hsvParaHex, lerHex,
  MENSAGEM_HEX_INVALIDO, passoDoHsv, textoDaMatiz, textoDoQuadrado, type Hex, type Hsv,
} from '../dominio/corDaTag';
import { lugarDoSeletorDeCor } from '../dominio/corDaTagLugar';
import type { Retangulo } from '../dominio/selosDaLinhaDeAluno';
import { useTema } from '../tema/TemaProvider';
import { ALVO_TOQUE, espaco, RAIO, RAIO_CONTROLE } from '../tema/tokens';
import { Botao } from './Botao';
import { Campo } from './Campo';
import { usePassoNoHistorico } from './historicoDasFolhas';
import { IconeBotao } from './IconeBotao';
import { Texto } from './Texto';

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
 * válidos, e a matiz fica quando o hex não tem matiz). Cada mudança vai a `aoMudar` (a prévia de quem abriu, ao vivo: o
 * "Como aparece" da tag, a prévia da Marca); só "Usar esta cor" grava (uma vez). O bloco "Prévia" da caixa é de quem abre
 * (`previa`: o chip da tag, o botão na cor da marca com as checagens dela). Esc, tocar fora, o X e "Cancelar" desistem; quem abriu devolve o foco ao botão.
 * Caixa ancorada (`Modal` transparente, trava de foco e Esc dele) fora da linha de cores, inteira na janela
 * (`dominio/corDaTagLugar`); numa janela mais baixa que ela, o conteúdo rola dentro da caixa.
 */
export function SeletorDeCorPersonalizada({ ancora, area, cor, previa, aoMudar, aoAplicar, aoCancelar }: {
  /** O botão que abriu e a linha de cores inteira (a caixa nunca os cobre), medidos na janela. */
  ancora: Retangulo; area: Retangulo; cor: string;
  /** O bloco "Prévia" na cor em edição; `largura` é a útil da caixa. */
  previa: (hex: Hex, largura: number) => ReactNode;
  aoMudar: (hex: Hex) => void; aoAplicar: (hex: Hex) => void; aoCancelar: () => void;
}) {
  const { cores, bordas } = useTema();
  const { width, height } = useWindowDimensions();
  // Na web (o PWA no Android), o voltar fecha só esta caixa, não a `Folha` de baixo; no aparelho, quem fecha é o `onRequestClose`.
  usePassoNoHistorico(true, aoCancelar);
  const caixa = useRef<View>(null);
  const campo = useRef<TextInput>(null);
  const [hsv, setHsv] = useState(() => hexParaHsv(cor));
  const [hex, setHex] = useState<Hex>(() => hexDaTag(cor));
  const [texto, setTexto] = useState<string>(() => hexDaTag(cor));
  const [erro, setErro] = useState<string | null>(null);
  const [copiado, setCopiado] = useState(false);
  const largura = Math.min(LARGURA, width - 2 * FOLGA);
  // O lugar sai da altura natural (o conteúdo, sem o teto): medir a caixa já encolhida faria o lugar oscilar.
  const [alturaDoConteudo, setAlturaDoConteudo] = useState(0);
  const alturaNatural = alturaDoConteudo > 0 ? alturaDoConteudo + 2 * bordas.bloco : 0;
  const lugar = lugarDoSeletorDeCor(ancora, area, { largura, altura: alturaNatural }, { largura: width, altura: height }, FOLGA);

  const focouAoAbrir = useRef(false);
  const aoMedirACaixa = (e: LayoutChangeEvent) => {
    const h = Math.round(e.nativeEvent.layout.height);
    // O foco entra no quadrado (o primeiro controle), não em volta da caixa. Na web o `Modal` nasce escondido e a trava de
    // foco dele (e a da `Folha` de baixo, no celular) só passa a ser desta caixa um render depois, pondo o foco no X (o
    // primeiro botão): um foco único se perdia. Então, da primeira medida com altura até a primeira tecla ou toque na caixa
    // (no máximo 1,5 s), o foco que estiver fora da caixa, no X ou fora de um controle volta ao quadrado; num campo, fica.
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
      // Também a área de rolagem (o Chrome a torna focável quando rola, e a trava do `Modal` pode escolhê-la).
      const noControle = ativo instanceof HTMLElement && ativo.matches('[role="slider"],input,[role="button"],button');
      if (!el.contains(ativo) || !noControle || ativo === el.querySelector('[role="button"],button')) el.querySelector<HTMLElement>('[role="slider"]')?.focus();
      if (Date.now() < ate) requestAnimationFrame(vigiar);
    };
    vigiar();
  };
  useEffect(() => {
    if (!copiado) return undefined;
    const relogio = setTimeout(() => setCopiado(false), 2000);
    return () => clearTimeout(relogio);
  }, [copiado]);

  const usar = (novo: Hex) => {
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
  const conferir = (): Hex | null => {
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
            left: lugar.esquerda, top: lugar.topo, width: largura, maxHeight: lugar.alturaMaxima,
            backgroundColor: cores.superficie2, borderColor: cores.divisor, borderWidth: bordas.bloco,
            // Antes da primeira medida o lugar ainda é provisório: não pisca num canto e pula.
            opacity: alturaNatural > 0 ? 1 : 0,
          }]}>
          {/* O respiro fica no conteúdo, não na caixa: a rolagem corta, e o anel de foco dos controles precisa dele. */}
          <ScrollView scrollEnabled={alturaNatural > lugar.alturaMaxima} onContentSizeChange={(_w, h) => setAlturaDoConteudo(h)}
            contentContainerStyle={estilos.conteudo} keyboardShouldPersistTaps="handled"
            // Na web, rolar até o fim da caixa não arrasta a página de baixo.
            style={Platform.OS === 'web' ? ({ overscrollBehavior: 'contain' } as unknown as ViewStyle) : undefined}>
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
            {previa(hex, largura - 2 * espaco(2))}
            <View style={estilos.acoes}>
              <Botao rotulo="Cancelar" tipo="secundario" tamanho="pequeno" aoTocar={aoCancelar} />
              <Botao rotulo="Usar esta cor" rotuloAcessivel={`Usar a cor ${hex}`} tamanho="pequeno" aoTocar={aplicar} />
            </View>
          </ScrollView>
        </View>
      </GestureHandlerRootView>
    </Modal>
  );
}

const estilos = StyleSheet.create({
  raiz: { flex: 1 },
  caixa: { position: 'absolute', borderRadius: RAIO, overflow: 'hidden' },
  conteudo: { padding: espaco(2), paddingTop: espaco(1), gap: espaco(1.5) },
  topo: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginRight: -espaco(1) },
  quadrado: { height: ALTURA_DO_QUADRADO, borderRadius: RAIO_CONTROLE },
  fundoDoQuadrado: { borderRadius: RAIO_CONTROLE, borderWidth: 1, overflow: 'hidden' },
  barra: { height: ALVO_TOQUE, justifyContent: 'center', borderRadius: RAIO_CONTROLE },
  trilha: { height: 12, borderRadius: 6 },
  marcador: { position: 'absolute', width: MARCADOR, height: MARCADOR, borderRadius: MARCADOR / 2, borderWidth: 1, padding: 2 },
  miolo: { flex: 1, borderRadius: MARCADOR / 2 },
  acoes: { flexDirection: 'row', justifyContent: 'flex-end', flexWrap: 'wrap', gap: espaco(1) },
});
