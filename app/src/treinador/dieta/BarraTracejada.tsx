import { Plus } from 'lucide-react-native';
import { Pressable, StyleSheet } from 'react-native';

import { ALVO_TOQUE, espaco, fontes } from '../../tema/tokens';
import { useTema } from '../../tema/TemaProvider';
import { sobre } from '../../ui/sobre';
import { Texto } from '../../ui/Texto';
import { CONTORNO_DA_FAIXA } from './colunasDoAlimento';

/** Altura da linha recolhida do alimento (o alvo de 44, o respiro de cima e de baixo e o contorno): a das barras tracejadas. */
export const ALTURA_DA_BARRA = ALVO_TOQUE + 2 * espaco(0.5) + 2 * CONTORNO_DA_FAIXA;

/**
 * A barra tracejada de "criar mais" da dieta, na largura toda: "Novo alimento" (fim da lista de alimentos) e "Adicionar
 * substituto" (abaixo da grade de substitutos). Mesma altura, borda, cor e texto nas duas (30/11, 20/12).
 */
export function BarraTracejada({ rotulo, rotuloAcessivel, aoTocar, testID }: { rotulo: string; rotuloAcessivel: string; aoTocar: () => void; testID: string }) {
  const { cores } = useTema();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={rotuloAcessivel} onPress={aoTocar} testID={testID}
      style={(st) => [estilos.barra, { borderColor: cores.bordaCampo, backgroundColor: sobre(st) ? cores.superficie2 : 'transparent' }]}>
      <Plus size={18} color={cores.textoSuave} strokeWidth={2} aria-hidden />
      <Texto style={[estilos.texto, { color: cores.textoSuave }]}>{rotulo}</Texto>
    </Pressable>
  );
}

const estilos = StyleSheet.create({
  barra: { width: '100%', minHeight: ALTURA_DA_BARRA, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: espaco(0.75), borderWidth: 1.5, borderStyle: 'dashed', borderRadius: 12, paddingHorizontal: espaco(1.5) },
  texto: { fontFamily: fontes.semi, fontSize: 15, lineHeight: 21 },
});
