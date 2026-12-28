import { StyleSheet, View } from 'react-native';

import { Switch } from '../components/ui/switch';
import { useTema } from '../tema/TemaProvider';
import { ALVO_TOQUE, espaco } from '../tema/tokens';
import { Texto } from '../ui/Texto';

export const ANOTAR_AQUECIMENTO = 'Anotar aquecimento e feeder';
const PADRAO_NA_PREVIA = 'É o padrão da consultoria. O aluno muda no app dele.';

/** A linha acima da primeira série de aquecimento ou feeder. Sem `aoMudar` (prévia do treinador), só mostra o padrão. */
export function InterruptorDoAquecimento({ ligado, aoMudar }: { ligado: boolean; aoMudar?: (ligado: boolean) => void }) {
  const { cores } = useTema();
  return (
    <View>
      <View style={estilos.linha}>
        <Texto cor={cores.texto} style={estilos.nome}>{ANOTAR_AQUECIMENTO}</Texto>
        <Switch checked={ligado} onCheckedChange={aoMudar ?? (() => undefined)} disabled={!aoMudar} accessibilityLabel={ANOTAR_AQUECIMENTO} accessibilityHint={aoMudar ? undefined : PADRAO_NA_PREVIA} />
      </View>
      {aoMudar ? null : <Texto variante="pequeno">{PADRAO_NA_PREVIA}</Texto>}
    </View>
  );
}

const estilos = StyleSheet.create({
  linha: { minHeight: ALVO_TOQUE, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: espaco(1) },
  nome: { flexShrink: 1 },
});
