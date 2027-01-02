import { ChevronLeft, ChevronRight } from 'lucide-react-native';
import { Fragment, type ReactNode, useEffect, useRef, useState } from 'react';
import { type LayoutChangeEvent, Platform, Pressable, StyleSheet, View } from 'react-native';
import { Gesture, GestureDetector, type PanGesture, PointerType } from 'react-native-gesture-handler';

import { diaNoPonto } from '../dominio/diaNoPonto';
import { LETRAS_DA_SEMANA } from '../dominio/historicoDoAluno';
import { useTema } from '../tema/TemaProvider';
import { ALVO_TOQUE, espaco, RAIO_CONTROLE } from '../tema/tokens';
import { segurarRolagem } from './arrasteNaWeb';
import { IconeBotao } from './IconeBotao';
import { sobre } from './sobre';
import { Texto } from './Texto';

/** Deslize que troca de mês: o gesto só começa com 24 px de lado e desiste com 12 de altura (a rolagem da tela continua). */
const DESLIZE = 48;
/** Quantos dias cada seta do teclado anda. */
const SALTOS: Record<string, number> = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 };

interface Props<T extends { data: string }> {
  /** "Dezembro 2026". */
  titulo: string;
  /** Nome acessível da grade ("Calendário de treinos: Dezembro 2026"). */
  rotulo: string;
  /** Linhas de segunda a domingo; `null` = casa vazia. */
  semanas: readonly (readonly (T | null)[])[];
  desenharDia: (dia: T) => ReactNode;
  /** Sem a função, a seta fica desabilitada com o motivo. */
  aoAnterior?: () => void;
  aoProximo?: () => void;
  motivoAnterior?: string;
  motivoProximo?: string;
  /** Setas do teclado com a grade em foco (web): ← → um dia, ↑ ↓ uma semana. */
  aoAndar: (dias: number) => void;
  /** Enter ou Espaço com a grade em foco (web): escolhe o dia em que as setas pararam. */
  aoEscolher?: () => void;
  aoFocar?: () => void;
  /**
   * Marcar um intervalo arrastando (calendário do ciclo): com o mouse, direto; com o dedo, depois de segurar, para o deslize de lado
   * continuar trocando o mês. É atalho: quem usa oferece o mesmo por toque. Cada dia da grade tem `ALVO_TOQUE` de altura.
   */
  aoArrastar?: (primeiro: string, ultimo: string) => void;
  /** Entre o mês e a grade (o resumo do mês). */
  children?: ReactNode;
}

const WEB = Platform.OS === 'web';
/** Segurar antes de arrastar com o dedo: o mesmo tempo dos chips da `ui/ArrasteDaLista`. */
const SEGURAR_MS = 300;

/**
 * O mês em grade, igual nos "Dias de treino" do aluno e na Agenda do Início do treinador (21/12): "‹ Dezembro 2026 ›"
 * (também deslizando), as letras de segunda a domingo e as semanas. A grade é uma parada só no Tab e as setas andam pelos
 * dias; quem usa decide o que é cada dia (`desenharDia`, com o {@link DiaDaGrade}) e o que andar faz.
 */
export function MesEmGrade<T extends { data: string }>({ titulo, rotulo, semanas, desenharDia, aoAnterior, aoProximo, motivoAnterior, motivoProximo, aoAndar, aoEscolher, aoFocar, aoArrastar, children }: Props<T>) {
  const { cores } = useTema();
  const [focada, setFocada] = useState(false);
  const deslize = Gesture.Pan().runOnJS(true).activeOffsetX([-24, 24]).failOffsetY([-12, 12]).onEnd((e) => {
    if (e.translationX <= -DESLIZE) aoProximo?.();
    else if (e.translationX >= DESLIZE) aoAnterior?.();
  });
  const { grade, aoMedir, gesto } = useArrasteDosDias(semanas, aoArrastar);
  const teclado = Platform.OS === 'web'
    ? {
        tabIndex: 0 as const,
        onKeyDown: (evento: { key: string; preventDefault?: () => void }) => {
          if (aoEscolher && focada && (evento.key === 'Enter' || evento.key === ' ')) {
            evento.preventDefault?.();
            aoEscolher();
            return;
          }
          const salto = SALTOS[evento.key];
          if (salto === undefined) return;
          evento.preventDefault?.();
          setFocada(true);
          aoAndar(salto);
        },
        // O anel é do teclado: o clique num dia foca o botão dele e não acende a grade.
        onFocus: (evento: { target: unknown; currentTarget: unknown }) => { setFocada(evento.target === evento.currentTarget); aoFocar?.(); },
        onBlur: () => setFocada(false),
      }
    : {};
  return (
    <>
      <View style={estilos.navegacao}>
        <IconeBotao Icone={ChevronLeft} rotulo="Mês anterior" aoTocar={() => aoAnterior?.()} desabilitado={!aoAnterior} motivo={motivoAnterior} />
        <Texto variante="subtitulo" numerico style={estilos.mes} accessibilityLiveRegion="polite">{titulo}</Texto>
        <IconeBotao Icone={ChevronRight} rotulo="Próximo mês" aoTocar={() => aoProximo?.()} desabilitado={!aoProximo} motivo={motivoProximo} />
      </View>
      {children}
      {/* `pan-y`: sem isto o dedo que começa no calendário não rola a página na web do celular (o padrão é `none`). */}
      <GestureDetector gesture={gesto(deslize)} touchAction="pan-y">
        <View
          {...teclado}
          ref={grade}
          onLayout={aoMedir}
          accessibilityLabel={rotulo}
          accessibilityHint={Platform.OS === 'web' ? `Use as setas para andar pelos dias${aoEscolher ? ' e Enter para escolher' : ''}.` : undefined}
          style={[estilos.grade, aoArrastar && WEB ? SEM_SELECAO : null, { outlineColor: cores.anelFoco, outlineStyle: 'solid', outlineWidth: focada ? 2 : 0, outlineOffset: 2 }]}>
          <View style={estilos.semana} aria-hidden>
            {LETRAS_DA_SEMANA.map((letra, i) => (
              <Texto key={i} variante="pequeno" cor="suave" style={estilos.letra}>{letra}</Texto>
            ))}
          </View>
          {semanas.map((semana, i) => (
            <View key={i} style={estilos.semana}>
              {semana.map((d, j) => (d ? <Fragment key={d.data}>{desenharDia(d)}</Fragment> : <View key={`vazio-${j}`} style={estilos.celula} />))}
            </View>
          ))}
        </View>
      </GestureDetector>
    </>
  );
}

/** O arraste que marca um intervalo de dias: o dia sai do ponto na grade, medida no `onLayout`. */
function useArrasteDosDias<T extends { data: string }>(semanas: Props<T>['semanas'], aoArrastar: Props<T>['aoArrastar']) {
  const grade = useRef<View>(null);
  const medida = useRef({ largura: 0, altura: 0 });
  const arraste = useRef<{ primeiro: string; ultimo: string } | null>(null);
  // O dedo que segurou o dia deixa de rolar a página; precisa ouvir desde antes do toque.
  const comArraste = !!aoArrastar;
  useEffect(() => (comArraste ? segurarRolagem(grade.current, () => arraste.current !== null) : undefined), [comArraste]);
  const diaEm = (e: { x: number; y: number }) => diaNoPonto(semanas, e, medida.current, ALVO_TOQUE);
  const marcando = (g: PanGesture, toque: boolean) => g.runOnJS(true).enabled(comArraste)
    .onTouchesDown((e, gestor) => { if (WEB && (e.pointerType === PointerType.TOUCH) !== toque) gestor.fail(); })
    .onStart((e) => {
      const dia = diaEm({ x: e.x - e.translationX, y: e.y - e.translationY });
      if (!dia) return;
      arraste.current = { primeiro: dia, ultimo: dia };
      // Segurar já escolhe o dia; com o mouse, só ao passar para outro (um clique tremido não é arraste).
      if (toque) aoArrastar?.(dia, dia);
    })
    .onUpdate((e) => {
      const dia = diaEm(e);
      if (!arraste.current || !dia || dia === arraste.current.ultimo) return;
      arraste.current.ultimo = dia;
      aoArrastar?.(arraste.current.primeiro, dia);
    })
    .onFinalize(() => { arraste.current = null; });
  // Na web, 16 px nunca chegam a ativar sem segurar (`ui/ArrasteDaLista`).
  const segurando = Gesture.Pan().activateAfterLongPress(SEGURAR_MS);
  const gesto = (deslize: PanGesture) => (!comArraste ? deslize
    : WEB ? Gesture.Race(marcando(Gesture.Pan().minDistance(8), false), marcando(segurando.minDistance(16), true), deslize)
    : Gesture.Race(marcando(segurando, true), deslize));
  const aoMedir = (e: LayoutChangeEvent) => { medida.current = { largura: e.nativeEvent.layout.width, altura: e.nativeEvent.layout.height }; };
  return { grade, aoMedir, gesto };
}

/** Na web, `focusable={false}` não tira o `<button>` do Tab e o `selected` não chega a ele: vão `tabIndex` e `aria-pressed` (sem tipo no React Native). */
export const foraDoTab = (selecionado: boolean) => (Platform.OS === 'web' ? { tabIndex: -1, 'aria-pressed': selecionado } as object : { focusable: false });

/**
 * Um dia da {@link MesEmGrade}: o número com o sinal embaixo (✓, ponto…), o anel de hoje e a seleção neutra. Sem `aoTocar`,
 * só mostra. O dia não entra no Tab (a grade é que entra).
 */
export function DiaDaGrade({ dia, rotulo, hoje, selecionado = false, corDoNumero, fundo, contorno, sinal, aoTocar }: {
  dia: number;
  rotulo: string;
  hoje: boolean;
  selecionado?: boolean;
  corDoNumero: string;
  fundo?: string;
  contorno?: string;
  /** Até 10 px de altura; sem ele, o espaço fica guardado para o número não andar. */
  sinal?: ReactNode;
  aoTocar?: () => void;
}) {
  const { cores } = useTema();
  const marca = (
    <View style={[estilos.anel, hoje ? { borderColor: cores.texto } : null]}>
      <View style={[estilos.marca, fundo ? { backgroundColor: fundo } : null, contorno ? { borderColor: contorno } : null]}>
        <Texto numerico style={[estilos.numero, { color: corDoNumero }]}>{dia}</Texto>
        {sinal ?? <View style={estilos.semSinal} />}
      </View>
    </View>
  );
  if (!aoTocar) return <View style={estilos.celula} accessible accessibilityLabel={rotulo}>{marca}</View>;
  return (
    <Pressable {...foraDoTab(selecionado)} accessibilityRole="button" accessibilityLabel={rotulo} accessibilityState={{ selected: selecionado }}
      onPress={aoTocar}
      style={(estado) => [estilos.celula, selecionado ? { backgroundColor: cores.sobre, borderColor: cores.bordaCampo } : sobre(estado) ? { backgroundColor: cores.sobre } : null]}>
      {marca}
    </Pressable>
  );
}

/** Segurar um dia na web do celular selecionaria o número dele. */
const SEM_SELECAO = { userSelect: 'none' } as object;

const estilos = StyleSheet.create({
  navegacao: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  mes: { flex: 1, textAlign: 'center' },
  grade: { borderRadius: RAIO_CONTROLE },
  semana: { flexDirection: 'row' },
  letra: { flex: 1, textAlign: 'center' },
  // Sem vão entre os dias: em 360 px cada coluna fica com ~41 px, e o toque ocupa a coluna inteira.
  celula: { flex: 1, minWidth: 0, height: ALVO_TOQUE, alignItems: 'center', justifyContent: 'center', borderRadius: RAIO_CONTROLE, borderWidth: 1, borderColor: 'transparent' },
  anel: { width: 40, height: 40, borderRadius: 20, borderWidth: 2, borderColor: 'transparent', alignItems: 'center', justifyContent: 'center' },
  marca: { width: 32, height: 32, borderRadius: 16, borderWidth: 2, borderColor: 'transparent', alignItems: 'center', justifyContent: 'center' },
  numero: { fontSize: 13, lineHeight: 15 },
  semSinal: { height: espaco(1.25) },
});
