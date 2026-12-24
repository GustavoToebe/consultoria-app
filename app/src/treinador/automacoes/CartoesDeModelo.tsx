import { Cake, DoorOpen, Dumbbell, MessageCircle, PencilLine, Undo2, UserX, type LucideIcon } from 'lucide-react-native';
import { StyleSheet, useWindowDimensions, View } from 'react-native';

import { MODELOS, type ChaveDoModelo } from '../../dominio/automacoes';
import { espaco, LARGURA_MENU_LATERAL } from '../../tema/tokens';
import { ItemDeLista } from '../../ui/ItemDeLista';

export const PERGUNTA_DO_MODELO = 'O que você quer automatizar?';

const ICONES: Record<ChaveDoModelo, LucideIcon> = {
  ausencia: UserX, retorno: Undo2, 'boas-vindas': DoorOpen, elogio: Dumbbell, semanal: MessageCircle, aniversario: Cake, zero: PencilLine,
};

/** Os modelos em cartões: dois por linha no PC (o último, ímpar, ocupa a linha toda) e um no celular. Tocar já abre o formulário. */
export function CartoesDeModelo({ aoEscolher }: { aoEscolher: (chave: ChaveDoModelo) => void }) {
  const { width } = useWindowDimensions();
  return (
    <View role="group" aria-label={PERGUNTA_DO_MODELO} style={estilos.grade}>
      {MODELOS.map((m) => (
        <View key={m.chave} style={[estilos.celula, width < LARGURA_MENU_LATERAL ? estilos.linhaToda : null]}>
          <ItemDeLista titulo={m.rotulo} detalhe={m.frase} Icone={ICONES[m.chave]} aoTocar={() => aoEscolher(m.chave)} />
        </View>
      ))}
    </View>
  );
}

const estilos = StyleSheet.create({
  grade: { flexDirection: 'row', flexWrap: 'wrap', gap: espaco(1.5) },
  // Base acima de um terço: cabem duas, e a que sobra cresce até a linha toda.
  celula: { flexGrow: 1, flexBasis: '40%' },
  linhaToda: { flexBasis: '100%' },
});
