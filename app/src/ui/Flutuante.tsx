import { createContext } from 'react';
import { Platform, View, type ViewProps } from 'react-native';

import { useRegistroDoRodapeFixo } from './rodapeFixoDaPagina';

/** Peça solta embaixo da tela (o "↑", o aviso) de que o balão do assistente desvia: na web pela marca no DOM, no celular pelo registro. */
export function Flutuante(props: ViewProps) {
  const { ref, onLayout } = useRegistroDoRodapeFixo(true);
  return Platform.OS === 'web'
    ? <View {...props} {...({ dataSet: { flutuante: 'sim' } } as object)} />
    : <View {...props} ref={ref} onLayout={onLayout} collapsable={false} />;
}

/** Posto em volta das rotas do treinador com o balão do assistente à vista: a altura que o fim da página reserva para ele. */
export const FolgaDoBalao = createContext(0);
