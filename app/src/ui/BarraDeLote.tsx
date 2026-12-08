import type { ReactNode } from 'react';
import { Platform, StyleSheet, View, type ViewStyle } from 'react-native';

import { useTema } from '../tema/TemaProvider';
import { espaco } from '../tema/tokens';
import { LinhaDeAcoes } from './LinhaDeAcoes';
import { useRegistroDoRodapeFixo } from './rodapeFixoDaPagina';
import { Texto } from './Texto';

// Fora da rolagem o `sticky` não move nada: só deixa a barra visível ao aviso (`topoDoRodapeFixo` procura `fixed`/`sticky`),
// que sobe acima dela em vez de cobrir as ações (o aviso de erro fica até a pessoa fechar). O mesmo da `MolduraDoAssistente`.
const VISIVEL_AO_AVISO = { position: 'sticky', bottom: 0 } as unknown as ViewStyle;

/**
 * Barra do modo "Selecionar" (Alunos, Vídeos da Comunidade, Biblioteca): fica fora da rolagem da tela, embaixo, com a
 * contagem à esquerda (anunciada ao mudar) e as ações à direita, a principal por último. Quem a usa a põe depois da `Tela`,
 * no mesmo contêiner `flex: 1`, para a contagem e as ações não sumirem ao rolar e a barra não cobrir a última linha. No
 * celular nativo publica onde está (`useRegistroDoRodapeFixo`), e o aviso sobe acima dela.
 */
export function BarraDeLote({ texto, children }: { texto: string; children: ReactNode }) {
  const { cores } = useTema();
  const { ref, onLayout } = useRegistroDoRodapeFixo();
  const web = Platform.OS === 'web';
  return (
    <View ref={web ? undefined : ref} onLayout={web ? undefined : onLayout}
      style={[estilos.barra, { backgroundColor: cores.superficie, borderColor: cores.divisor }, web ? VISIVEL_AO_AVISO : null]}>
      <Texto numerico style={estilos.texto} accessibilityLiveRegion="polite" aria-live="polite">{texto}</Texto>
      <LinhaDeAcoes>{children}</LinhaDeAcoes>
    </View>
  );
}

const estilos = StyleSheet.create({
  barra: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: espaco(1), borderTopWidth: 1, paddingHorizontal: espaco(2), paddingVertical: espaco(1.25) },
  texto: { flexShrink: 1 },
});
