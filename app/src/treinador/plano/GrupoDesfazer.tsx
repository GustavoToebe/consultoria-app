import type { LucideIcon } from 'lucide-react-native';
import { Redo2, Undo2 } from 'lucide-react-native';
import { Platform, Pressable, StyleSheet, View } from 'react-native';

import { useTema } from '../../tema/TemaProvider';
import { ALVO_TOQUE, espaco, RAIO_CONTROLE } from '../../tema/tokens';
import { coresDoDesabilitado } from '../../ui/desabilitado';
import { sobre } from '../../ui/sobre';
import type { AcaoDeDesfazer } from './BotaoDesfazer';

const semPonto = (texto: string) => texto.replace(/\.$/, '');

/**
 * Desfazer e Refazer dos editores (10/12): dois botões de ícone ↶ ↷ com o desenho e a altura do `Botao secundario` (44 px,
 * superfície 2, borda, `bordaCampo` ao passar), sempre no mesmo lugar. Sem o que desfazer (ou refazer), o botão fica cinza
 * e desabilitado, com o motivo no nome e na dica, em vez de sumir (antes aparecia uma seta solta). A dica e o nome dizem o
 * que volta: "Desfazer: Tipo da série trocado". Os atalhos Ctrl+Z e Ctrl+Shift+Z/Ctrl+Y são de quem monta
 * (`ui/useAtalhosDeDesfazer`), que chama as mesmas funções. O `AcaoDeDesfazer` vem de `desfazerDoEditor`.
 */
export function GrupoDesfazer({ desfazer: d }: { desfazer: AcaoDeDesfazer }) {
  return (
    <View style={estilos.grupo} role="group" aria-label="Desfazer e refazer">
      <BotaoDoGrupo Icone={Undo2} rotulo={d.rotulo ? `Desfazer: ${semPonto(d.rotulo)}` : 'Desfazer: nada para desfazer'} habilitado={!!d.rotulo} aoTocar={d.aoDesfazer} />
      <BotaoDoGrupo Icone={Redo2} rotulo={d.rotuloRefazer ? `Refazer: ${semPonto(d.rotuloRefazer)}` : 'Refazer: nada para refazer'} habilitado={!!d.rotuloRefazer} aoTocar={d.aoRefazer} />
    </View>
  );
}

/** Quadrado de 44 px com o desenho do `Botao secundario`; na barra do editor é também o "Mais ações" (21/12). */
export function BotaoDoGrupo({ Icone, rotulo, habilitado, aoTocar }: { Icone: LucideIcon; rotulo: string; habilitado: boolean; aoTocar: () => void }) {
  const { cores } = useTema();
  const cinza = coresDoDesabilitado(cores);
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={rotulo} accessibilityState={{ disabled: !habilitado }} disabled={!habilitado}
      onPress={aoTocar} ref={(no) => dicaNaWeb(no, rotulo)}
      style={(estado) => [estilos.botao, habilitado
        ? { backgroundColor: cores.superficie2, borderColor: sobre(estado) ? cores.bordaCampo : cores.borda }
        : { backgroundColor: cinza.fundo, borderColor: cinza.borda }]}>
      <Icone size={20} color={habilitado ? cores.texto : cinza.texto} strokeWidth={2} aria-hidden />
    </Pressable>
  );
}

function dicaNaWeb(no: unknown, texto: string) {
  if (Platform.OS === 'web' && no && typeof (no as HTMLElement).setAttribute === 'function') (no as HTMLElement).setAttribute('title', texto);
}

const estilos = StyleSheet.create({
  grupo: { flexDirection: 'row', alignItems: 'center', gap: espaco(0.5) },
  botao: { width: ALVO_TOQUE, height: ALVO_TOQUE, alignItems: 'center', justifyContent: 'center', borderRadius: RAIO_CONTROLE, borderWidth: 1 },
});
