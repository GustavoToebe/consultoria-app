import { Redo2, Undo2 } from 'lucide-react-native';
import { StyleSheet, useWindowDimensions, View } from 'react-native';

import { espaco, LARGURA_MENU_LATERAL } from '../../tema/tokens';
import { Botao } from '../../ui/Botao';
import { IconeBotao } from '../../ui/IconeBotao';

/** O desfazer de um editor, para a barra (o `usePlanoEditor` e o `EditorModelo` montam). */
export interface AcaoDeDesfazer {
  /** O que o "Desfazer" volta; nulo = nada a desfazer. */
  rotulo: string | null;
  aoDesfazer: () => void;
  /** O que o "Refazer" refaz; nulo = nada desfeito. */
  rotuloRefazer: string | null;
  aoRefazer: () => void;
}

/** O desfazer do `usePlanoEditor` para a barra. */
export function desfazerDoEditor(editor: { rotuloDoDesfazer: string | null; rotuloDoRefazer: string | null; desfazer: () => void; refazer: () => void }): AcaoDeDesfazer {
  return { rotulo: editor.rotuloDoDesfazer, aoDesfazer: () => editor.desfazer(), rotuloRefazer: editor.rotuloDoRefazer, aoRefazer: editor.refazer };
}

const semPonto = (texto: string) => texto.replace(/\.$/, '');

/**
 * "Desfazer: <rótulo>" ao lado do selo "Alterações não salvas" (R1128-C08, 01/12) e, depois de desfazer, o "Refazer" em
 * ícone. Só aparece quando há o que desfazer ou refazer. No celular o desfazer também vira ícone (o nome segue inteiro
 * para o leitor de tela). Na web, Ctrl+Z e Ctrl+Shift+Z/Ctrl+Y fazem o mesmo (`ui/useAtalhosDeDesfazer`).
 */
export function BotaoDesfazer({ desfazer: d }: { desfazer: AcaoDeDesfazer }) {
  const estreito = useWindowDimensions().width < LARGURA_MENU_LATERAL;
  if (!d.rotulo && !d.rotuloRefazer) return null;
  const nome = d.rotulo ? `Desfazer: ${semPonto(d.rotulo)}` : null;
  return (
    <View style={estilos.linha}>
      {nome ? (estreito
        ? <IconeBotao Icone={Undo2} rotulo={nome} aoTocar={d.aoDesfazer} />
        : <Botao rotulo={nome} tipo="fantasma" Icone={Undo2} aoTocar={d.aoDesfazer} />) : null}
      {d.rotuloRefazer ? <IconeBotao Icone={Redo2} rotulo={`Refazer: ${semPonto(d.rotuloRefazer)}`} aoTocar={d.aoRefazer} /> : null}
    </View>
  );
}

const estilos = StyleSheet.create({
  linha: { flexDirection: 'row', alignItems: 'center', gap: espaco(0.5), flexShrink: 1 },
});
