import { StyleSheet, View } from 'react-native';
import Animated, { type SharedValue, useAnimatedStyle } from 'react-native-reanimated';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';

import { ABERTURAS, amostrar, CHAPEU_CAI, fracaoNaPrevia, type ReceitaDaAbertura } from './animacoes';
import { ConjuntoDaMarca, ESPACAMENTO_DO_NOME, NomeDoProduto, Simbolo } from './Marca';
import { ALTURA_DO_SIMBOLO, BARRAS, CARREGAMENTO, COR, NOME, type VariacaoDeAbertura } from './medidas';

/** Posições da prévia (390×844, centro 195,422) relativas ao centro da janela. */
const NOME_AO_LADO = { esquerda: 121 - 195, topo: 411 - 422 } as const;
const ONDA = { tamanho: 180, borda: 2 } as const;
const LUZ = { esquerda: -70, largura: 60 } as const;

type Props = {
  variacao: VariacaoDeAbertura;
  /** 0..1 em `TEMPO.aberturaMs` (a parte da prévia antes do `sai`). */
  progresso: SharedValue<number>;
  cx: number;
  cy: number;
};

/** Uma abertura das prévias (`abertura-N-*.html`): símbolo, barras, nome e os extras (luz do Brilho, ondas do Pulsar). */
export function CenaDaAbertura({ variacao, progresso, cx, cy }: Props) {
  const r: ReceitaDaAbertura = ABERTURAS[variacao];

  const simbolo = useAnimatedStyle(() => {
    const f = fracaoNaPrevia(r, progresso.get());
    return {
      transform: [
        { translateX: r.simbolo.x ? amostrar(r.simbolo.x, f) : 0 },
        { translateY: r.simbolo.y ? amostrar(r.simbolo.y, f) : 0 },
        { scale: amostrar(r.simbolo.escala, f) },
      ],
    };
  });
  const barra1 = useEstiloDaBarra(r, progresso, 0);
  const barra2 = useEstiloDaBarra(r, progresso, 1);
  const barra3 = useEstiloDaBarra(r, progresso, 2);
  const luz = useAnimatedStyle(() => ({
    transform: [{ translateX: r.luz ? amostrar(r.luz, fracaoNaPrevia(r, progresso.get())) : 0 }],
  }));
  const onda1 = useEstiloDaOnda(r, progresso, 0);
  const onda2 = useEstiloDaOnda(r, progresso, 1);
  const nome = useAnimatedStyle(() => {
    const f = fracaoNaPrevia(r, progresso.get());
    return {
      opacity: Math.min(1, Math.max(0, amostrar(r.nome.opacidade, f))),
      transform: [
        { translateX: r.nome.x ? amostrar(r.nome.x, f) : 0 },
        { translateY: r.nome.y ? amostrar(r.nome.y, f) : 0 },
      ],
    };
  });
  const chapeu = useAnimatedStyle(() => {
    const f = fracaoNaPrevia(r, progresso.get());
    return { opacity: amostrar(CHAPEU_CAI.opacidade, f), transform: [{ translateY: amostrar(CHAPEU_CAI.y, f) }] };
  });
  const letras = useAnimatedStyle(() => {
    const espacamento = r.nome.espacamentoEm;
    return {
      letterSpacing: espacamento ? amostrar(espacamento, fracaoNaPrevia(r, progresso.get())) * NOME.tamanho : ESPACAMENTO_DO_NOME,
    };
  });

  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none">
      {r.onda && (
        <>
          <Animated.View style={[estilos.onda, { left: cx - ONDA.tamanho / 2, top: cy - ONDA.tamanho / 2 }, onda1]} />
          <Animated.View style={[estilos.onda, { left: cx - ONDA.tamanho / 2, top: cy - ONDA.tamanho / 2 }, onda2]} />
        </>
      )}
      <ConjuntoDaMarca>
        <Simbolo
          estilo={[{ position: 'absolute', left: cx - BARRAS.largura / 2, top: cy - ALTURA_DO_SIMBOLO / 2 }, simbolo]}
          estilosDasBarras={[barra1, barra2, barra3]}
          origemDasBarras={r.barras?.origem}
          comChapeu
          estiloDoChapeu={chapeu}
          dentroDaBarra={
            r.luz ? (
              <Animated.View style={[estilos.luz, luz]}>
                <Svg width={LUZ.largura} height={BARRAS.altura}>
                  <Defs>
                    <LinearGradient id="luz-da-abertura" x1={0} y1={0} x2={1} y2={0}>
                      <Stop offset={0} stopColor={COR.branco} stopOpacity={0} />
                      <Stop offset={0.5} stopColor={COR.branco} stopOpacity={0.6} />
                      <Stop offset={1} stopColor={COR.branco} stopOpacity={0} />
                    </LinearGradient>
                  </Defs>
                  <Rect x={0} y={0} width={LUZ.largura} height={BARRAS.altura} fill="url(#luz-da-abertura)" />
                </Svg>
              </Animated.View>
            ) : undefined
          }
        />
        <NomeDoProduto
          estilo={[
            r.nome.lugar === 'ao lado'
              ? { position: 'absolute', left: cx + NOME_AO_LADO.esquerda, top: cy + NOME_AO_LADO.topo, justifyContent: 'flex-start' }
              : { position: 'absolute', left: 0, right: 0, top: cy + CARREGAMENTO.nomeAbaixo - NOME.tamanho / 2 },
            nome,
          ]}
          estiloDoTexto={letras}
        />
      </ConjuntoDaMarca>
    </View>
  );
}

function useEstiloDaBarra(r: ReceitaDaAbertura, progresso: SharedValue<number>, i: 0 | 1 | 2) {
  return useAnimatedStyle(() => {
    const b = r.barras;
    if (!b) return {};
    const f = fracaoNaPrevia(r, progresso.get(), b.atrasosS[i]);
    return {
      opacity: b.opacidade ? Math.min(1, Math.max(0, amostrar(b.opacidade, f))) : 1,
      transform: [{ translateY: b.y ? amostrar(b.y, f) : 0 }, { scaleX: b.escalaX ? amostrar(b.escalaX, f) : 1 }],
    };
  });
}

function useEstiloDaOnda(r: ReceitaDaAbertura, progresso: SharedValue<number>, i: 0 | 1) {
  return useAnimatedStyle(() => {
    const o = r.onda;
    if (!o) return {};
    const f = fracaoNaPrevia(r, progresso.get(), o.atrasosS[i]);
    return { opacity: amostrar(o.opacidade, f), transform: [{ scale: amostrar(o.escala, f) }] };
  });
}

const estilos = StyleSheet.create({
  onda: {
    position: 'absolute',
    width: ONDA.tamanho,
    height: ONDA.tamanho,
    borderRadius: ONDA.tamanho / 2,
    borderWidth: ONDA.borda,
    borderColor: COR.marca,
    opacity: 0,
  },
  luz: { position: 'absolute', left: LUZ.esquerda, top: 0, width: LUZ.largura, height: BARRAS.altura },
});
