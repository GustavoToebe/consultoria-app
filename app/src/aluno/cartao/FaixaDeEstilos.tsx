import { Check } from 'lucide-react-native';
import { useEffect, useRef } from 'react';
import { Image, Pressable, type ScrollView, StyleSheet, View } from 'react-native';
import Svg, { Circle, Rect } from 'react-native-svg';

import { coresDoFundo } from '../../dominio/cartaoDoTreino';
import { ESTILOS_DO_CARTAO, type EstiloComArte, type EstiloDoCartao } from '../../dominio/estilosDoCartao';
import { useTema } from '../../tema/TemaProvider';
import { espaco, fontes, RAIO_CONTROLE } from '../../tema/tokens';
import { FaixaRolavel, FOLGA_DA_FAIXA } from '../../ui/FaixaRolavel';
import { sobre } from '../../ui/sobre';
import { Texto } from '../../ui/Texto';

/** Miniaturas prontas (~5 KB cada): a arte de verdade só é baixada quando o estilo é escolhido. */
const MINIATURAS: Record<EstiloComArte, number> = {
  'neon-retro': require('../../../assets/estilos/miniaturas/neon-retro.webp') as number,
  'fofo-sombrio': require('../../../assets/estilos/miniaturas/fofo-sombrio.webp') as number,
  acido: require('../../../assets/estilos/miniaturas/acido.webp') as number,
  cibersigilismo: require('../../../assets/estilos/miniaturas/cibersigilismo.webp') as number,
  'neo-tribal': require('../../../assets/estilos/miniaturas/neo-tribal.webp') as number,
  'death-metal': require('../../../assets/estilos/miniaturas/death-metal.webp') as number,
};

const [LARGURA, ALTURA] = [72, 128];
/** "Cibersigilismo", o nome mais comprido, numa linha. */
const LARGURA_DO_ITEM = 104;
const VAO = espaco(1);

/** O Padrão muda com a marca da consultoria: desenhado aqui, na cor dela. */
function MiniaturaDoPadrao({ corPrimaria }: { corPrimaria: string | null }) {
  const { fundo, texto } = coresDoFundo('marca', corPrimaria);
  return (
    <Svg width={LARGURA} height={ALTURA} viewBox="0 0 72 128" aria-hidden>
      <Rect width={72} height={128} fill={fundo} />
      <Rect x={7} y={8} width={9} height={9} rx={2.5} fill="#FFFFFF" />
      <Rect x={19} y={11} width={24} height={3} rx={1.5} fill={texto} />
      <Rect x={7} y={52} width={46} height={9} rx={2} fill={texto} />
      <Rect x={7} y={65} width={34} height={3} rx={1.5} fill={texto} fillOpacity={0.75} />
      {[7, 29, 51].map((x) => <Rect key={x} x={x} y={98} width={14} height={5} rx={1.5} fill={texto} />)}
      <Circle cx={9} cy={117} r={2} fill={texto} />
    </Svg>
  );
}

/** Os estilos da imagem em miniaturas que correm para o lado. Estilo novo na lista de `estilosDoCartao` aparece aqui sozinho. */
export function FaixaDeEstilos({ atual, aoMudar, corPrimaria }: { atual: EstiloDoCartao; aoMudar: (e: EstiloDoCartao) => void; corPrimaria: string | null }) {
  const { cores } = useTema();
  const faixa = useRef<ScrollView>(null);
  const tocou = useRef(false);
  // O estilo lembrado pode estar fora da vista ao abrir; depois do toque, a faixa não anda sob o dedo.
  useEffect(() => {
    if (tocou.current) return;
    const i = ESTILOS_DO_CARTAO.findIndex((e) => e.id === atual);
    faixa.current?.scrollTo({ x: Math.max(0, i * (LARGURA_DO_ITEM + VAO) - FOLGA_DA_FAIXA - VAO), animated: false });
  }, [atual]);
  return (
    <View role="radiogroup" aria-label="Estilo" style={estilos.grupo}>
      <Texto variante="rotulo" cor={cores.texto}>Estilo</Texto>
      <FaixaRolavel ref={faixa} fundo={cores.superficie} contentContainerStyle={estilos.faixa}>
        {ESTILOS_DO_CARTAO.map(({ id, rotulo }) => {
          const escolhido = id === atual;
          return (
            <Pressable key={id} accessibilityRole="radio" accessibilityState={{ checked: escolhido }} aria-checked={escolhido} accessibilityLabel={rotulo} onPress={() => { tocou.current = true; aoMudar(id); }}
              style={(e) => [estilos.item, {
                backgroundColor: escolhido ? cores.sobre : sobre(e) ? cores.superficie2 : cores.superficie,
                borderColor: escolhido ? cores.bordaCampo : 'transparent',
              }]}>
              <View style={[estilos.amostra, { borderColor: cores.divisor }]}>
                {id === 'padrao' ? <MiniaturaDoPadrao corPrimaria={corPrimaria} /> : <Image source={MINIATURAS[id]} style={estilos.imagem} accessible={false} />}
              </View>
              <View style={estilos.nome}>
                {escolhido ? <Check size={14} color={cores.texto} strokeWidth={3} aria-hidden /> : null}
                <Texto variante="pequeno" cor={cores.texto} numberOfLines={1} style={escolhido ? estilos.semi : null}>{rotulo}</Texto>
              </View>
            </Pressable>
          );
        })}
      </FaixaRolavel>
    </View>
  );
}

const estilos = StyleSheet.create({
  grupo: { gap: espaco(1) },
  faixa: { gap: VAO },
  item: { width: LARGURA_DO_ITEM, alignItems: 'center', gap: espaco(0.5), paddingVertical: espaco(1), borderWidth: 2, borderRadius: RAIO_CONTROLE },
  amostra: { width: LARGURA + 2, height: ALTURA + 2, borderWidth: 1, borderRadius: 6, overflow: 'hidden' },
  imagem: { width: LARGURA, height: ALTURA },
  nome: { flexDirection: 'row', alignItems: 'center', gap: 2, maxWidth: LARGURA_DO_ITEM - 8 },
  semi: { fontFamily: fontes.semi, flexShrink: 1 },
});
