import { useEffect } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Animated, { cancelAnimation, useAnimatedStyle, useSharedValue, withDelay, withSequence, withSpring, withTiming } from 'react-native-reanimated';

import { useMovimentoReduzido } from '../../ui/useMovimentoReduzido';

const EMOJI = '🎉';

/**
 * O 🎉 da comemoração: entra crescendo e balança uma vez (≈ 0,7 s, nunca repete, nada espera por ele). Com "Reduzir
 * animações" (preferência ou aparelho) a animação nem é montada e o emoji fica parado. Decorativo: o leitor de tela
 * não o lê (a frase ao lado diz tudo).
 */
export function EmojiDaComemoracao() {
  const reduzido = useMovimentoReduzido();
  return (
    <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" aria-hidden testID="emoji-da-comemoracao">
      {reduzido ? <Text style={estilos.emoji}>{EMOJI}</Text> : <EmojiAnimado />}
    </View>
  );
}

function EmojiAnimado() {
  const escala = useSharedValue(0.4);
  const giro = useSharedValue(0);
  useEffect(() => {
    escala.set(withSpring(1, { damping: 9, stiffness: 180, mass: 0.8 }));
    giro.set(withDelay(150, withSequence(withTiming(-14, { duration: 120 }), withTiming(12, { duration: 140 }), withTiming(-6, { duration: 120 }), withTiming(0, { duration: 120 }))));
    return () => { cancelAnimation(escala); cancelAnimation(giro); };
  }, [escala, giro]);
  const estilo = useAnimatedStyle(() => ({ transform: [{ scale: escala.get() }, { rotate: `${giro.get()}deg` }] }));
  return <Animated.Text testID="emoji-animado" style={[estilos.emoji, estilo]}>{EMOJI}</Animated.Text>;
}

const estilos = StyleSheet.create({
  emoji: { fontSize: 56, lineHeight: 68 },
});
