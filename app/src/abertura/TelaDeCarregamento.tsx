import * as Updates from 'expo-updates';
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, {
  Easing,
  FadeIn,
  interpolateColor,
  type SharedValue,
  useAnimatedProps,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import Svg, { Path, Rect } from 'react-native-svg';

import { ACENDE, amostrar, CORRE, curvar, CURVA, ECG, ENTRA, FRASE, fracaoDoLaco } from './animacoes';
import { COR_QUE_FALTA } from './coresQueFaltam';
import { ConjuntoDaMarca, NomeDoProduto, Simbolo } from './Marca';
import { ALTURA_DO_SIMBOLO, BARRAS, CARREGAMENTO, COR, NOME, SIMBOLO_FINAL, TEMPO, TEXTOS, type VariacaoDeCarregamento } from './medidas';

/** O conjunto sobe à posição da mensagem de demora em 300 ms (a prévia `carregamento-demorou` é estática). */
const SUBIDA_MS = 300;
const ESPACO = 28;

type Props = {
  largura: number;
  altura: number;
  variacao: VariacaoDeCarregamento;
  /** Relógio dos laços; nulo = parado (movimento reduzido). */
  relogio: SharedValue<number> | null;
  /** Instante (ms) de onde contam as 8 s da mensagem de demora. */
  inicio: number;
  semConexao?: boolean;
};

/**
 * Carregamento sobre o fundo da abertura, ancorado no fim dela: símbolo pequeno (0,44) com centro 46 px acima do centro
 * da janela, nome com centro 9 px abaixo e a variação 28 px abaixo do nome. Passadas `TEMPO.demoraMs` desde `inicio`, o
 * conjunto sobe e a variação dá lugar à mensagem de `carregamento-demorou.html`.
 */
export function TelaDeCarregamento({ largura, altura, variacao, relogio, inicio, semConexao = false }: Props) {
  const [inicioDoRelogio, setInicioDoRelogio] = useState(inicio);
  const [demorou, setDemorou] = useState(() => Date.now() - inicio >= TEMPO.demoraMs);
  const subida = useSharedValue(demorou ? 1 : 0);

  useEffect(() => {
    if (demorou) return;
    const id = setTimeout(() => setDemorou(true), Math.max(0, inicioDoRelogio + TEMPO.demoraMs - Date.now()));
    return () => clearTimeout(id);
  }, [demorou, inicioDoRelogio]);

  useEffect(() => {
    subida.set(relogio ? withTiming(demorou ? 1 : 0, { duration: SUBIDA_MS, easing: Easing.linear }) : demorou ? 1 : 0);
  }, [demorou, relogio, subida]);

  const estiloDaSubida = useAnimatedStyle(() => ({
    transform: [{ translateY: -CARREGAMENTO.subidaDaDemora * curvar(CURVA.easeInOut, subida.get()) }],
  }));

  async function tentarDeNovo() {
    try {
      await Updates.reloadAsync();
    } catch {
      // Sem recarregar (sem `expo-updates` nesta build, por exemplo): volta a esperar mais 8 s.
      setInicioDoRelogio(Date.now());
      setDemorou(false);
    }
  }

  const cx = largura / 2;
  const cy = altura / 2;
  const centroDoNome = cy + CARREGAMENTO.nomeAbaixo;
  return (
    <Animated.View style={[StyleSheet.absoluteFill, estiloDaSubida]} pointerEvents="box-none">
      <ConjuntoDaMarca>
        <Simbolo
          estilo={{
            position: 'absolute',
            left: cx - BARRAS.largura / 2,
            top: cy - CARREGAMENTO.simboloAcima - ALTURA_DO_SIMBOLO / 2,
            transform: [{ scale: SIMBOLO_FINAL.escala }],
          }}
        />
        <NomeDoProduto estilo={[estilos.nome, { top: centroDoNome - NOME.tamanho / 2 }]} />
      </ConjuntoDaMarca>
      <View style={[estilos.coluna, { top: centroDoNome + NOME.tamanho / 2 + ESPACO }]} pointerEvents="box-none">
        {demorou ? (
          <Animated.View entering={FadeIn.duration(TEMPO.saidaMs)} style={estilos.coluna2} accessibilityLiveRegion="polite">
            <View style={estilos.textos}>
              <Text style={estilos.titulo}>{semConexao ? TEXTOS.semConexao : TEXTOS.demora}</Text>
              <Text style={estilos.ajuda}>{TEXTOS.demoraAjuda}</Text>
            </View>
            <Pressable
              accessibilityRole="button"
              onPress={() => void tentarDeNovo()}
              style={({ pressed }) => [estilos.botao, pressed && estilos.botaoPressionado]}
              testID="carregamento-tentar-de-novo"
            >
              <Text style={estilos.textoDoBotao}>{TEXTOS.tentarDeNovo}</Text>
            </Pressable>
          </Animated.View>
        ) : (
          <View style={estilos.coluna2} testID={`carregamento-${variacao}`}>
            <Indicador variacao={variacao} relogio={relogio} />
            {variacao !== 'frases' && <Text style={estilos.carregando}>{TEXTOS.carregando}</Text>}
          </View>
        )}
      </View>
    </Animated.View>
  );
}

function Indicador({ variacao, relogio }: { variacao: VariacaoDeCarregamento; relogio: SharedValue<number> | null }) {
  switch (variacao) {
    case 'base':
      return <Base relogio={relogio} />;
    case 'anilhas':
      return <Anilhas relogio={relogio} />;
    case 'batimento':
      return <Batimento relogio={relogio} />;
    case 'frases':
      return <Frases relogio={relogio} />;
    case 'contador':
      return <Contador relogio={relogio} />;
  }
}

// ── carregamento-1-base: trilho 160×3 e a barra de 40% que corre ─────────────────────────────────────────────────────

const TRILHO = 160;
const CORREDOR = TRILHO * 0.4;

function Base({ relogio }: { relogio: SharedValue<number> | null }) {
  const corre = useAnimatedStyle(() => ({
    // Parada (movimento reduzido), a barra fica onde o CSS sem animação a deixa: no começo do trilho.
    transform: [{ translateX: relogio ? CORREDOR * amostrar(CORRE.x, fracaoDoLaco(relogio.get(), CORRE.cicloMs)) : 0 }],
  }));
  return (
    <View style={estilos.trilho} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Animated.View style={[estilos.corredor, corre]} />
    </View>
  );
}

// ── carregamento-2-anilhas: barra 220×56 e três anilhas de cada lado entrando ───────────────────────────────────────

const RectAnimado = Animated.createAnimatedComponent(Rect);
const PathAnimado = Animated.createAnimatedComponent(Path);

function useEntra(relogio: SharedValue<number> | null, atrasoMs: number) {
  return useAnimatedProps(() => ({
    opacity: relogio ? amostrar(ENTRA.opacidade, fracaoDoLaco(relogio.get(), ENTRA.cicloMs, atrasoMs)) : 1,
  }));
}

function Anilhas({ relogio }: { relogio: SharedValue<number> | null }) {
  const p1 = useEntra(relogio, ENTRA.atrasosMs[0]);
  const p2 = useEntra(relogio, ENTRA.atrasosMs[1]);
  const p3 = useEntra(relogio, ENTRA.atrasosMs[2]);
  return (
    <Svg width={220} height={56} viewBox="0 0 220 56" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Rect x={4} y={26} width={212} height={4} rx={2} fill={COR.ponto} />
      <Rect x={60} y={20} width={4} height={16} rx={1} fill={COR_QUE_FALTA.colar} />
      <Rect x={156} y={20} width={4} height={16} rx={1} fill={COR_QUE_FALTA.colar} />
      <RectAnimado animatedProps={p1} x={48} y={6} width={9} height={44} rx={2} fill={COR.marca} />
      <RectAnimado animatedProps={p2} x={36} y={11} width={9} height={34} rx={2} fill={COR.marca} />
      <RectAnimado animatedProps={p3} x={24} y={16} width={9} height={24} rx={2} fill={COR.marca} />
      <RectAnimado animatedProps={p1} x={163} y={6} width={9} height={44} rx={2} fill={COR.marca} />
      <RectAnimado animatedProps={p2} x={175} y={11} width={9} height={34} rx={2} fill={COR.marca} />
      <RectAnimado animatedProps={p3} x={187} y={16} width={9} height={24} rx={2} fill={COR.marca} />
    </Svg>
  );
}

// ── carregamento-3-batimento: ECG cinza e o traço vermelho que o percorre ───────────────────────────────────────────

const ECG_D = 'M0 30 H72 L80 30 L88 8 L98 50 L106 20 L112 30 H220';

function Batimento({ relogio }: { relogio: SharedValue<number> | null }) {
  const traco = useAnimatedProps(() => {
    const f = relogio ? fracaoDoLaco(relogio.get(), ECG.cicloMs) : 1;
    return { strokeDashoffset: amostrar(ECG.deslocamento, f), opacity: relogio ? amostrar(ECG.opacidade, f) : 1 };
  });
  return (
    <Svg width={220} height={56} viewBox="0 0 220 56" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Path d={ECG_D} fill="none" stroke={COR.trilho} strokeWidth={2.5} strokeLinejoin="round" strokeLinecap="round" />
      <PathAnimado
        animatedProps={traco}
        d={ECG_D}
        fill="none"
        stroke={COR.marca}
        strokeWidth={2.5}
        strokeLinejoin="round"
        strokeLinecap="round"
        strokeDasharray={ECG.traco}
      />
    </Svg>
  );
}

// ── carregamento-4-frases: quatro frases que se revezam e os pontinhos ───────────────────────────────────────────────

function Frase({ texto, indice, relogio }: { texto: string; indice: number; relogio: SharedValue<number> | null }) {
  const estilo = useAnimatedStyle(() => {
    if (!relogio) return { opacity: indice === 0 ? 1 : 0, transform: [{ translateY: 0 }] };
    const f = fracaoDoLaco(relogio.get(), FRASE.cicloMs, FRASE.atrasosMs[indice]);
    return { opacity: amostrar(FRASE.opacidade, f), transform: [{ translateY: amostrar(FRASE.y, f) }] };
  });
  return <Animated.Text style={[estilos.frase, estilo]}>{texto}</Animated.Text>;
}

function Ponto({ indice, relogio }: { indice: number; relogio: SharedValue<number> | null }) {
  const estilo = useAnimatedStyle(() => {
    const aceso = relogio ? fracaoDoLaco(relogio.get(), FRASE.cicloMs, FRASE.atrasosMs[indice]) < FRASE.pontoAceso : indice === 0;
    return { backgroundColor: aceso ? COR.marca : COR.ponto };
  });
  return <Animated.View style={[estilos.ponto, estilo]} />;
}

function Frases({ relogio }: { relogio: SharedValue<number> | null }) {
  return (
    <>
      <View style={estilos.frases} accessible accessibilityLabel={TEXTOS.carregando}>
        {TEXTOS.frases.map((texto, i) => (
          <Frase key={texto} texto={texto} indice={i} relogio={relogio} />
        ))}
      </View>
      <View style={estilos.pontos} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        {TEXTOS.frases.map((texto, i) => (
          <Ponto key={texto} indice={i} relogio={relogio} />
        ))}
      </View>
    </>
  );
}

// ── carregamento-5-contador: 1 · 2 · 3 · 4 acendendo em sequência ────────────────────────────────────────────────────

function Numero({ indice, relogio }: { indice: number; relogio: SharedValue<number> | null }) {
  const estilo = useAnimatedStyle(() => {
    if (!relogio) return { color: COR.marca, transform: [{ scale: 1 }] };
    const f = fracaoDoLaco(relogio.get(), ACENDE.cicloMs, ACENDE.atrasosMs[indice]);
    return {
      color: interpolateColor(amostrar(ACENDE.apaga, f), [0, 1], [COR.marca, COR.apagado]),
      transform: [{ scale: amostrar(ACENDE.escala, f) }],
    };
  });
  return <Animated.Text style={[estilos.numero, estilo]}>{indice + 1}</Animated.Text>;
}

function Contador({ relogio }: { relogio: SharedValue<number> | null }) {
  return (
    <View style={estilos.contador} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {[0, 1, 2, 3].map((i) => (
        <View key={i} style={estilos.contador}>
          {i > 0 && <Text style={estilos.separador}>·</Text>}
          <Numero indice={i} relogio={relogio} />
        </View>
      ))}
    </View>
  );
}

const estilos = StyleSheet.create({
  nome: { position: 'absolute', left: 0, right: 0 },
  coluna: { position: 'absolute', left: 0, right: 0, alignItems: 'center', paddingHorizontal: 32 },
  coluna2: { alignItems: 'center', gap: ESPACO },
  carregando: { fontSize: 15, color: COR.secundario },
  trilho: { width: TRILHO, height: 3, backgroundColor: COR.trilho, borderRadius: 2, overflow: 'hidden' },
  corredor: { position: 'absolute', left: 0, top: 0, width: CORREDOR, height: 3, backgroundColor: COR.marca, borderRadius: 2 },
  frases: { width: 260, height: 24 },
  frase: { position: 'absolute', left: 0, right: 0, top: 0, fontSize: 17, fontWeight: '500', color: COR.texto, textAlign: 'center' },
  pontos: { flexDirection: 'row', gap: 6 },
  ponto: { width: 6, height: 6, borderRadius: 3 },
  contador: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  numero: { fontSize: 30, lineHeight: 30, fontWeight: '700', fontVariant: ['tabular-nums'], color: COR.apagado, includeFontPadding: false },
  separador: { fontSize: 18, color: COR.ponto },
  textos: { alignItems: 'center', gap: 8 },
  titulo: { fontSize: 17, fontWeight: '600', color: COR.texto, textAlign: 'center' },
  ajuda: { fontSize: 15, color: COR.secundario, textAlign: 'center' },
  botao: { minHeight: 48, paddingHorizontal: 28, borderRadius: 12, backgroundColor: COR.texto, alignItems: 'center', justifyContent: 'center' },
  botaoPressionado: { backgroundColor: COR_QUE_FALTA.branco },
  textoDoBotao: { fontSize: 16, fontWeight: '600', color: COR.fundo },
});
