import { ActivityIndicator, StyleSheet, View } from 'react-native';

import { useTema } from '../../tema/TemaProvider';
import { espaco } from '../../tema/tokens';
import { Texto } from '../../ui/Texto';

/** O lugar de uma página que o Over ainda vai escrever; com `texto`, é a que ele está escrevendo agora. */
export function LugarDaPagina({ largura, altura, texto }: { largura: number; altura: number; texto?: string }) {
  const { cores } = useTema();
  return (
    <View style={[estilos.lugar, { width: largura, height: altura, backgroundColor: cores.superficie, borderColor: cores.bordaCampo }]}>
      {texto ? (
        <>
          <ActivityIndicator color={cores.textoSuave} />
          <Texto variante="suave" style={estilos.texto}>{texto}</Texto>
        </>
      ) : null}
    </View>
  );
}

const estilos = StyleSheet.create({
  lugar: { borderWidth: 1, borderStyle: 'dashed', alignItems: 'center', justifyContent: 'center', gap: espaco(1), padding: espaco(1) },
  texto: { textAlign: 'center' },
});
