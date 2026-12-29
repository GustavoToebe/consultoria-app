import { ChevronDown, ChevronUp } from 'lucide-react-native';
import type { ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { useTema } from '../../tema/TemaProvider';
import { ALVO_TOQUE, espaco, fontes } from '../../tema/tokens';
import { sobre } from '../../ui/sobre';
import { Texto } from '../../ui/Texto';

/**
 * Uma linha que abre no toque, no topo de um `Cartao` (`cabecalho`): as orientações do treinador e o bloco já concluído. Sem
 * `aoAlternar` (a prévia e a leitura do treinador) é só o título, sem seta.
 */
export function LinhaQueAbre({ titulo, detalhe, inicio, aberta, aoAlternar }: {
  titulo: string;
  /** Embaixo do título ("3 de 3 feitos"). */
  detalhe?: string;
  /** À esquerda, decorativo: o ícone ou o ✓. */
  inicio: ReactNode;
  aberta: boolean;
  aoAlternar?: () => void;
}) {
  const { cores } = useTema();
  const Seta = aberta ? ChevronUp : ChevronDown;
  const conteudo = (
    <>
      <View aria-hidden>{inicio}</View>
      <View style={estilos.textos}>
        <Texto style={estilos.titulo}>{titulo}</Texto>
        {detalhe ? <Texto variante="suave" numerico>{detalhe}</Texto> : null}
      </View>
    </>
  );
  if (!aoAlternar) return <View style={estilos.linha}>{conteudo}</View>;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={detalhe ? `${titulo}, ${detalhe}` : titulo}
      // `aria-expanded` direto, como no `CabecalhoDeGrupo`: só o `accessibilityState` não chega ao DOM na web.
      accessibilityState={{ expanded: aberta }}
      aria-expanded={aberta}
      onPress={aoAlternar}
      style={(estado) => [estilos.linha, { backgroundColor: sobre(estado) ? cores.sobre : 'transparent' }]}>
      {conteudo}
      <Seta size={20} color={cores.textoSuave} aria-hidden />
    </Pressable>
  );
}

const estilos = StyleSheet.create({
  linha: { flexDirection: 'row', alignItems: 'center', gap: espaco(1.5), minHeight: ALVO_TOQUE + espaco(1.5), paddingHorizontal: espaco(2), paddingVertical: espaco(1) },
  textos: { flex: 1, minWidth: 0 },
  titulo: { fontFamily: fontes.semi, fontSize: 16 },
});
