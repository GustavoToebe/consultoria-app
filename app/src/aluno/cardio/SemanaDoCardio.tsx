import { StyleSheet, View } from 'react-native';

import { tempoCurto } from '../../dominio/cardio';
import { plural } from '../../dominio/formatos';
import type { SemanaDoCardio as Semana } from '../../dominio/evolucaoDoCardio';
import { useTema } from '../../tema/TemaProvider';
import { espaco, fontes } from '../../tema/tokens';
import { Texto } from '../../ui/Texto';

const LETRAS = ['seg', 'ter', 'qua', 'qui', 'sex', 'sáb', 'dom'];
const NOMES = ['segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado', 'domingo'];
const ALTURA_DAS_BARRAS = 56;

/** "Esta semana": quantos, os minutos somados e a distância. Tipos diferentes nunca somam distância: uma linha por tipo. */
export function NumerosDaSemana({ semana }: { semana: Semana }) {
  return (
    <View style={estilos.blocos}>
      <View style={estilos.linha}>
        <Texto nivel={2} style={estilos.nome}>Esta semana</Texto>
        <Texto variante="suave" numerico>{semana.quantos}</Texto>
      </View>
      <View style={estilos.numeros}>
        <Texto numerico style={estilos.numero}>{semana.minutos} min</Texto>
        {semana.distancia ? <Texto numerico style={estilos.numero}>{semana.distancia}</Texto> : null}
      </View>
      {semana.porTipo.map((t) => <Texto key={t.tipo} variante="suave" numerico>{t.texto}</Texto>)}
    </View>
  );
}

/** Os minutos de cada dia, de segunda a domingo. O valor está escrito em cima da barra; o leitor de tela ouve a frase inteira. */
export function BarrasDaSemana({ semana }: { semana: Semana }) {
  const { cores } = useTema();
  const maior = Math.max(...semana.dias.map((d) => d.minutos), 1);
  const frase = semana.dias.flatMap((d, i) => (d.minutos ? [`${NOMES[i]} ${plural(d.minutos, 'minuto', 'minutos')}`] : [])).join(', ');
  return (
    <View role="img" accessibilityLabel={`Minutos por dia: ${frase || tempoCurto(0)}`} style={estilos.barras}>
      {semana.dias.map((d, i) => (
        <View key={d.data} style={estilos.dia}>
          <Texto variante="pequeno" numerico cor={cores.texto}>{d.minutos ? String(d.minutos) : ' '}</Texto>
          <View style={[estilos.barra, d.minutos ? { height: Math.max(8, (d.minutos / maior) * ALTURA_DAS_BARRAS), backgroundColor: cores.informacao } : { height: 4, backgroundColor: cores.superficie3 }]} />
          <Texto variante="pequeno">{LETRAS[i]}</Texto>
        </View>
      ))}
    </View>
  );
}

const estilos = StyleSheet.create({
  blocos: { gap: espaco(0.5) },
  linha: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: espaco(1) },
  nome: { fontFamily: fontes.semi, flexShrink: 1 },
  numeros: { flexDirection: 'row', flexWrap: 'wrap', columnGap: espaco(3) },
  numero: { fontFamily: fontes.semi, fontSize: 24, lineHeight: 32 },
  barras: { flexDirection: 'row', alignItems: 'flex-end', gap: espaco(0.5), minHeight: ALTURA_DAS_BARRAS + 40 },
  dia: { flex: 1, minWidth: 0, alignItems: 'center', gap: espaco(0.5) },
  barra: { width: '56%', maxWidth: 40, borderRadius: 6 },
});
