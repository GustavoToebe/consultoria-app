import { StyleSheet, useWindowDimensions, View } from 'react-native';
import Animated, { useAnimatedStyle, type SharedValue } from 'react-native-reanimated';

import type { FaceDaPatente, TemposDaPatente } from '../../../dominio/comemoracaoDaPatente';
import { macia, parte, saindo } from '../../../dominio/desenhoDaPatente';
import { useTema } from '../../../tema/TemaProvider';
import { BRANCO_DA_LUZ, CLARO_DA_PATENTE, espaco, fontes, LUZ_DA_PATENTE, misturar } from '../../../tema/tokens';
import { Texto } from '../../../ui/Texto';

export const LARGURA_DA_BARRA = 250;
const FONTE_DO_NOME = 52;
/** De onde a barra sai antes de completar, como na prévia. */
const BARRA_ANTES = 0.86;

/** O que a cena conta, em palavras: o nome antigo sai, o novo entra grande, a barra completa e recomeça e diz quanto falta. Sem `fracao`, sem barra. */
export function TextosDaSubida({ cena, tempos, de, para, nomeAntigo, textos, fracao }: {
  cena: SharedValue<number>; tempos: TemposDaPatente; de: FaceDaPatente; para: FaceDaPatente; nomeAntigo: string;
  textos: { antes: string; nome: string; falta: string }; fracao: number | null;
}) {
  const { cores } = useTema();
  const { width } = useWindowDimensions();
  const { enche, estoura, nome: [nomeEm, nomeFim], recomeca } = tempos;
  const antigo = useAnimatedStyle(() => ({ opacity: 1 - parte(cena.get(), estoura - 0.35, 0.3) }));
  const linha = useAnimatedStyle(() => {
    const a = parte(cena.get(), nomeEm - 0.1, 0.3);
    return { opacity: a, transform: [{ translateY: (1 - saindo(a)) * 14 }] };
  });
  const nome = useAnimatedStyle(() => {
    const q = parte(cena.get(), nomeEm, nomeFim - nomeEm);
    return { opacity: Math.min(1, q * 2), transform: [{ scale: 1 + 1.1 * (1 - saindo(q)) }] };
  });
  const barra = useAnimatedStyle(() => ({ opacity: cena.get() < estoura ? 1 : parte(cena.get(), recomeca[0] - 0.1, 0.25) }));
  // A barra anda escorregando dentro do trilho: a ponta continua redonda e só o transform muda.
  const cheio = useAnimatedStyle(() => {
    const t = cena.get();
    const f = t < estoura ? BARRA_ANTES + (1 - BARRA_ANTES) * macia(parte(t, enche[0], enche[1] - enche[0])) : (fracao ?? 0) * saindo(parte(t, recomeca[0], recomeca[1] - recomeca[0]));
    return { transform: [{ translateX: (f - 1) * LARGURA_DA_BARRA }] };
  });
  const branca = useAnimatedStyle(() => ({ opacity: cena.get() < estoura ? parte(cena.get(), enche[1] * 0.68, enche[1] * 0.4) : 0 }));
  const antiga = useAnimatedStyle(() => ({ opacity: cena.get() < estoura ? 1 : 0 }));
  const falta = useAnimatedStyle(() => ({ opacity: parte(cena.get(), recomeca[0] + 0.1, 0.3) }));
  // O nome mais comprido ("Diamante III") cabe numa linha em 360; com letra maior no aparelho, ele quebra em vez de cortar.
  const fonte = Math.min(FONTE_DO_NOME, (width - 2 * espaco(3)) / (textos.nome.length * 0.56));
  // Na prévia o nome vai do branco ao tom claro; aqui, o meio dos dois (texto com degradê não existe no aparelho).
  const luz = LUZ_DA_PATENTE[para.codigo];
  return (
    <View style={estilos.textos}>
      <Animated.View style={linha}><Texto style={estilos.antes}>{textos.antes}</Texto></Animated.View>
      <View style={estilos.nomes}>
        <Animated.View style={nome}>
          <Texto nivel={2} style={[estilos.nome, { fontSize: fonte, lineHeight: fonte * 1.15, color: misturar(BRANCO_DA_LUZ, CLARO_DA_PATENTE[para.codigo], 0.5), textShadowColor: luz }]}>{textos.nome}</Texto>
        </Animated.View>
        <Animated.View aria-hidden importantForAccessibility="no-hide-descendants" style={[StyleSheet.absoluteFill, estilos.antigo, antigo]}>
          <Texto style={estilos.nomeAntigo}>{nomeAntigo}</Texto>
        </Animated.View>
      </View>
      {fracao === null ? null : (
        <Animated.View aria-hidden importantForAccessibility="no-hide-descendants" style={[estilos.trilho, { backgroundColor: cores.divisor }, barra]}>
          <Animated.View style={[estilos.cheio, { backgroundColor: luz }, cheio]}>
            <Animated.View style={[estilos.cheio, { backgroundColor: LUZ_DA_PATENTE[de.codigo] }, antiga]} />
            <Animated.View style={[estilos.cheio, { backgroundColor: BRANCO_DA_LUZ }, branca]} />
          </Animated.View>
        </Animated.View>
      )}
      <Animated.View style={falta}><Texto variante="suave" style={estilos.falta}>{textos.falta}</Texto></Animated.View>
    </View>
  );
}

const estilos = StyleSheet.create({
  textos: { alignItems: 'center', alignSelf: 'stretch' },
  antes: { fontSize: 18, lineHeight: 24, textAlign: 'center' },
  nomes: { alignSelf: 'stretch', alignItems: 'center' },
  nome: { fontFamily: fontes.negrito, letterSpacing: -1.6, textAlign: 'center', textShadowRadius: 26, textShadowOffset: { width: 0, height: 0 } },
  antigo: { alignItems: 'center', justifyContent: 'center' },
  nomeAntigo: { fontFamily: fontes.semi, fontSize: 30, lineHeight: 36, textAlign: 'center' },
  trilho: { width: LARGURA_DA_BARRA, maxWidth: '100%', height: 8, borderRadius: 4, overflow: 'hidden', marginTop: espaco(2.5) },
  cheio: { position: 'absolute', left: 0, top: 0, width: LARGURA_DA_BARRA, height: 8, borderRadius: 4 },
  falta: { fontSize: 15, lineHeight: 20, textAlign: 'center', marginTop: espaco(1.5) },
});
