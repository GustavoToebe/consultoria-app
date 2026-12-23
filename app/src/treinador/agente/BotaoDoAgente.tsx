import { Pressable, StyleSheet, View } from 'react-native';

import { useTema } from '../../tema/TemaProvider';
import { ALVO_TOQUE, RAIO_CONTROLE } from '../../tema/tokens';
import { sobre } from '../../ui/sobre';
import { ID_DO_GATILHO, useAgente, useNomeDoGatilho } from './agente';
import { usePreferenciasDoBalao } from './preferenciasDoBalao';
import { SimboloDoOver, SinalDoOver } from './SimboloDoOver';

/** O assistente ao lado do sino, no topo de toda tela do treinador: só com o balão escondido (nunca os dois). Sem o recurso, nada. */
export function BotaoDoAgente() {
  const { preferencias } = usePreferenciasDoBalao();
  return useAgente() && preferencias && !preferencias.visivel ? <Gatilho /> : null;
}

function Gatilho() {
  const agente = useAgente()!;
  const nome = useNomeDoGatilho();
  const { cores } = useTema();
  return (
    <Pressable nativeID={ID_DO_GATILHO} accessibilityRole="button" accessibilityLabel={nome} aria-expanded={agente.aberto}
      onPress={agente.aberto ? agente.fechar : agente.abrir} style={estilos.alvo}>
      {(estado) => (
        <View style={[estilos.moldura, { borderColor: cores.bordaCampo, backgroundColor: sobre(estado) || agente.aberto ? cores.sobreNaFaixa : cores.superficie }]}>
          <View>
            <SimboloDoOver tamanho={28} />
            <SinalDoOver tamanho={28} respondendo={!agente.aberto && agente.enviando !== null} novidade={agente.novidade !== null} />
          </View>
        </View>
      )}
    </Pressable>
  );
}

const estilos = StyleSheet.create({
  alvo: { width: ALVO_TOQUE, height: ALVO_TOQUE, alignItems: 'center', justifyContent: 'center' },
  moldura: { width: 40, height: 40, borderRadius: RAIO_CONTROLE, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
});
