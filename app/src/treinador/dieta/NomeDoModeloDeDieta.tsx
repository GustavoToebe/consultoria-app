import { Pencil } from 'lucide-react-native';
import { View } from 'react-native';

import { escalar } from '../../dominio/preferencias';
import { useTema } from '../../tema/TemaProvider';
import { ALVO_TOQUE } from '../../tema/tokens';
import { IconeBotao } from '../../ui/IconeBotao';

/** Altura da primeira linha do título do `Cabecalho` (a do `AjudaDoCabecalho`). */
const LINHA_DO_TITULO = 32;

/**
 * O lápis "Editar nome" ao lado do título (cópia do da `EditorDeTreino`): o alvo de 44 centrado na primeira linha do título
 * com margens negativas, para não descer nem alongar a linha do título.
 */
export function LapisDoNome({ aoTocar, rotulo = 'Editar nome' }: { aoTocar: () => void; rotulo?: string }) {
  const { fatorTexto } = useTema();
  return (
    <View style={{ marginVertical: (escalar(LINHA_DO_TITULO, fatorTexto) - ALVO_TOQUE) / 2 }}>
      <IconeBotao moldura Icone={Pencil} rotulo={rotulo} aoTocar={aoTocar} />
    </View>
  );
}
