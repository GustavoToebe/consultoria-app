import { Image, type ImageSource } from 'expo-image';
import { Modal, StyleSheet, useWindowDimensions, View } from 'react-native';
import Animated, { type SharedValue, useAnimatedStyle } from 'react-native-reanimated';

import { amostrar, CURVA, fracaoDoLaco, type Trilha } from '../abertura/animacoes';
import { Fundo } from '../abertura/Fundo';
import { useMovimentoReduzidoDaAbertura, useRelogio } from '../abertura/ganchos';
import { Simbolo } from '../abertura/Marca';
import { ALTURA_DO_SIMBOLO, BARRAS, COR } from '../abertura/medidas';
import { ProvedorDoVisual, type VisualDaAbertura, visualDe } from '../abertura/visual';
import { useTema } from '../tema/TemaProvider';
import { Texto } from './Texto';

// Os tempos e as medidas da prévia aprovada (pedidos/conectando-google-agenda/previa.html).
const PULSO: Trilha = { curva: CURVA.easeInOut, quadros: [[0, 1], [0.3, 0.74], [0.6, 1], [1, 1]] };
const PULSO_MS = 1600;
const VIAGEM_MS = 2000;
const CAMINHO: Trilha = { curva: CURVA.linear, quadros: [[0, 0], [1, 1]] };
const APARECE: Trilha = { curva: CURVA.linear, quadros: [[0, 0], [0.15, 1], [0.85, 1], [1, 0]] };
const LARGA = { marca: 104, icone: 96, percurso: 170, cartao: 36, vao: 28 };
const ESTREITA = { marca: 84, icone: 80, percurso: 70, cartao: 22, vao: 16 };

type Props = {
  /** O ícone do outro lado da conexão, como o dono dele entrega: nem cor, nem forma, nem movimento mudam aqui. */
  icone: ImageSource | number;
  /** Nulo enquanto não se sabe o que está sendo conectado: o texto entra depois, e o leitor de tela o anuncia uma vez. */
  titulo: string | null;
  texto: string;
  /** Deu certo: o caminho vira uma linha verde e tudo para. */
  pronto: boolean;
};

/**
 * Tela inteira de espera de uma conexão com outro serviço: o fundo normal da abertura (nunca o da festa), as barras da marca de
 * um lado, o ícone do outro e cartões indo e voltando. O fundo não se move, para emendar com a abertura sem piscar.
 */
export function EsperaDeConexao({ icone, titulo, texto, pronto }: Props) {
  const { modo, cores } = useTema();
  const visual = visualDe(modo, null, 0);
  const { width, height } = useWindowDimensions();
  const reduzido = useMovimentoReduzidoDaAbertura();
  const relogio = useRelogio(!reduzido);
  const m = width <= 520 ? ESTREITA : LARGA;
  const movimento = reduzido || pronto ? null : relogio;
  const escala = m.marca / BARRAS.largura;

  return (
    <Modal transparent visible animationType="none" statusBarTranslucent>
      <View testID="espera-de-conexao" style={[estilos.raiz, { backgroundColor: visual.cores.fundo }]}>
        <ProvedorDoVisual value={visual}>
          <Fundo largura={width} altura={height} relogio={reduzido ? null : relogio} />
          <View style={[estilos.cena, { gap: m.vao }]} accessibilityElementsHidden importantForAccessibility="no-hide-descendants" aria-hidden>
            <View style={{ width: m.marca, height: ALTURA_DO_SIMBOLO * escala }}>
              <Marca escala={escala} relogio={movimento} />
            </View>
            <View style={{ width: m.percurso + m.cartao, height: 52 }}>
              {pronto ? <View testID="espera-pronto" style={[estilos.linha, { backgroundColor: cores.sucesso }]} />
                : [false, false, true, true].map((volta, i) => (
                  // Parados (movimento reduzido), um de cada lado basta.
                  reduzido && i % 2 ? null : <Cartao key={i} volta={volta} atraso={(i % 2) * (VIAGEM_MS / 2)} relogio={movimento}
                    percurso={m.percurso} largura={m.cartao} visual={visual} />
                ))}
            </View>
            <Image source={icone} style={{ width: m.icone, height: m.icone }} contentFit="contain" />
          </View>
        </ProvedorDoVisual>
        <View style={estilos.textos} accessibilityLiveRegion="polite">
          {titulo ? <>
            <Texto variante="titulo" nivel={1} style={estilos.centrado}>{titulo}</Texto>
            <Texto variante="suave" style={estilos.centrado}>{texto}</Texto>
          </> : null}
        </View>
      </View>
    </Modal>
  );
}

function Marca({ escala, relogio }: { escala: number; relogio: SharedValue<number> | null }) {
  const barra = (atraso: number) => {
    'worklet';
    return { transform: [{ scaleX: relogio ? amostrar(PULSO, fracaoDoLaco(relogio.get(), PULSO_MS, atraso)) : 1 }] };
  };
  const a = useAnimatedStyle(() => barra(0));
  const b = useAnimatedStyle(() => barra(120));
  const c = useAnimatedStyle(() => barra(240));
  return <Simbolo estilo={[estilos.marca, { transform: [{ scale: escala }] }]} estilosDasBarras={[a, b, c]} />;
}

function Cartao({ volta, atraso, relogio, percurso, largura, visual }: {
  volta: boolean; atraso: number; relogio: SharedValue<number> | null; percurso: number; largura: number; visual: VisualDaAbertura;
}) {
  const claro = visual.modo === 'CLARO';
  const animado = useAnimatedStyle(() => {
    const f = relogio ? fracaoDoLaco(relogio.get(), VIAGEM_MS, atraso) : 0.25;
    const x = (relogio ? amostrar(CAMINHO, f) : f) * percurso;
    return { opacity: relogio ? amostrar(APARECE, f) : 1, transform: [{ translateX: volta ? -x : x }] };
  });
  return (
    <Animated.View
      style={[
        estilos.cartao,
        { width: largura },
        volta
          ? { right: 0, bottom: 3, backgroundColor: claro ? '#FFFFFF' : '#2A2A2A', borderColor: claro ? visual.cores.secundario : visual.cores.texto }
          : { left: 0, top: 3, backgroundColor: 'rgba(225,29,42,0.18)', borderColor: COR.marca },
        animado,
      ]}
    />
  );
}

const estilos = StyleSheet.create({
  raiz: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 32, paddingHorizontal: 16 },
  cena: { flexDirection: 'row', alignItems: 'center' },
  marca: { transformOrigin: 'top left' },
  cartao: { position: 'absolute', height: 16, borderRadius: 4, borderLeftWidth: 4 },
  linha: { position: 'absolute', left: 0, right: 0, top: 25, height: 2 },
  // A altura reservada evita o desenho pular quando o texto entra.
  textos: { minHeight: 64, gap: 6 },
  centrado: { textAlign: 'center' },
});
