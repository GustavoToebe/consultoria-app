import type { ReactNode } from 'react';
import { Modal, Pressable, StyleSheet, View } from 'react-native';

/**
 * No celular o balão das dicas vai num `Modal` transparente, por cima de tudo (também da `Folha`): tocar fora fecha
 * (o padrão das tags da linha, `ListaDeTagsAncorada`). As dicas só de mouse e foco não chegam aqui (são da web).
 */
export function CamadaDoBalao({ children, aoFechar }: { children: ReactNode; aoFechar?: () => void }) {
  return (
    <Modal transparent visible animationType="none" statusBarTranslucent onRequestClose={aoFechar}>
      {aoFechar ? <Pressable style={StyleSheet.absoluteFill} onPress={aoFechar} accessibilityLabel="Fechar" /> : null}
      <View style={StyleSheet.absoluteFill} pointerEvents="box-none">{children}</View>
    </Modal>
  );
}
