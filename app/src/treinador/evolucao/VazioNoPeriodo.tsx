import { StyleSheet, View } from 'react-native';

import { espaco } from '../../tema/tokens';
import { Botao } from '../../ui/Botao';
import { Texto } from '../../ui/Texto';

/** O cartão tem dado, mas não neste período: a frase e o atalho para "Tudo" numa linha só. */
export function VazioNoPeriodo({ texto, aoVerTudo }: { texto: string; aoVerTudo?: () => void }) {
  return (
    <View style={estilos.linha}>
      <Texto variante="suave">{texto}</Texto>
      {aoVerTudo ? <Botao rotulo="Ver tudo" tipo="secundario" tamanho="pequeno" aoTocar={aoVerTudo} /> : null}
    </View>
  );
}

const estilos = StyleSheet.create({
  linha: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: espaco(1.5), rowGap: espaco(0.5) },
});
