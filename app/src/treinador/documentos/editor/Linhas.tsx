import { Children, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { useTema } from '../../../tema/TemaProvider';
import { espaco } from '../../../tema/tokens';

/** Linhas de configuração com o fio `divisor` entre elas (o mesmo da `SecaoDeConfiguracao`, sem o cartão dela); `null` some. */
export function Linhas({ children }: { children: ReactNode }) {
  const { cores } = useTema();
  const linhas = Children.toArray(children);
  return (
    <View style={estilos.linhas}>
      {linhas.map((linha, i) => (
        <View key={i} style={i < linhas.length - 1 ? { borderBottomWidth: 1, borderBottomColor: cores.divisor } : null}>{linha}</View>
      ))}
    </View>
  );
}

const estilos = StyleSheet.create({ linhas: { marginVertical: -espaco(1) } });
