import { ChevronRight, type LucideIcon } from 'lucide-react-native';
import type { ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { useTema } from '../tema/TemaProvider';
import { espaco, fontes, RAIO } from '../tema/tokens';
import { sobre } from '../ui/sobre';
import { Texto } from '../ui/Texto';

/** A linha com moldura que abre outra tela da folha: ícone, título, resumo e o ›. */
export function LinhaQueAbre({ Icone, titulo, resumo, rotulo, aoTocar, semSeta, children }: {
  Icone: LucideIcon; titulo: string; resumo: string;
  /** Nome para o leitor de tela; padrão "título: resumo". */
  rotulo?: string;
  aoTocar: () => void;
  semSeta?: boolean;
  /** Aviso embaixo do resumo. */
  children?: ReactNode;
}) {
  const { cores } = useTema();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={rotulo ?? `${titulo}: ${resumo}`} onPress={aoTocar}
      style={(estado) => [estilos.linha, { backgroundColor: sobre(estado) ? cores.sobre : cores.superficie2, borderColor: cores.divisor }]}>
      <Icone size={20} color={cores.texto} strokeWidth={2} />
      <View style={estilos.textos}>
        <Texto style={estilos.titulo}>{titulo}</Texto>
        <Texto variante="pequeno">{resumo}</Texto>
        {children}
      </View>
      {semSeta ? null : <ChevronRight size={20} color={cores.textoSuave} />}
    </Pressable>
  );
}

const estilos = StyleSheet.create({
  linha: { minHeight: espaco(7), flexDirection: 'row', alignItems: 'center', gap: espaco(1.5), borderWidth: 1, borderRadius: RAIO, paddingHorizontal: espaco(1.5), paddingVertical: espaco(1) },
  textos: { flex: 1, minWidth: 0 },
  titulo: { fontFamily: fontes.semi },
});
