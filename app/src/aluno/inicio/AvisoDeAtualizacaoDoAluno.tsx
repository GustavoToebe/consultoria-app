import { RefreshCw } from 'lucide-react-native';
import { StyleSheet, View } from 'react-native';

import { useTema } from '../../tema/TemaProvider';
import { espaco, RAIO } from '../../tema/tokens';
import { Botao } from '../../ui/Botao';
import { Texto } from '../../ui/Texto';
import { useAtualizacaoOtaDoAluno } from '../useAtualizacaoOtaDoAluno';

/**
 * "Atualização pronta · Reiniciar" no Início do app instalado (D21, 14/12): só com a atualização já baixada e fora de
 * treino e de descanso (`useAtualizacaoOtaDoAluno`). Neutro, com o mesmo desenho de cartão do aviso de plano novo, sem
 * pintar: é informação do app, não do plano. Não fecha: some sozinho quando o aluno reinicia (ou na próxima abertura).
 */
export function AvisoDeAtualizacaoDoAluno({ emTreino }: { emTreino: boolean }) {
  const { cores, bordas } = useTema();
  const { mostrar, reiniciando, reiniciar } = useAtualizacaoOtaDoAluno(emTreino);
  if (!mostrar) return null;
  return (
    <View testID="aviso-atualizacao-ota" role="region" aria-label="Atualização pronta"
      style={[estilos.cartao, { backgroundColor: cores.superficie, borderWidth: bordas.bloco, borderColor: cores.borda, boxShadow: cores.sombra }]}>
      <RefreshCw size={18} color={cores.textoSuave} strokeWidth={2} aria-hidden />
      <View style={estilos.textos}>
        <Texto variante="bloco" nivel={2}>Atualização pronta</Texto>
        <Texto variante="suave">Reinicie o app para usar a versão nova. Seus registros ficam guardados.</Texto>
      </View>
      <Botao rotulo="Reiniciar" rotuloAcessivel="Reiniciar o app na versão nova" tipo="secundario" carregando={reiniciando}
        aoTocar={() => void reiniciar()} />
    </View>
  );
}

const estilos = StyleSheet.create({
  cartao: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: espaco(1.5), borderRadius: RAIO, paddingVertical: espaco(1.5), paddingHorizontal: espaco(2) },
  textos: { flexGrow: 1, flexShrink: 1, flexBasis: 220, gap: 2 },
});
