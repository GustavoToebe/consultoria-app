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
import Svg, { Circle, Path, Polygon, Rect } from 'react-native-svg';

import { ACENDE, amostrar, CORRE, curvar, CURVA, ECG, ENTRA, FRASE, fracaoDoLaco } from './animacoes';
import { RaiosDoFogo } from '../ui/EnfeitesDaFesta';
import { ANO_NOVO, ECG_DA_FESTA, estrela, NATAL, TEXTOS_DA_FESTA } from './festas';
import { ConjuntoDaMarca, NomeDoProduto, Simbolo } from './Marca';
import { ALTURA_DO_SIMBOLO, BARRAS, CARREGAMENTO, COR, NOME, SIMBOLO_FINAL, TEMPO, TEXTOS, type VariacaoDeCarregamento } from './medidas';
import { useVisual } from './visual';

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
  const { cores, festa } = useVisual();
  const daFesta = festa ? TEXTOS_DA_FESTA[festa] : null;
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
          comChapeu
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
              <Text style={[estilos.titulo, { color: cores.texto }]}>{semConexao ? TEXTOS.semConexao : (daFesta?.demora ?? TEXTOS.demora)}</Text>
              <Text style={[estilos.ajuda, { color: cores.secundario }]}>{TEXTOS.demoraAjuda}</Text>
            </View>
            <Pressable
              accessibilityRole="button"
              onPress={() => void tentarDeNovo()}
              style={({ pressed }) => [estilos.botao, { backgroundColor: pressed ? cores.botaoPressionado : cores.botao }]}
              testID="carregamento-tentar-de-novo"
            >
              <Text style={[estilos.textoDoBotao, { color: cores.textoDoBotao }]}>{TEXTOS.tentarDeNovo}</Text>
            </Pressable>
          </Animated.View>
        ) : (
          <View style={estilos.coluna2} testID={`carregamento-${variacao}`}>
            <Indicador variacao={variacao} relogio={relogio} />
            {variacao !== 'frases' && (
              <View style={estilos.legenda}>
                {daFesta && <Text style={[estilos.titulo, { color: cores.texto }]}>{daFesta.saudacao}</Text>}
                <Text style={[estilos.carregando, { color: cores.secundario }]}>{TEXTOS.carregando}</Text>
              </View>
            )}
          </View>
        )}
      </View>
    </Animated.View>
  );
}

/** A cor que acende: a marca e, no Ano Novo, o dourado. */
function useDestaque(): string {
  const { cores, festa, modo } = useVisual();
  return festa === 'ano-novo' ? ANO_NOVO[modo].ouro : cores.marca;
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
  const { cores, festa } = useVisual();
  const destaque = useDestaque();
  const corre = useAnimatedStyle(() => ({
    // Parada (movimento reduzido), a barra fica onde o CSS sem animação a deixa: no começo do trilho.
    transform: [{ translateX: relogio ? CORREDOR * amostrar(CORRE.x, fracaoDoLaco(relogio.get(), CORRE.cicloMs)) : 0 }],
  }));
  if (festa === 'natal') return <BengalaDoce relogio={relogio} />;
  return (
    <View style={[estilos.trilho, { backgroundColor: cores.trilho }]} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Animated.View style={[estilos.corredor, { backgroundColor: destaque }, corre]} />
    </View>
  );
}

/** Natal: a barra inteira listrada como bengala doce, com as listras andando (um passo de 22,6 px a cada 900 ms). */
const PASSO_DA_LISTRA = 22.627;
function BengalaDoce({ relogio }: { relogio: SharedValue<number> | null }) {
  const { modo } = useVisual();
  const anda = useAnimatedStyle(() => ({ transform: [{ translateX: relogio ? PASSO_DA_LISTRA * (fracaoDoLaco(relogio.get(), 900) - 1) : 0 }] }));
  const largura = TRILHO + 2 * PASSO_DA_LISTRA;
  const listras = Array.from({ length: Math.ceil(largura / PASSO_DA_LISTRA) + 1 }, (_, i) => `M${(i * PASSO_DA_LISTRA).toFixed(2)} 8l8 -8h11.31l-8 8z`).join('');
  return (
    <View style={[estilos.doce, { borderColor: NATAL[modo].abaBorda }]} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Animated.View style={anda}>
        <Svg width={largura} height={8}><Path d={listras} fill={COR.marca} /></Svg>
      </Animated.View>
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
  const { cores, festa, modo } = useVisual();
  const destaque = useDestaque();
  // De fora para dentro da barra: a anilha grande, a média e a pequena.
  const [c1, c2, c3] = festa === 'natal' ? [cores.marca, NATAL[modo].verde, NATAL[modo].ouro] : [destaque, cores.marca, destaque];
  const p1 = useEntra(relogio, ENTRA.atrasosMs[0]);
  const p2 = useEntra(relogio, ENTRA.atrasosMs[1]);
  const p3 = useEntra(relogio, ENTRA.atrasosMs[2]);
  return (
    <Svg width={220} height={56} viewBox="0 0 220 56" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Rect x={4} y={26} width={212} height={4} rx={2} fill={cores.ponto} />
      <Rect x={60} y={20} width={4} height={16} rx={1} fill={cores.colar} />
      <Rect x={156} y={20} width={4} height={16} rx={1} fill={cores.colar} />
      <RectAnimado animatedProps={p1} x={48} y={6} width={9} height={44} rx={2} fill={c1} />
      <RectAnimado animatedProps={p2} x={36} y={11} width={9} height={34} rx={2} fill={c2} />
      <RectAnimado animatedProps={p3} x={24} y={16} width={9} height={24} rx={2} fill={c3} />
      <RectAnimado animatedProps={p1} x={163} y={6} width={9} height={44} rx={2} fill={c1} />
      <RectAnimado animatedProps={p2} x={175} y={11} width={9} height={34} rx={2} fill={c2} />
      <RectAnimado animatedProps={p3} x={187} y={16} width={9} height={24} rx={2} fill={c3} />
    </Svg>
  );
}

// ── carregamento-3-batimento: ECG cinza e o traço vermelho que o percorre ───────────────────────────────────────────

const ECG_D = 'M0 30 H72 L80 30 L88 8 L98 50 L106 20 L112 30 H220';

function Batimento({ relogio }: { relogio: SharedValue<number> | null }) {
  const { cores, festa, modo } = useVisual();
  const d = festa ? ECG_DA_FESTA[festa] : ECG_D;
  // O contorno da árvore é mais comprido que o comprimento de sempre.
  const comprimento = festa === 'natal' ? 340 : ECG.traco;
  const traco = useAnimatedProps(() => {
    const f = relogio ? fracaoDoLaco(relogio.get(), ECG.cicloMs) : 1;
    return { strokeDashoffset: (amostrar(ECG.deslocamento, f) * comprimento) / ECG.traco, opacity: relogio ? amostrar(ECG.opacidade, f) : 1 };
  });
  return (
    <View>
    <Svg width={220} height={56} viewBox="0 0 220 56" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Path d={d} fill="none" stroke={cores.trilho} strokeWidth={2.5} strokeLinejoin="round" strokeLinecap="round" />
      <PathAnimado
        animatedProps={traco}
        d={d}
        fill="none"
        stroke={festa === 'natal' ? NATAL[modo].verde : cores.marca}
        strokeWidth={2.5}
        strokeLinejoin="round"
        strokeLinecap="round"
        strokeDasharray={comprimento}
      />
      {festa === 'natal' && (
        <>
          <Circle cx={103} cy={30} r={3} fill={cores.marca} />
          <Circle cx={118} cy={35} r={3} fill={NATAL[modo].ouro} />
          <Circle cx={110} cy={46} r={3} fill={cores.marca} />
        </>
      )}
    </Svg>
    {/* Fora do Svg: a ponta passa do alto da caixa de 56 px. */}
    {festa === 'natal' && <View style={estilos.estrela}><Svg width={18} height={18}><Polygon points={estrela(9, 9, 8)} fill={NATAL[modo].ouro} /></Svg></View>}
    {festa === 'ano-novo' && <View style={estilos.rojao}><RaiosDoFogo r={26} a={ANO_NOVO[modo].ouro} b={cores.marca} raios={12} /></View>}
    </View>
  );
}

// ── carregamento-4-frases: quatro frases que se revezam e os pontinhos ───────────────────────────────────────────────

function Frase({ texto, indice, relogio }: { texto: string; indice: number; relogio: SharedValue<number> | null }) {
  const { cores } = useVisual();
  const estilo = useAnimatedStyle(() => {
    if (!relogio) return { opacity: indice === 0 ? 1 : 0, transform: [{ translateY: 0 }] };
    const f = fracaoDoLaco(relogio.get(), FRASE.cicloMs, FRASE.atrasosMs[indice]);
    return { opacity: amostrar(FRASE.opacidade, f), transform: [{ translateY: amostrar(FRASE.y, f) }] };
  });
  return <Animated.Text style={[estilos.frase, { color: cores.texto }, estilo]}>{texto}</Animated.Text>;
}

function Ponto({ indice, relogio }: { indice: number; relogio: SharedValue<number> | null }) {
  const { ponto } = useVisual().cores;
  const destaque = useDestaque();
  const estilo = useAnimatedStyle(() => {
    const aceso = relogio ? fracaoDoLaco(relogio.get(), FRASE.cicloMs, FRASE.atrasosMs[indice]) < FRASE.pontoAceso : indice === 0;
    return { backgroundColor: aceso ? destaque : ponto };
  });
  return <Animated.View style={[estilos.ponto, estilo]} />;
}

function Frases({ relogio }: { relogio: SharedValue<number> | null }) {
  const { festa } = useVisual();
  const frases = festa ? TEXTOS_DA_FESTA[festa].frases : TEXTOS.frases;
  return (
    <>
      <View style={estilos.frases} accessible accessibilityLabel={TEXTOS.carregando}>
        {frases.map((texto, i) => (
          <Frase key={texto} texto={texto} indice={i} relogio={relogio} />
        ))}
      </View>
      <View style={estilos.pontos} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        {frases.map((texto, i) => (
          <Ponto key={texto} indice={i} relogio={relogio} />
        ))}
      </View>
    </>
  );
}

// ── carregamento-5-contador: 1 · 2 · 3 · 4 acendendo em sequência ────────────────────────────────────────────────────

const CONTAGEM_DO_ANO_NOVO = ['3', '2', '1', '2027'];

function Numero({ indice, relogio }: { indice: number; relogio: SharedValue<number> | null }) {
  const { cores, festa } = useVisual();
  const { apagado } = cores;
  const destaque = useDestaque();
  const estilo = useAnimatedStyle(() => {
    if (!relogio) return { color: destaque, transform: [{ scale: 1 }] };
    const f = fracaoDoLaco(relogio.get(), ACENDE.cicloMs, ACENDE.atrasosMs[indice]);
    return {
      color: interpolateColor(amostrar(ACENDE.apaga, f), [0, 1], [destaque, apagado]),
      transform: [{ scale: amostrar(ACENDE.escala, f) }],
    };
  });
  return <Animated.Text style={[estilos.numero, estilo]}>{festa === 'ano-novo' ? CONTAGEM_DO_ANO_NOVO[indice] : indice + 1}</Animated.Text>;
}

/** Natal: o número dentro de uma bolinha que acende. */
function Bolinha({ indice, relogio }: { indice: number; relogio: SharedValue<number> | null }) {
  const { cores, modo } = useVisual();
  const n = NATAL[modo];
  const acende = useAnimatedStyle(() => ({
    opacity: relogio ? 1 - 0.85 * amostrar(ACENDE.apaga, fracaoDoLaco(relogio.get(), ACENDE.cicloMs, ACENDE.atrasosMs[indice])) : 1,
  }));
  return (
    <View style={estilos.bolinha}>
      <View style={[estilos.ganchoDaBolinha, { backgroundColor: n.ouro }]} />
      <View style={[estilos.corpoDaBolinha, { backgroundColor: cores.trilho }]}>
        <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: indice % 2 ? n.bola : cores.marca }, acende]} />
        <Text style={estilos.numeroDaBolinha}>{indice + 1}</Text>
      </View>
    </View>
  );
}

function Contador({ relogio }: { relogio: SharedValue<number> | null }) {
  const { cores, festa } = useVisual();
  if (festa === 'natal') {
    return (
      <View style={estilos.contador} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        {[0, 1, 2, 3].map((i) => <Bolinha key={i} indice={i} relogio={relogio} />)}
      </View>
    );
  }
  return (
    <View style={estilos.contador} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {[0, 1, 2, 3].map((i) => (
        <View key={i} style={estilos.contador}>
          {i > 0 && <Text style={[estilos.separador, { color: cores.ponto }]}>·</Text>}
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
  legenda: { alignItems: 'center', gap: 6 },
  carregando: { fontSize: 15 },
  trilho: { width: TRILHO, height: 3, borderRadius: 2, overflow: 'hidden' },
  corredor: { position: 'absolute', left: 0, top: 0, width: CORREDOR, height: 3, borderRadius: 2 },
  frases: { width: 260, height: 24 },
  frase: { position: 'absolute', left: 0, right: 0, top: 0, fontSize: 17, fontWeight: '500', textAlign: 'center' },
  pontos: { flexDirection: 'row', gap: 6 },
  ponto: { width: 6, height: 6, borderRadius: 3 },
  contador: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  numero: { fontSize: 30, lineHeight: 30, fontWeight: '700', fontVariant: ['tabular-nums'], includeFontPadding: false },
  separador: { fontSize: 18 },
  doce: { width: TRILHO, height: 8, borderRadius: 4, overflow: 'hidden', backgroundColor: COR.branco, borderWidth: StyleSheet.hairlineWidth },
  estrela: { position: 'absolute', left: 101, top: -15 },
  rojao: { position: 'absolute', left: 80, top: -24 },
  bolinha: { alignItems: 'center' },
  ganchoDaBolinha: { width: 10, height: 6, borderRadius: 1.5, marginBottom: -1 },
  corpoDaBolinha: { width: 39, height: 39, borderRadius: 20, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
  numeroDaBolinha: { fontSize: 18, fontWeight: '700', color: COR.branco },
  textos: { alignItems: 'center', gap: 8 },
  titulo: { fontSize: 17, fontWeight: '600', textAlign: 'center' },
  ajuda: { fontSize: 15, textAlign: 'center' },
  botao: { minHeight: 48, paddingHorizontal: 28, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  textoDoBotao: { fontSize: 16, fontWeight: '600' },
});
