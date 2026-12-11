import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { SafeAreaInsetsContext, useSafeAreaInsets } from 'react-native-safe-area-context';

import { useTema } from '../tema/TemaProvider';
import { useAlturaDaBarraDeTitulo } from './estadoPwa';

/**
 * PWA instalado no PC com a barra de título do app (Window Controls Overlay, `display_override` do manifesto): a faixa
 * do topo vira do app. A altura dela entra como margem segura de cima, o mesmo caminho do entalhe do iPhone (`Tela`,
 * `Navegacao`, folhas e visualizadores já respeitam), então nada interativo fica sob os botões da janela. A faixa tem a
 * cor do fundo (a mesma do `theme-color`, que o Chrome usa nos botões) e arrasta a janela (`#faixa-da-janela` no
 * `public/index.html`). Fora disso (aba do navegador, celular, nativo, barra recolhida) a altura é 0 e nada muda.
 */
export function BarraDeTituloPwa({ children }: { children: ReactNode }) {
  const altura = useAlturaDaBarraDeTitulo();
  const margem = useSafeAreaInsets();
  const { cores } = useTema();
  // O Provider fica sempre (recolher a barra não remonta o app nem perde o que foi digitado); sem barra, passa a mesma margem.
  return (
    <SafeAreaInsetsContext.Provider value={altura ? { ...margem, top: Math.max(margem.top, altura) } : margem}>
      {children}
      {altura ? <View id="faixa-da-janela" aria-hidden style={[estilos.faixa, { height: altura, backgroundColor: cores.fundo }]} /> : null}
    </SafeAreaInsetsContext.Provider>
  );
}

const estilos = StyleSheet.create({
  faixa: { position: 'absolute', top: 0, left: 0, right: 0 },
});
