import { Pressable, StyleSheet, View } from 'react-native';

import { useTema } from '../../tema/TemaProvider';
import { ALVO_TOQUE, RAIO_CONTROLE } from '../../tema/tokens';
import { sobre } from '../../ui/sobre';
import { useAgente, useIdentidadeDoAgente } from './agente';
import { AvatarDoAgente } from './AvatarDoAgente';

/** O gatilho do assistente ao lado do sino, no topo de toda tela do treinador (a moldura do sino). Sem o recurso, nada. */
export function BotaoDoAgente() {
  return useAgente() ? <Gatilho /> : null;
}

function Gatilho() {
  const agente = useAgente()!;
  const identidade = useIdentidadeDoAgente();
  const { cores } = useTema();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`Assistente ${identidade.nome}`} aria-expanded={agente.aberto}
      onPress={agente.aberto ? agente.fechar : agente.abrir} style={estilos.alvo}>
      {(estado) => (
        <View style={[estilos.moldura, { borderColor: cores.bordaCampo, backgroundColor: sobre(estado) || agente.aberto ? cores.sobreNaFaixa : cores.superficie }]}>
          <AvatarDoAgente identidade={identidade} tamanho={26} trabalhando={agente.enviando !== null} />
        </View>
      )}
    </Pressable>
  );
}

const estilos = StyleSheet.create({
  alvo: { width: ALVO_TOQUE, height: ALVO_TOQUE, alignItems: 'center', justifyContent: 'center' },
  moldura: { width: 40, height: 40, borderRadius: RAIO_CONTROLE, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
});
