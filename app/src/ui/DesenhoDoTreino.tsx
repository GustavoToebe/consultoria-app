import { StyleSheet, View } from 'react-native';

import type { Cardio } from '../api/tipos';
import { barrasDoCardio, VAO_DAS_BARRAS } from '../dominio/desenhoDoCardio';
import { useTema } from '../tema/TemaProvider';
import { coresDaFase } from './coresDaFase';
import { useFaixaDeLargura } from './useFaixaDeLargura';

/**
 * O desenho de um bloco de cardio: uma barra por fase, com a largura pelo tempo (`dominio/desenhoDoCardio`, as fases do timer).
 * Tiro e recuperação nas cores de `coresDaFase`; aquecimento, desaquecimento e contínuo neutros. Bloco sem tempo não desenha
 * nada. Decorativo para o leitor de tela: quem usa escreve a prescrição ao lado (`previaDoBloco`, `textoDoAquecimento`).
 * Ocupa a largura de quem o contém; na receita com vários blocos, um desenho por bloco.
 */
export function DesenhoDoTreino({ cardio }: { cardio: Cardio }) {
  const { cores, variante } = useTema();
  const { largura, aoMedir } = useFaixaDeLargura();
  const barras = barrasDoCardio(cardio, largura);
  if (!barras.length) return null;
  return (
    <View aria-hidden onLayout={aoMedir} testID="desenho-do-treino" style={estilos.faixa}>
      {/* Antes da medida só a altura fica reservada: as barras não aparecem agrupadas de um jeito e mudam no quadro seguinte. */}
      {largura > 0 ? barras.map((b, i) => (
        <View key={i} testID={`barra-${b.fase.toLowerCase()}`}
          style={[estilos.barra, { flexGrow: b.segundos, backgroundColor: coresDaFase(b.fase === 'CONTINUO' ? null : b.fase, cores, variante).contorno }]} />
      )) : null}
    </View>
  );
}

const estilos = StyleSheet.create({
  faixa: { alignSelf: 'stretch', flexDirection: 'row', gap: VAO_DAS_BARRAS, height: 12, borderRadius: 4, overflow: 'hidden' },
  barra: { flexBasis: 0, minWidth: 2 },
});
