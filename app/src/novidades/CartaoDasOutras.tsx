import { ArrowRight } from 'lucide-react-native';
import { Pressable, StyleSheet, View } from 'react-native';

import { useTema } from '../tema/TemaProvider';
import { ALVO_TOQUE, espaco, fontes, RAIO_CONTROLE } from '../tema/tokens';
import { sobre } from '../ui/sobre';
import { Texto } from '../ui/Texto';
import { textoDasOutras } from './regras';

/**
 * O fim da janela de entrada: as não vistas que não são destaque, num cartão discreto (poço `superficie2`, contorno fino)
 * que leva à página já filtrada em "Só não vistas". A contagem à esquerda e "Ver todas →" à direita, que quebra para baixo
 * se não couber; o nome acessível é o texto visível (a seta é desenho).
 */
export function CartaoDasOutras({ quantas, aoTocar }: { quantas: number; aoTocar: () => void }) {
  const { cores } = useTema();
  const texto = textoDasOutras(quantas);
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`${texto} · Ver todas`} onPress={aoTocar}
      style={(estado) => [estilos.cartao, { backgroundColor: cores.superficie2, borderColor: sobre(estado) ? cores.bordaCampo : cores.borda }]}>
      <Texto numerico style={estilos.contagem}>{texto}</Texto>
      <View style={estilos.ver}>
        <Texto style={estilos.verTodas}>Ver todas</Texto>
        <ArrowRight size={16} color={cores.texto} strokeWidth={2} aria-hidden />
      </View>
    </Pressable>
  );
}

const estilos = StyleSheet.create({
  cartao: {
    flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', columnGap: espaco(2), rowGap: espaco(0.5),
    minHeight: ALVO_TOQUE, paddingHorizontal: espaco(2), paddingVertical: espaco(1.25), borderRadius: RAIO_CONTROLE, borderWidth: 1,
  },
  contagem: { flexShrink: 1 },
  ver: { flexDirection: 'row', alignItems: 'center', gap: espaco(0.5), marginLeft: 'auto' },
  verTodas: { fontFamily: fontes.semi },
});
