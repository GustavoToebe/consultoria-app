import { StyleSheet, View } from 'react-native';

import type { Serie } from '../api/tipos';
import { useTema } from '../tema/TemaProvider';
import { espaco, RAIO_CONTROLE } from '../tema/tokens';
import { tipografiaDaCarga } from '../ui/tipografia';
import { Texto } from '../ui/Texto';
import { CartaoDaSerie } from './CartaoDaSerie';
import { SeloDoTipo } from './PartesDaSerie';
import { SeloComExplicacao } from './SeloComExplicacao';
import type { SeloDaSerie } from './serieDoAluno';

/**
 * Serie so guia (feeder/aquecimento sem registro): linha compacta de leitura, sem campos, sem check e sem chevron. A esquerda
 * "Serie N · [tipo]", a direita o peso calculado e as repeticoes ("~42 kg × 3 reps"), recalculado ao vivo com a carga do dia.
 */
export function LinhaSomenteGuia({ serie, numero, tipo, peso, reps, origem, esperaCarga }: { serie: Pick<Serie, 'uid'>; numero: number; tipo: SeloDaSerie | null; peso: string | null; reps: string; origem: string | null; esperaCarga: boolean }) {
  const { cores } = useTema();
  return (
    <CartaoDaSerie testID={`serie-${serie.uid}`} corDoTipo={tipo?.cor ?? null} feita={false} ativa={false} compacto>
      <View style={estilos.linha}>
        <View style={estilos.titulo}>
          <Texto variante="bloco" nivel={3}>{`Série ${numero}`}</Texto>
          {tipo ? <SeloDoTipo tipo={tipo} /> : null}
        </View>
        <View style={estilos.valores}>
          {peso || esperaCarga ? <Texto cor={cores.texto} style={estilos.previa}>{peso ?? '—'}</Texto> : null}
          {peso ? <SeloComExplicacao nome="Sugerido" explicacao={origem} rotuloAcessivel={`Origem da carga sugerida da série ${numero}`} /> : null}
          <Texto numerico variante="pequeno">{reps}</Texto>
        </View>
      </View>
      {!peso && esperaCarga ? <Texto variante="pequeno">Preencha a carga de trabalho</Texto> : null}
    </CartaoDaSerie>
  );
}

const estilos = StyleSheet.create({
  linha: { minHeight: 44, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', columnGap: espaco(1), rowGap: espaco(0.25), borderRadius: RAIO_CONTROLE },
  titulo: { flexShrink: 1, flexDirection: 'row', alignItems: 'center', gap: espaco(0.75) },
  valores: { marginLeft: 'auto', flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: espaco(1) },
  previa: { ...tipografiaDaCarga, textAlign: 'right' },
});
