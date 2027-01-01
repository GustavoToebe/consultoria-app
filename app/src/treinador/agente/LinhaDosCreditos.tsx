import { CircleDollarSign } from 'lucide-react-native';
import { StyleSheet, View } from 'react-native';

import { useTema } from '../../tema/TemaProvider';
import { espaco, fontes } from '../../tema/tokens';
import { Texto } from '../../ui/Texto';

/** Os créditos em duas linhas, com a moeda: o que resta e quando renova, ou o previsto de um pedido e o que a consultoria tem. */
export function LinhaDosCreditos({ principal, detalhe }: { principal: string; detalhe?: string | null }) {
  const { cores } = useTema();
  return (
    <View testID="linha-dos-creditos" aria-live="polite" style={estilos.linha}>
      <CircleDollarSign size={20} color={cores.textoSuave} aria-hidden />
      <View style={estilos.textos}>
        <Texto style={estilos.principal}>{principal}</Texto>
        {detalhe ? <Texto variante="suave">{detalhe}</Texto> : null}
      </View>
    </View>
  );
}

const estilos = StyleSheet.create({
  linha: { flexDirection: 'row', alignItems: 'flex-start', gap: espaco(1.5), paddingHorizontal: espaco(0.25) },
  textos: { flex: 1, minWidth: 0 },
  principal: { fontFamily: fontes.semi },
});
