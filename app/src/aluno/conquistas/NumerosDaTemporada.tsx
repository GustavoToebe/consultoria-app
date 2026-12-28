import { StyleSheet, View } from 'react-native';

import type { TemporadaDoHistorico } from '../../api/gamificacaoTipos';
import { numerosDaTemporada } from '../../dominio/gamificacao';
import { espaco, fontes } from '../../tema/tokens';
import { Texto } from '../../ui/Texto';

/** XP, semanas cumpridas, treinos e recordes de uma temporada, lado a lado: no resumo dela e na tela do fim. */
export function NumerosDaTemporada({ temporada }: { temporada: TemporadaDoHistorico }) {
  return (
    <View role="list" aria-label="Números da temporada" style={estilos.numeros}>
      {numerosDaTemporada(temporada).map((n) => (
        <View key={n.rotulo} role="listitem" style={estilos.numero}>
          <Texto numerico style={estilos.valor}>{n.valor}</Texto>
          <Texto variante="pequeno" style={estilos.rotulo}>{n.rotulo}</Texto>
        </View>
      ))}
    </View>
  );
}

const estilos = StyleSheet.create({
  numeros: { flexDirection: 'row', alignSelf: 'stretch', justifyContent: 'center', gap: espaco(1) },
  numero: { flex: 1, minWidth: 0, maxWidth: 120, alignItems: 'center' },
  valor: { fontFamily: fontes.semi, fontSize: 24, lineHeight: 30 },
  rotulo: { textAlign: 'center' },
});
