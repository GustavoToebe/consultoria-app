import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { cancelAnimation, Easing, useAnimatedStyle, useSharedValue, withRepeat, withTiming } from 'react-native-reanimated';
import Svg, { Circle } from 'react-native-svg';

import { useTema } from '../../tema/TemaProvider';
import { Chapeu, medidasDoChapeu, useFestaAgora } from '../../ui/EnfeitesDaFesta';
import { IconeDoProduto } from '../../ui/MarcaDoProduto';
import { useMovimentoReduzido } from '../../ui/useMovimentoReduzido';

/**
 * O rosto do assistente em todo lugar: o símbolo oficial do Overtraining (o do login), num disco com borda fina. É sempre o
 * do produto, mesmo com a consultoria tendo logo própria, e nenhuma cor do tema o pinta. Decorativo: o nome vai ao lado ou
 * no botão. No Natal e no Ano Novo ganha o gorro ou o chapéu, menos no tamanho das falas, que se repete na conversa.
 */
export function SimboloDoOver({ tamanho }: { tamanho: number }) {
  const { cores } = useTema();
  return (
    <View aria-hidden importantForAccessibility="no-hide-descendants" style={estilos.simbolo}>
      <View testID="simbolo-do-over" style={[estilos.disco, { width: tamanho, height: tamanho, borderRadius: tamanho / 2, borderColor: cores.bordaCampo }]}>
        <IconeDoProduto tamanho={tamanho} />
      </View>
      {tamanho >= MENOR_COM_CHAPEU ? <ChapeuDoOver tamanho={tamanho} /> : null}
    </View>
  );
}

const MENOR_COM_CHAPEU = 28;
/** No `IconeDoProduto` as barras ocupam 56% da largura e começam a 18,4% da altura; o chapéu sobra um pouco para os lados. */
const CHAPEU = { largura: 0.62, topoDasBarras: 0.184 } as const;

/** Fora do disco, que corta o que passa da borda: o chapéu senta nas barras e sobe além do círculo, sem mudar o tamanho de quem o contém. */
function ChapeuDoOver({ tamanho }: { tamanho: number }) {
  const { modo } = useTema();
  const festa = useFestaAgora();
  if (!festa) return null;
  const simbolo = tamanho * CHAPEU.largura;
  const { top, ...medidas } = medidasDoChapeu(simbolo);
  return (
    <View testID={`over-${festa}`} style={[estilos.chapeu, medidas, { left: (tamanho - simbolo) / 2, top: top + tamanho * CHAPEU.topoDasBarras }]}>
      <Chapeu festa={festa} modo={modo} simbolo={simbolo} />
    </View>
  );
}

/** Em volta do símbolo com a conversa fechada: o anel gira enquanto ele responde; o ponto diz que a resposta chegou. */
export function SinalDoOver({ tamanho, respondendo, novidade }: { tamanho: number; respondendo: boolean; novidade: boolean }) {
  const { cores } = useTema();
  if (respondendo) return <Anel tamanho={tamanho + 8} cor={cores.acao} />;
  if (!novidade) return null;
  const ponto = Math.max(10, Math.round(tamanho / 4));
  return <View testID="over-respondeu" style={[estilos.ponto, { width: ponto + 4, height: ponto + 4, borderRadius: ponto, backgroundColor: cores.acao, borderColor: cores.fundo }]} />;
}

function Anel({ tamanho, cor }: { tamanho: number; cor: string }) {
  const reduzido = useMovimentoReduzido();
  const giro = useSharedValue(0);
  useEffect(() => {
    if (reduzido) return undefined;
    giro.set(withRepeat(withTiming(360, { duration: 1100, easing: Easing.linear }), -1));
    return () => {
      cancelAnimation(giro);
      giro.set(0);
    };
  }, [reduzido, giro]);
  const estilo = useAnimatedStyle(() => ({ transform: [{ rotate: `${giro.get()}deg` }] }));
  const raio = tamanho / 2 - 1.5;
  const volta = 2 * Math.PI * raio;
  return (
    <Animated.View testID="over-respondendo" pointerEvents="none" style={[estilos.anel, { width: tamanho, height: tamanho }, estilo]}>
      <Svg width={tamanho} height={tamanho}>
        <Circle cx={tamanho / 2} cy={tamanho / 2} r={raio} stroke={cor} strokeWidth={3} strokeLinecap="round" fill="none" strokeDasharray={`${volta * 0.7} ${volta}`} />
      </Svg>
    </Animated.View>
  );
}

const estilos = StyleSheet.create({
  simbolo: { flexShrink: 0 },
  chapeu: { position: 'absolute', pointerEvents: 'none' },
  disco: { overflow: 'hidden', borderWidth: 1, alignItems: 'center', justifyContent: 'center', flexShrink: 0 },
  // Quatro pixels por fora do símbolo, sem mudar o tamanho de quem o contém.
  anel: { position: 'absolute', left: -4, top: -4 },
  ponto: { position: 'absolute', right: -2, bottom: -2, borderWidth: 2 },
});
