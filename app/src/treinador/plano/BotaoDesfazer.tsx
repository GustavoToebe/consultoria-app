import { Redo2, Undo2 } from 'lucide-react-native';
import { Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';

import { useTema } from '../../tema/TemaProvider';
import { ALVO_TOQUE, espaco, fontes, LARGURA_MENU_LATERAL, RAIO_CONTROLE } from '../../tema/tokens';
import { Botao } from '../../ui/Botao';
import { IconeBotao } from '../../ui/IconeBotao';
import { sobre } from '../../ui/sobre';
import { Texto } from '../../ui/Texto';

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
export function BotaoDesfazer({ desfazer: d, discreto = false }: { desfazer: AcaoDeDesfazer; discreto?: boolean }) {
  const estreito = useWindowDimensions().width < LARGURA_MENU_LATERAL;
  if (!d.rotulo && !d.rotuloRefazer) return null;
  const nome = d.rotulo ? `Desfazer: ${semPonto(d.rotulo)}` : null;
  return (
    <View style={estilos.linha}>
      {nome && d.rotulo ? (estreito
        ? <IconeBotao Icone={Undo2} rotulo={nome} compacto={discreto} aoTocar={d.aoDesfazer} />
        : discreto ? <LinkDesfazer rotulo={d.rotulo} nome={nome} aoTocar={d.aoDesfazer} />
          : <Botao rotulo={nome} tipo="fantasma" Icone={Undo2} aoTocar={d.aoDesfazer} />) : null}
      {d.rotuloRefazer ? <IconeBotao Icone={Redo2} rotulo={`Refazer: ${semPonto(d.rotuloRefazer)}`} compacto={discreto} aoTocar={d.aoRefazer} /> : null}
    </View>
  );
}

/**
 * "Desfazer · sessão alterada" da faixa de estado do editor de treino (09/12): botão com cara de link, no texto pequeno da
 * faixa, com a alteração em tom suave; o nome acessível continua "Desfazer: <rótulo>". Alvo de 44 sem caixa à vista.
 */
function LinkDesfazer({ rotulo, nome, aoTocar }: { rotulo: string; nome: string; aoTocar: () => void }) {
  const { cores } = useTema();
  const oQue = semPonto(rotulo);
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={nome} onPress={aoTocar}
      style={(estado) => [estilos.link, { backgroundColor: sobre(estado) ? cores.sobre : 'transparent' }]}>
      <Undo2 size={14} color={cores.texto} strokeWidth={2} aria-hidden />
      <Texto variante="pequeno" numberOfLines={1} style={estilos.textoDoLink}>
        <Texto variante="pequeno" style={[estilos.acaoDoLink, { color: cores.texto }]}>Desfazer</Texto>
        {` · ${oQue.charAt(0).toLowerCase()}${oQue.slice(1)}`}
      </Texto>
    </Pressable>
  );
}

const estilos = StyleSheet.create({
  linha: { flexDirection: 'row', alignItems: 'center', gap: espaco(0.5), flexShrink: 1 },
  link: { minHeight: ALVO_TOQUE, flexDirection: 'row', alignItems: 'center', gap: espaco(0.5), paddingHorizontal: espaco(0.75), borderRadius: RAIO_CONTROLE, flexShrink: 1 },
  textoDoLink: { flexShrink: 1 },
  acaoDoLink: { fontFamily: fontes.semi, textDecorationLine: 'underline' },
});
