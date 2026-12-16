import { StyleSheet, View } from 'react-native';

import type { Serie } from '../api/tipos';
import { useTema } from '../tema/TemaProvider';
import { espaco, fontes, RAIO_CONTROLE } from '../tema/tokens';
import { Texto } from '../ui/Texto';
import { CartaoDaSerie } from './CartaoDaSerie';
import { SeloDoTipo } from './PartesDaSerie';
import type { SeloDaSerie } from './serieDoAluno';

/**
 * Serie so guia (feeder/aquecimento sem registro): linha compacta de leitura, sem campos, sem check e sem chevron. A esquerda
 * "Serie N · [tipo]", a direita o peso calculado e as repeticoes ("~42 kg × 3 reps"), recalculado ao vivo com a carga do dia.
 */
export function LinhaSomenteGuia({ serie, numero, tipo, previa }: { serie: Pick<Serie, 'uid'>; numero: number; tipo: SeloDaSerie | null; previa: string }) {
  const { cores } = useTema();
  return (
    <CartaoDaSerie testID={`serie-${serie.uid}`} corDoTipo={tipo?.cor ?? null} feita={false} ativa={false} compacto>
      <View style={estilos.linha} accessible accessibilityLabel={`Série ${numero}${tipo ? `, ${tipo.nome}` : ''}, guia${previa ? `: ${previa.replace(/~/g, 'cerca de ')}` : ''}`}>
        <View style={estilos.titulo} aria-hidden>
          <Texto variante="bloco" nivel={3}>{`Série ${numero}`}</Texto>
          {tipo ? <SeloDoTipo tipo={tipo} /> : null}
        </View>
        {previa ? <Texto numerico variante="pequeno" cor={cores.texto} style={estilos.previa} aria-hidden>{previa}</Texto> : null}
      </View>
    </CartaoDaSerie>
  );
}

const estilos = StyleSheet.create({
  linha: { minHeight: 44, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', columnGap: espaco(1), rowGap: espaco(0.25), borderRadius: RAIO_CONTROLE },
  titulo: { flexShrink: 1, flexDirection: 'row', alignItems: 'center', gap: espaco(0.75) },
  previa: { flexShrink: 1, marginLeft: 'auto', fontFamily: fontes.semi, textAlign: 'right' },
});
