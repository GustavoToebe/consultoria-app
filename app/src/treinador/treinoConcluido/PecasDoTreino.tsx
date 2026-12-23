import { CalendarDays, Clock, Gauge, Image as Imagem, MessageSquareText } from 'lucide-react-native';
import { StyleSheet, View } from 'react-native';

import type { SessaoConcluidaDoServidor } from '../../api/tipos';
import { quandoFoi, seloDoResultado } from '../../dominio/painelDoTreinoConcluido';
import { SELO_COM_NOTA, textoDaDuracaoDoTreino, textoDasMidias, textoDoEsforco } from '../../dominio/treinoConcluidoNaFicha';
import { espaco } from '../../tema/tokens';
import { Selo } from '../../ui/Selo';

/** O aluno fala de dor: o mesmo selo das "Notas para ver". */
export const SeloDor = () => <Selo texto="Dor" tipo="atencao" />;

/**
 * O resumo do treino em chips, só com o que o aluno informou (nada vira "—"): o resultado como situação e o resto neutro, com ícone.
 * No cartão da ficha a data já está no título e entram as mídias e o "Com nota"; no painel (`comQuando`) a data vem na frente, e as
 * mídias e as notas estão logo abaixo.
 */
export function ChipsDoTreino({ sessao: s, hoje, comQuando }: { sessao: SessaoConcluidaDoServidor; hoje: string; comQuando?: boolean }) {
  const resultado = seloDoResultado(s);
  const duracao = textoDaDuracaoDoTreino(s);
  const esforco = textoDoEsforco(s.esforco);
  const midias = comQuando ? null : textoDasMidias(s.midias);
  return (
    <View style={estilos.chips}>
      {comQuando ? <Selo texto={quandoFoi(s, hoje)} pilula Icone={CalendarDays} /> : resultado ? <Selo {...resultado} /> : null}
      {duracao ? <Selo texto={duracao} pilula Icone={Clock} /> : null}
      {comQuando && resultado ? <Selo {...resultado} /> : null}
      {esforco ? <Selo texto={esforco} pilula Icone={Gauge} /> : null}
      {midias ? <Selo texto={midias} pilula Icone={Imagem} /> : null}
      {!comQuando && s.comNota ? <Selo texto={SELO_COM_NOTA} pilula Icone={MessageSquareText} /> : null}
    </View>
  );
}

const estilos = StyleSheet.create({
  chips: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: espaco(0.75) },
});
