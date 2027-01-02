import { StyleSheet, useWindowDimensions, View } from 'react-native';

import { usePassou } from '../../desktop/relogioDesktop';
import { type Contagem, contagemEmTexto, restanteEm } from '../../dominio/relogio';
import { useTema } from '../../tema/TemaProvider';
import { fontes } from '../../tema/tokens';
import { AnelProgresso } from '../../ui/AnelProgresso';
import { Texto } from '../../ui/Texto';

/** O tempo que falta no meio de um anel que se esvazia, como o da mobilidade. Só ele redesenha enquanto conta. */
export function RelogioEmAnel({ contagem, rotulo }: { contagem: Contagem; rotulo: string }) {
  const { cores } = useTema();
  const { height } = useWindowDimensions();
  const restante = restanteEm(contagem, usePassou(contagem.rodando));
  const tamanho = height < 720 ? 184 : 232;
  return (
    <View style={{ width: tamanho, height: tamanho }}>
      <AnelProgresso proporcao={restante / contagem.totalMs} rotulo={rotulo} tamanho={tamanho} espessura={12} duracao={250} cor={cores.informacao} trilho={cores.superficie3} />
      <View style={estilos.centro} pointerEvents="none">
        <Texto numerico style={[estilos.tempo, contagem.totalMs >= 3_600_000 && estilos.comHora]} accessibilityRole="timer">{contagemEmTexto(restante)}</Texto>
        <Texto numerico variante="suave">{contagem.rodando ? `de ${contagemEmTexto(contagem.totalMs)}` : 'Pausado'}</Texto>
      </View>
    </View>
  );
}

const estilos = StyleSheet.create({
  centro: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center' },
  tempo: { fontFamily: fontes.negrito, fontSize: 48, lineHeight: 56 },
  comHora: { fontSize: 36, lineHeight: 44 },
});
