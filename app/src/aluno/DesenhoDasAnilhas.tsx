import { StyleSheet, View } from 'react-native';

import type { AnilhaNoSuporte, SuporteDeAnilhas } from '../dominio/aparelho';
import { numeroParaTela } from '../dominio/formatos';
import { useTema } from '../tema/TemaProvider';
import { espaco, fontes } from '../tema/tokens';
import { Texto } from '../ui/Texto';

/** Cabem por lado em 320 px; com mais, a última peça diz quantas faltam ("+3"). */
const PECAS_POR_LADO = 4;

const juntas = (lado: readonly SuporteDeAnilhas[]): AnilhaNoSuporte[] => lado.flatMap((s) => s.anilhas);
const emTexto = (lado: readonly SuporteDeAnilhas[]) => juntas(lado).map((a) => `${a.quantidade} × ${numeroParaTela(a.kg)} kg`).join(', ') || 'sem anilhas';
const altura = (kg: number) => (kg >= 20 ? 72 : kg >= 10 ? 60 : kg >= 5 ? 46 : 36);

/** A barra vista de frente com as anilhas de cada lado, em cores neutras; o leitor de tela ouve a lista por extenso. */
export function DesenhoDasAnilhas({ esquerdo, direito }: { esquerdo: readonly SuporteDeAnilhas[]; direito: readonly SuporteDeAnilhas[] }) {
  const { cores } = useTema();
  const [e, d] = [emTexto(esquerdo), emTexto(direito)];
  // De dentro para fora: a mais pesada encosta no centro.
  const lado = (suportes: readonly SuporteDeAnilhas[], nome: 'esquerdo' | 'direito') => {
    const todas = juntas(suportes).sort((a, b) => b.kg - a.kg).flatMap((a) => Array.from({ length: a.quantidade }, () => a.kg));
    const cabem = todas.length > PECAS_POR_LADO ? todas.slice(0, PECAS_POR_LADO - 1) : todas;
    const resto = todas.length - cabem.length;
    return (
      <View style={[estilos.lado, nome === 'esquerdo' && estilos.esquerdo]}>
        <View style={[estilos.trava, { backgroundColor: cores.textoSuave }]} />
        {cabem.map((kg, i) => (
          <View key={i} style={[estilos.anilha, { height: altura(kg), backgroundColor: cores.superficie3, borderColor: cores.bordaCampo }]}>
            <Texto numerico maxFontSizeMultiplier={1} numberOfLines={1} style={estilos.numero}>{numeroParaTela(kg)}</Texto>
          </View>
        ))}
        {resto ? <Texto numerico maxFontSizeMultiplier={1} style={[estilos.numero, estilos.resto, { backgroundColor: cores.superficie }]}>+{resto}</Texto> : null}
      </View>
    );
  };
  return (
    <View role="img" accessible accessibilityLabel={e === d ? `Anilhas de cada lado: ${e}` : `Lado esquerdo: ${e}. Lado direito: ${d}`} style={estilos.desenho}>
      <View style={[estilos.barra, { backgroundColor: cores.bordaCampo }]} />
      {lado(esquerdo, 'esquerdo')}
      <View style={estilos.centro} />
      {lado(direito, 'direito')}
    </View>
  );
}

const estilos = StyleSheet.create({
  desenho: { height: 76, width: '100%', maxWidth: 360, alignSelf: 'center', flexDirection: 'row', alignItems: 'center' },
  barra: { position: 'absolute', left: 0, right: 0, height: 5, borderRadius: 3 },
  lado: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 2 },
  esquerdo: { flexDirection: 'row-reverse' },
  centro: { width: '20%' },
  trava: { width: 4, height: 14, borderRadius: 2 },
  anilha: { width: 23, borderWidth: 1, borderRadius: 4, alignItems: 'center', justifyContent: 'center' },
  numero: { fontFamily: fontes.semi, fontSize: 10, lineHeight: 14, letterSpacing: -0.3 },
  resto: { paddingHorizontal: espaco(0.25) },
});
