import { X } from 'lucide-react-native';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Platform, Pressable, StyleSheet, View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';

import { comArtigo } from '../../dominio/agente';
import { encostar, lugarDoBalaoDaTela, TAMANHO_DO_BALAO, type PreferenciasDoBalao } from '../../dominio/balaoDoAgente';
import type { Retangulo } from '../../dominio/lugarDoBalao';
import { useTema } from '../../tema/TemaProvider';
import { DicaEscura, elementoDaWeb, useDicaDePassar } from '../../ui/Balao';
import { useMovimentoReduzido } from '../../ui/useMovimentoReduzido';
import { FolhaDeAcoes } from '../FolhaDeAcoes';
import { ID_DO_GATILHO, useAcoesDoBalao, useAgente, useIdentidadeDoAgente, useNomeDoGatilho } from './agente';
import { SimboloDoOver, SinalDoOver } from './SimboloDoOver';

const web = Platform.OS === 'web';
/** Encostar na lateral e desviar de uma barra: curto, e dá para pegar o balão no meio do caminho. */
const CAMINHO = { duration: 180, easing: Easing.out(Easing.cubic) };

/**
 * O balão do assistente: toque (ou Enter) abre a conversa; arrastar o leva para a lateral mais perto; o ✕ que aparece com o
 * mouse ou o foco, e segurar no toque, o escondem. Trocar de lado também está no menu, para quem não arrasta (WCAG 2.5.7).
 * `area` e `obstaculos` estão nas coordenadas da janela; o balão é desenhado dentro da `area`.
 */
export function BalaoDoAgente({ area, preferencias, mudar, obstaculos }: {
  area: Retangulo; preferencias: PreferenciasDoBalao; mudar: (parte: Partial<PreferenciasDoBalao>) => void; obstaculos: readonly Retangulo[];
}) {
  const agente = useAgente()!;
  const { nome } = useIdentidadeDoAgente();
  const nomeDoGatilho = useNomeDoGatilho();
  const acoes = useAcoesDoBalao();
  const { cores } = useTema();
  const reduzido = useMovimentoReduzido();
  const [menu, setMenu] = useState(false);
  const [mouse, setMouse] = useState(false);
  const [foco, setFoco] = useState(false);
  const botao = useRef<View>(null);
  const dica = useDicaDePassar(web && !menu);

  const naArea = (p: { x: number; y: number }) => ({ x: p.x - area.x, y: p.y - area.y });
  const { x: lx, y: ly } = naArea(lugarDoBalaoDaTela(area, preferencias, obstaculos));
  const x = useSharedValue(lx);
  const y = useSharedValue(ly);
  const inicio = useSharedValue({ x: 0, y: 0 });
  const arrastando = useSharedValue(false);
  /** O clique que o navegador dispara ao soltar o arraste não abre a conversa. */
  const arrastou = useSharedValue(false);
  const irPara = (p: { x: number; y: number }) => {
    x.set(reduzido ? p.x : withTiming(p.x, CAMINHO));
    y.set(reduzido ? p.y : withTiming(p.y, CAMINHO));
  };
  const aoSoltar = () => {
    const novo = encostar(area, { x: x.get() + area.x, y: y.get() + area.y });
    mudar(novo);
    irPara(naArea(lugarDoBalaoDaTela(area, novo, obstaculos)));
  };
  useEffect(() => {
    if (!arrastando.get()) irPara({ x: lx, y: ly });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- só quando o lugar muda
  }, [lx, ly, reduzido]);

  // Na web o `GestureDetector` pode ficar com os callbacks do primeiro render: o gesto chama sempre a versão do atual.
  const [doGesto] = useState(() => {
    let soltar: () => void = () => undefined;
    return { trocar: (f: () => void) => { soltar = f; }, soltar: () => soltar() };
  });
  useLayoutEffect(() => { doGesto.trocar(aoSoltar); });
  const arrastar = Gesture.Pan().runOnJS(true).minDistance(6)
    .onStart(() => {
      arrastando.set(true);
      arrastou.set(true);
      inicio.set({ x: x.get(), y: y.get() });
    })
    .onUpdate((e) => {
      x.set(inicio.get().x + e.translationX);
      y.set(inicio.get().y + e.translationY);
    })
    .onFinalize(() => {
      if (!arrastando.get()) return;
      arrastando.set(false);
      doGesto.soltar();
      setTimeout(() => { arrastou.set(false); }, 80);
    });

  const estilo = useAnimatedStyle(() => ({ transform: [{ translateX: x.get() }, { translateY: y.get() }] }));
  const comX = web && (mouse || foco);
  return (
    <Animated.View testID="balao-do-assistente" style={[estilos.lugar, estilo]}
      {...(web ? { onPointerEnter: (e: { nativeEvent: { pointerType?: string } }) => { if (e.nativeEvent.pointerType === 'mouse') setMouse(true); }, onPointerLeave: () => setMouse(false) } : null)}>
      <GestureDetector gesture={arrastar} touchAction="none">
        <View collapsable={false} ref={botao}>
          <Pressable
            nativeID={ID_DO_GATILHO}
            accessibilityRole="button"
            accessibilityLabel={nomeDoGatilho}
            accessibilityHint={web ? undefined : 'Segure para esconder o balão ou trocar de lado.'}
            aria-expanded={false}
            aria-haspopup="dialog"
            onPress={() => { if (!arrastou.get()) agente.abrir(); }}
            onLongPress={() => { if (!arrastou.get()) setMenu(true); }}
            onHoverIn={dica.entrar}
            onHoverOut={dica.sair}
            onFocus={() => {
              // Só teclado: no toque o foco que volta ao fechar a conversa deixaria a dica e o ✕ parados na tela.
              if (!elementoDaWeb(botao.current)?.querySelector(':focus-visible') || !window.matchMedia('(hover: hover)').matches) return;
              setFoco(true);
              dica.focar();
            }}
            onBlur={() => { setFoco(false); dica.desfocar(); }}
            style={({ pressed }) => [estilos.balao, { boxShadow: cores.sombra, opacity: pressed ? 0.85 : 1 }]}>
            <SimboloDoOver tamanho={TAMANHO_DO_BALAO} />
            <SinalDoOver tamanho={TAMANHO_DO_BALAO} respondendo={agente.enviando !== null} novidade={agente.novidade !== null} />
          </Pressable>
        </View>
      </GestureDetector>
      {web ? (
        <Pressable accessibilityRole="button" accessibilityLabel="Esconder balão" onPress={acoes.esconder}
          onFocus={() => setFoco(true)} onBlur={() => setFoco(false)}
          style={[estilos.x, { backgroundColor: cores.superficie, borderColor: cores.bordaCampo, opacity: comX ? 1 : 0, pointerEvents: comX ? 'auto' : 'none' }]}>
          <X size={14} color={cores.texto} strokeWidth={2.5} />
        </Pressable>
      ) : null}
      {dica.aberta ? <DicaEscura ancora={botao} texto={`Falar com ${comArtigo(nome)}`} lado="acima" /> : null}
      {menu ? <FolhaDeAcoes titulo={nome} acoes={acoes.menu} aoFechar={() => setMenu(false)} /> : null}
    </Animated.View>
  );
}

const estilos = StyleSheet.create({
  lugar: { position: 'absolute', left: 0, top: 0, width: TAMANHO_DO_BALAO, height: TAMANHO_DO_BALAO },
  balao: { width: TAMANHO_DO_BALAO, height: TAMANHO_DO_BALAO, borderRadius: TAMANHO_DO_BALAO / 2 },
  // 24 px é o piso da WCAG 2.5.8: maior que isto cobriria o próprio balão. Segurar e o menu "…" fazem o mesmo.
  x: { position: 'absolute', right: -4, top: -4, width: 24, height: 24, borderRadius: 12, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
});
