import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { useTema } from '../tema/TemaProvider';
import { espaco, fontes, RAIO_CONTROLE } from '../tema/tokens';
import { Texto } from './Texto';

/**
 * "Usar hoje", "Ontem" dentro do campo de data (`CampoData acaoExtra`), à esquerda do calendário: pílula pequena, o alvo de toque é
 * a altura toda do campo. `rotuloAcessivel` diz de qual campo é.
 */
export function AtalhoDeData({ rotulo, rotuloAcessivel, aoTocar }: { rotulo: string; rotuloAcessivel: string; aoTocar: () => void }) {
  const { cores } = useTema();
  const [emCima, setEmCima] = useState(false);
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={rotuloAcessivel} onPress={aoTocar}
      onHoverIn={() => setEmCima(true)} onHoverOut={() => setEmCima(false)} style={estilos.alvo}>
      <View style={[estilos.pilula, { backgroundColor: emCima ? cores.sobre : cores.superficie2, borderColor: cores.bordaCampo }]}>
        <Texto style={[estilos.texto, { color: cores.texto }]}>{rotulo}</Texto>
      </View>
    </Pressable>
  );
}

const estilos = StyleSheet.create({
  alvo: { height: '100%', justifyContent: 'center', paddingLeft: espaco(0.5) },
  pilula: { borderWidth: 1, borderRadius: RAIO_CONTROLE, paddingHorizontal: espaco(0.75), paddingVertical: 2 },
  texto: { fontFamily: fontes.semi, fontSize: 13 },
});
