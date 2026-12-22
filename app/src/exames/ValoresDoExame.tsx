import { StyleSheet, View } from 'react-native';

import type { Exame } from '../api/exames';
import { avisoDaFaixa, textoDaFaixa, textoDoResultado, tituloDoExame } from '../dominio/exames';
import { espaco } from '../tema/tokens';
import { Divisor } from '../ui/Divisor';
import { Selo } from '../ui/Selo';
import { Texto } from '../ui/Texto';

/** Os valores como o laudo traz (a referência e o "Fora da faixa no laudo" só quando o laudo os trouxe), só leitura. */
export function ValoresDoExame({ exame }: { exame: Exame }) {
  return (
    <View role="list" aria-label={`Valores do exame de ${tituloDoExame(exame)}`}>
      {exame.marcadores.map((m, i) => (
        <View key={m.id} role="listitem">
          {i > 0 ? <Divisor /> : null}
          <View style={estilos.marcador}>
            <View style={estilos.nome}>
              <Texto variante="corpo">{m.nome}</Texto>
              {textoDaFaixa(m) ? <Texto variante="pequeno">{textoDaFaixa(m)}</Texto> : null}
            </View>
            <View style={estilos.valor}>
              <Texto variante="subtitulo" numerico>{textoDoResultado(m)}</Texto>
              {avisoDaFaixa(m) ? <Selo texto={avisoDaFaixa(m) as string} tipo="atencao" /> : null}
            </View>
          </View>
        </View>
      ))}
    </View>
  );
}

const estilos = StyleSheet.create({
  marcador: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', gap: espaco(2), paddingVertical: espaco(1) },
  nome: { flexShrink: 1, gap: espaco(0.25) },
  valor: { alignItems: 'flex-end', gap: espaco(0.5) },
});
