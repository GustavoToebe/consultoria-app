import type { ComponentProps } from 'react';
import { StyleSheet, View } from 'react-native';

import { espaco } from '../tema/tokens';
import { Botao } from '../ui/Botao';
import { MOTIVO_NA_PREVIA } from '../ui/emPrevia';
import { Texto } from '../ui/Texto';

/**
 * Botão de ação do exercício no "Ver como o aluno": o do aluno, desabilitado, com o motivo embaixo. O `motivo` do `Botao`
 * alargaria a vaga dele na fila de ações (a vaga mede pelo conteúdo) e o "Como fazer" ao lado ficaria estreito; aqui o
 * motivo quebra na largura do botão, e as vagas ficam como no celular do aluno. Como no `Botao` com `motivo`, o nome do
 * botão é só o rótulo e o motivo é o texto logo depois dele (lido uma vez).
 */
export function BotaoNaPrevia(props: Omit<ComponentProps<typeof Botao>, 'desabilitado' | 'motivo' | 'aoTocar'>) {
  return (
    <View style={estilos.bloco}>
      <Botao {...props} desabilitado aoTocar={() => undefined} />
      <View style={estilos.motivo}>
        <Texto variante="pequeno" style={estilos.centro}>{MOTIVO_NA_PREVIA}</Texto>
      </View>
    </View>
  );
}

const estilos = StyleSheet.create({
  bloco: { gap: espaco(0.5) },
  // Largura 0 com mínimo de 100%: não conta na medida da vaga, mas ocupa a largura do botão.
  motivo: { width: 0, minWidth: '100%' },
  centro: { textAlign: 'center' },
});
