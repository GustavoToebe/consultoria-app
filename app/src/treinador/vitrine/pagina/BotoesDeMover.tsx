import { ArrowDown, ArrowUp } from 'lucide-react-native';
import { useId } from 'react';
import { Platform, StyleSheet, View } from 'react-native';

import { IconeBotao } from '../../../ui/IconeBotao';

/** Subir e descer uma posição, sem arrastar (WCAG 2.5.7). O nome diz a posição, e o foco segue o item que mudou de lugar. */
export function BotoesDeMover({ nome, indice, total, ocupado, aoMover }: {
  nome: string; indice: number; total: number; ocupado?: boolean; aoMover: (sentido: -1 | 1) => void;
}) {
  const id = useId();
  const mover = (sentido: -1 | 1) => {
    aoMover(sentido);
    if (Platform.OS !== 'web') return;
    // Trocar de lugar no DOM tira o foco; na ponta, o botão usado apaga e o foco vai para o outro.
    setTimeout(() => {
      const botoes = [...document.getElementById(id)?.querySelectorAll<HTMLElement>('button, [role="button"]') ?? []];
      const usado = botoes[sentido === -1 ? 0 : 1];
      (usado?.getAttribute('aria-disabled') === 'true' ? botoes[sentido === -1 ? 1 : 0] : usado)?.focus();
    });
  };
  const posicao = `${nome}, posição ${indice + 1} de ${total}`;
  return (
    <View nativeID={id} style={estilos.linha}>
      <IconeBotao Icone={ArrowUp} rotulo={`Subir ${posicao}`} moldura desabilitado={ocupado || indice === 0}
        motivo={ocupado ? 'Aguarde salvar a ordem.' : 'Já é a primeira posição.'} aoTocar={() => mover(-1)} />
      <IconeBotao Icone={ArrowDown} rotulo={`Descer ${posicao}`} moldura desabilitado={ocupado || indice === total - 1}
        motivo={ocupado ? 'Aguarde salvar a ordem.' : 'Já é a última posição.'} aoTocar={() => mover(1)} />
    </View>
  );
}

const estilos = StyleSheet.create({ linha: { flexDirection: 'row' } });
