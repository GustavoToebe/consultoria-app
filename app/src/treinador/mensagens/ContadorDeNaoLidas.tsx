import { StyleSheet, View } from 'react-native';

import { contagemParaTela } from '../../dominio/notificacoes';
import { useTema } from '../../tema/TemaProvider';
import { fontes } from '../../tema/tokens';
import { Texto } from '../../ui/Texto';

/** O número de não lidas, neutro como o do sino. Decorativo: quem usa diz o mesmo no nome do controle. */
export function ContadorDeNaoLidas({ total, noCanto }: { total: number; noCanto?: boolean }) {
  const { cores } = useTema();
  const texto = contagemParaTela(total);
  if (!texto) return null;
  return (
    <View aria-hidden testID="nao-lidas" style={[estilos.contador, noCanto && estilos.noCanto, { backgroundColor: cores.superficie3, borderColor: cores.bordaCampo }]}>
      <Texto numerico style={[estilos.texto, { color: cores.texto }]}>{texto}</Texto>
    </View>
  );
}

const estilos = StyleSheet.create({
  contador: { minWidth: 20, height: 20, paddingHorizontal: 5, borderRadius: 10, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  noCanto: { position: 'absolute', top: -8, left: 10, minWidth: 18, height: 18, paddingHorizontal: 4 },
  texto: { fontFamily: fontes.semi, fontSize: 11, lineHeight: 14 },
});
