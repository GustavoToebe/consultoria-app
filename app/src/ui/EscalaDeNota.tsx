import { useLayoutEffect, useState, type Ref } from 'react';
import { useSharedValue } from 'react-native-reanimated';
import { StyleSheet, View, type AccessibilityActionEvent, type LayoutChangeEvent } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';

import { posicaoDoValor, valorAposPasso, valorDaPosicao } from '../dominio/escalaNota';
import { useTema } from '../tema/TemaProvider';
import { ALVO_TOQUE, espaco } from '../tema/tokens';
import { Texto } from './Texto';
import { vibrar } from './vibrar';

interface Props {
  rotulo: string;
  /** Nota escolhida; `null` = ainda sem resposta (o botão só aparece no primeiro toque). */
  valor: number | null;
  aoMudar: (valor: number) => void;
  minimo?: number;
  maximo?: number;
  /** Texto curto das pontas ("muito leve", "máximo"): embaixo da faixa, "0 = muito leve". Sem ele, só os números. */
  rotuloMinimo?: string;
  rotuloMaximo?: string;
  /** Para devolver o foco à faixa (o "Limpar" do esforço some ao limpar). */
  ref?: Ref<View>;
}

const BOTAO = 28;
const MARGEM = BOTAO / 2;
const TRILHA = 6;

/**
 * Nota por controle deslizante: toque ou arraste na horizontal em qualquer ponto da faixa (alvo de 44 px de altura); arrastar na vertical rola a tela. O valor
 * aparece grande ao lado do rótulo. Teclado (setas, Home, End, PageUp/PageDown) e leitor de tela (aumentar/diminuir) também ajustam.
 * `aoMudar` só dispara quando a nota inteira muda, não a cada pixel arrastado. A parte preenchida e o botão vão na cor de
 * ação (rodada 2 do APK, 01/12): ≥ 3:1 contra o cartão em todas as paletas (`aluno/salvar/contrasteDoSalvar.test.ts`).
 */
export function EscalaDeNota({ rotulo, valor, aoMudar, minimo = 0, maximo = 10, rotuloMinimo, rotuloMaximo, ref }: Props) {
  const { cores } = useTema();
  const [largura, setLargura] = useState(0);
  // Última nota enviada no gesto atual: o arraste pode passar várias vezes pelo mesmo valor antes de a tela repintar.
  const ultimo = useSharedValue(Number.NaN);

  const aplicarAgora = (x: number) => {
    const nota = valorDaPosicao(x, largura, minimo, maximo, MARGEM);
    if (nota === null || nota === ultimo.get()) return;
    ultimo.set(nota);
    vibrar.leve();
    aoMudar(nota);
  };
  // Na web o `GestureDetector` pode ficar com os callbacks do primeiro render (largura 0: o toque era ignorado até outro
  // render). O gesto chama sempre a versão do render atual.
  const [doGesto] = useState(() => {
    let atual: (x: number) => void = () => {};
    return { trocar: (f: (x: number) => void) => { atual = f; }, aplicar: (x: number) => atual(x) };
  });
  useLayoutEffect(() => { doGesto.trocar(aplicarAgora); });
  // Arraste horizontal escolhe a nota; arraste vertical reprova o gesto e a rolagem da tela segue (o sistema de
  // responder do RN prenderia o dedo na faixa). Filhos têm `pointerEvents="none"`: o alvo é sempre a faixa, e o `x`
  // do gesto é relativo a ela.
  const comecar = () => { ultimo.set(valor ?? Number.NaN); };
  const arrastar = Gesture.Pan().runOnJS(true)
    .activeOffsetX([-8, 8])
    .failOffsetY([-10, 10])
    .onBegin(comecar)
    .onUpdate((evento) => doGesto.aplicar(evento.x));
  const tocar = Gesture.Tap().runOnJS(true)
    .maxDistance(10)
    .onBegin(comecar)
    .onEnd((evento, sucesso) => { if (sucesso) doGesto.aplicar(evento.x); });
  const gesto = Gesture.Race(arrastar, tocar);

  const passo = (direcao: 1 | -1) => aoMudar(valorAposPasso(valor, direcao, minimo, maximo));
  // PageUp/PageDown: um quinto da escala (2 na de 0 a 10); sem nota, cai no meio como as setas.
  const salto = (direcao: 1 | -1) => aoMudar(valor === null ? valorAposPasso(null, direcao, minimo, maximo)
    : Math.min(maximo, Math.max(minimo, valor + direcao * Math.max(1, Math.round((maximo - minimo) / 5)))));
  const aoAcessibilidade = (evento: AccessibilityActionEvent) => {
    if (evento.nativeEvent.actionName === 'increment') passo(1);
    if (evento.nativeEvent.actionName === 'decrement') passo(-1);
  };
  const aoTeclar = (evento: { key: string; preventDefault?: () => void }) => {
    const tecla = evento.key;
    if (tecla === 'ArrowRight' || tecla === 'ArrowUp') passo(1);
    else if (tecla === 'ArrowLeft' || tecla === 'ArrowDown') passo(-1);
    else if (tecla === 'Home') aoMudar(minimo);
    else if (tecla === 'End') aoMudar(maximo);
    else if (tecla === 'PageUp') salto(1);
    else if (tecla === 'PageDown') salto(-1);
    else return;
    evento.preventDefault?.();
  };
  const teclado = { tabIndex: 0 as const, onKeyDown: aoTeclar };

  const pronta = largura > 2 * MARGEM;
  const centro = valor === null ? null : posicaoDoValor(valor, largura, minimo, maximo, MARGEM);
  const pontasFaladas = [rotuloMinimo?.trim() && `${minimo} = ${rotuloMinimo.trim()}`, rotuloMaximo?.trim() && `${maximo} = ${rotuloMaximo.trim()}`].filter(Boolean).join(', ');
  const pontos = Array.from({ length: maximo - minimo + 1 }, (_, i) => minimo + i);

  return (
    <View style={estilos.campo}>
      <View style={estilos.cabecalho}>
        <Texto variante="rotulo" cor={cores.texto} style={estilos.rotulo}>{rotulo}</Texto>
        {/* Sem nota, o "—" e o trilho sem marcador pareciam controle desligado: diz o que fazer. */}
        {valor === null ? <Texto variante="pequeno">Toque para dar a nota</Texto> : <Texto variante="destaque">{String(valor)}</Texto>}
      </View>
      <GestureDetector gesture={gesto} touchAction="pan-y">
      <View
        ref={ref}
        {...teclado}
        accessible
        accessibilityRole="adjustable"
        accessibilityLabel={valor === null ? `${rotulo}. Toque ou arraste para escolher a nota` : `${rotulo}, ${valor}`}
        // `aria-value*` e não `accessibilityValue`: a web (react-native-web) ignora o objeto e o `role=slider` ficava sem valor.
        aria-valuemin={minimo} aria-valuemax={maximo} aria-valuenow={valor ?? undefined} aria-valuetext={valor === null ? 'sem nota' : String(valor)}
        accessibilityHint={pontasFaladas || undefined}
        accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
        onAccessibilityAction={aoAcessibilidade}
        onLayout={(e: LayoutChangeEvent) => setLargura(e.nativeEvent.layout.width)}
        style={estilos.area}>
        {pronta ? (
          <>
            <View pointerEvents="none" style={[estilos.trilha, { left: MARGEM, right: MARGEM, backgroundColor: cores.divisor }]} />
            {centro !== null ? (
              <View pointerEvents="none" style={[estilos.trilha, { left: MARGEM, width: centro - MARGEM, backgroundColor: cores.acao }]} />
            ) : null}
            {pontos.map((n) => (
              <View key={n} pointerEvents="none"
                style={[estilos.marca, { left: posicaoDoValor(n, largura, minimo, maximo, MARGEM) - 2, backgroundColor: valor !== null && n <= valor ? cores.sobreAcao : cores.bordaCampo }]} />
            ))}
            {centro !== null ? (
              <View pointerEvents="none" style={[estilos.botao, { left: centro - MARGEM, backgroundColor: cores.acao, borderColor: cores.superficie }]} />
            ) : null}
          </>
        ) : null}
      </View>
      </GestureDetector>
      {/* O leitor de tela ouve as pontas na dica da faixa (`pontasFaladas`): aqui só para os olhos. */}
      <View style={estilos.pontas} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
        <Texto variante="pequeno" numerico style={estilos.pontaInicio}>{rotuloMinimo?.trim() ? `${minimo} = ${rotuloMinimo.trim()}` : String(minimo)}</Texto>
        <Texto variante="pequeno" numerico style={estilos.pontaFim}>{rotuloMaximo?.trim() ? `${maximo} = ${rotuloMaximo.trim()}` : String(maximo)}</Texto>
      </View>
    </View>
  );
}

const estilos = StyleSheet.create({
  campo: { gap: espaco(0.5), alignSelf: 'stretch', maxWidth: 480 },
  cabecalho: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: espaco(1) },
  rotulo: { flex: 1 },
  area: { height: ALVO_TOQUE, justifyContent: 'center' },
  trilha: { position: 'absolute', height: TRILHA, borderRadius: TRILHA / 2 },
  marca: { position: 'absolute', width: 4, height: 4, borderRadius: 2 },
  botao: { position: 'absolute', width: BOTAO, height: BOTAO, borderRadius: BOTAO / 2, borderWidth: 3 },
  pontas: { flexDirection: 'row', justifyContent: 'space-between', gap: espaco(2) },
  pontaInicio: { flex: 1 },
  pontaFim: { flex: 1, textAlign: 'right' },
});
