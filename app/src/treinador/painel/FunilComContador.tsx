import { Funnel } from 'lucide-react-native';
import { StyleSheet, View } from 'react-native';

import { useTema } from '../../tema/TemaProvider';
import { IconeBotao } from '../../ui/IconeBotao';
import { Texto } from '../../ui/Texto';

/** O funil da faixa de um bloco do Início: com dica e, quando há filtro valendo, a moldura e o número deles. */
export function FunilComContador({ rotulo, dica, ativos, aoTocar }: { rotulo: string; dica: string; ativos: number; aoTocar: () => void }) {
  const { cores } = useTema();
  return (
    <View>
      <IconeBotao Icone={Funnel} rotulo={rotulo} dica={dica} moldura={ativos > 0} aoTocar={aoTocar} />
      {ativos ? (
        <View aria-hidden importantForAccessibility="no-hide-descendants" pointerEvents="none" style={[estilos.contador, { backgroundColor: cores.texto }]}>
          <Texto variante="pequeno" numerico cor={cores.superficie} style={estilos.numero}>{ativos}</Texto>
        </View>
      ) : null}
    </View>
  );
}

const estilos = StyleSheet.create({
  contador: { position: 'absolute', top: -2, right: -2, minWidth: 18, height: 18, borderRadius: 9, paddingHorizontal: 4, alignItems: 'center', justifyContent: 'center' },
  numero: { fontSize: 12, lineHeight: 16 },
});
