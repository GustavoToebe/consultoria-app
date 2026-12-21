import { ChevronDown } from 'lucide-react-native';
import { Pressable, StyleSheet, View } from 'react-native';

import { useTema } from '../tema/TemaProvider';
import { ALVO_TOQUE, espaco, fontes, RAIO_CONTROLE } from '../tema/tokens';
import { sobre } from '../ui/sobre';
import { Texto } from '../ui/Texto';
import { SeloDoTipo } from './PartesDaSerie';
import type { SeloDaSerie } from './serieDoAluno';

/**
 * A série pendente e fora de foco na sanfona da tela do exercício (irmã da linha fechada da `TabelaDeBlocos`): à esquerda
 * "Série 5 · [Working set]", à direita a prévia enxuta ("~80 kg · 3 a 6 reps · falha") e o chevron. A linha toda é um botão
 * (`aria-expanded` falso) que passa o foco da sanfona para esta série, então dá para registrar fora de ordem. Vai dentro de
 * um `CartaoDaSerie compacto`, que dá a cor, a faixa e o raio de 12.
 */
export function LinhaFechadaDaSerie({ titulo, tipo, previa, aoAbrir }: {
  /** "Série 5" ou "Bloco 2". */
  titulo: string;
  tipo: SeloDaSerie | null;
  /** A prévia à direita; vazia = só o chevron. */
  previa: string;
  aoAbrir: () => void;
}) {
  const { cores } = useTema();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${titulo}${tipo ? `, ${tipo.nome}` : ''}${previa ? `, ${previa.replace(/~/g, 'cerca de ')}` : ''}, abrir para registrar`}
      aria-expanded={false}
      accessibilityState={{ expanded: false }}
      onPress={aoAbrir}
      style={(estado) => [estilos.linha, { backgroundColor: sobre(estado) ? cores.sobre : 'transparent' }]}>
      <View style={estilos.titulo} aria-hidden>
        <Texto variante="bloco" nivel={3}>{titulo}</Texto>
        {tipo ? <SeloDoTipo tipo={tipo} /> : null}
      </View>
      <View style={estilos.direita} aria-hidden>
        {previa ? <Texto numerico variante="pequeno" cor={cores.texto} style={estilos.previa}>{previa}</Texto> : null}
        <ChevronDown size={18} color={cores.textoSuave} />
      </View>
    </Pressable>
  );
}

const estilos = StyleSheet.create({
  linha: { minHeight: ALVO_TOQUE, flexDirection: 'row', alignItems: 'center', alignContent: 'center', justifyContent: 'space-between', flexWrap: 'wrap', columnGap: espaco(1), rowGap: espaco(0.25), borderRadius: RAIO_CONTROLE },
  titulo: { flexShrink: 1, flexDirection: 'row', alignItems: 'center', gap: espaco(0.75) },
  direita: { flexShrink: 1, marginLeft: 'auto', flexDirection: 'row', alignItems: 'center', gap: espaco(0.5) },
  previa: { flexShrink: 1, fontFamily: fontes.semi, textAlign: 'right' },
});
