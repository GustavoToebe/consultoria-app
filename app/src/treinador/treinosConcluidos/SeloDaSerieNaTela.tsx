import { StyleSheet, View } from 'react-native';

import type { SeloDaSerie } from '../../dominio/prescritoDaAtualizacao';
import { useCorDaSerie } from '../../ui/CamadaDaSerie';
import { elementoDaWeb } from '../../ui/FaixaRolavel';
import { Selo } from '../../ui/Selo';
import { Texto } from '../../ui/Texto';

/**
 * Um grupo de séries: o selo curto na cor do tipo ("Working 2× 6–8 · 1 RIR" no PC, "WS 2× 6–8 · 1 RIR" no celular)
 * e o texto inteiro ("2x6 a 8 - Working set · 1 RIR") para o leitor de tela e, na web, na dica do mouse; o selo sai da
 * leitura para não ler "Aquec." e "WS". Usado nas séries feitas do registro aberto da lista de treinos concluídos (11/12).
 */
export function SeloDaSerieNaTela({ selo }: { selo: SeloDaSerie }) {
  const { categoria } = useCorDaSerie(selo.cor);
  const comDica = (no: View | null) => elementoDaWeb(no)?.setAttribute('title', selo.dica);
  return (
    <View testID="selo-da-serie">
      <View ref={comDica} aria-hidden>
        <Selo texto={selo.texto} categoria={categoria ?? undefined} pilula />
      </View>
      <Texto style={estilos.soParaLeitor}>{selo.dica}</Texto>
    </View>
  );
}

const estilos = StyleSheet.create({
  soParaLeitor: { position: 'absolute', width: 1, height: 1, overflow: 'hidden', opacity: 0 },
});
