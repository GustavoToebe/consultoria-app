import { Check } from 'lucide-react-native';
import { Pressable, StyleSheet } from 'react-native';
import Animated, { ReduceMotion, useAnimatedStyle, useSharedValue, withSequence, withSpring, withTiming } from 'react-native-reanimated';
import { useTema } from '../tema/TemaProvider';
import { RAIO } from '../tema/tokens';
import { useMovimentoReduzido } from './useMovimentoReduzido';
import { useEmPrevia } from './emPrevia';
import { aoPressionarMarcar, coresDoMarcar } from './marcar';
import { vibrar } from './vibrar';

/**
 * O ✓ de "série feita": caixa de 56 × 52 com borda `bordaCampo` quando vazia (a borda de cartão quase sumia no fundo
 * escuro); feita = ✓ neutro na faixa `superficie3`; verde só com `agora` (acabou de marcar, `aluno/useMarcadoAgora`);
 * desabilitada (prévia) fica na faixa `superficie3`, sem a cara de campo. Cores em `coresDoMarcar`.
 * O ✓ não tem `entering`: na web o Reanimated, ao fim dele, grava `position: absolute` com coordenadas já vencidas se a
 * tela rolou, e o ✓ fica preso fora da caixa. O movimento é só a escala do botão no toque.
 */
export function BotaoMarcar({ feito, agora = false, aoTocar, ultimaDoExercicio, rotulo, desabilitado: desabilitadoPorFora, semVibrar, compacto = false }: {
  feito: boolean; aoTocar: () => void; ultimaDoExercicio?: boolean; rotulo: string; desabilitado?: boolean;
  /** Feito com a tela aberta: o único ✓ verde. */
  agora?: boolean;
  /** O toque não marca ainda (abre o painel "Fez com 60 kg?"): sem a vibração de série feita. */
  semVibrar?: boolean;
  /** Caixa de 44 com ✓ de 24 (a da refeição na dieta). */
  compacto?: boolean;
}) {
  const { cores } = useTema();
  // Na prévia do treinador o ✓ fica desabilitado e não faz nada.
  const emPrevia = useEmPrevia();
  const desabilitado = desabilitadoPorFora || emPrevia;
  const reduzido = useMovimentoReduzido();
  const escala = useSharedValue(1);
  const estilo = useAnimatedStyle(() => ({ transform: [{ scale: escala.get() }] }));
  const { icone } = coresDoMarcar(cores, { feito, agora, desabilitado, pressionado: false });
  return (
    <Animated.View style={estilo}>
      <Pressable accessibilityRole="checkbox" accessibilityLabel={rotulo}
        aria-checked={feito}
        accessibilityState={{ checked: feito, disabled: desabilitado }} disabled={desabilitado}
        onPress={() => { if (!emPrevia) aoPressionarMarcar({ aoTocar,
          animar: () => escala.set(reduzido ? 1 : withSequence(withTiming(0.88, { duration: 80 }), withSpring(1, { damping: 14, stiffness: 260, mass: 1, reduceMotion: ReduceMotion.System }))),
          vibrar: () => { if (!feito && !semVibrar) { if (ultimaDoExercicio) vibrar.sucesso(); else vibrar.leve(); } },
        }); }}
        style={({ pressed }) => { const c = coresDoMarcar(cores, { feito, agora, desabilitado, pressionado: pressed }); return [estilos.botao, compacto && estilos.compacto, { borderColor: c.borda, backgroundColor: c.fundo }]; }}>
        {icone ? <Check size={compacto ? 24 : 26} color={icone} strokeWidth={3} /> : null}
      </Pressable>
    </Animated.View>
  );
}
const estilos = StyleSheet.create({ botao: { width: 56, height: 52, borderWidth: 2, borderRadius: RAIO, alignItems: 'center', justifyContent: 'center' },
  compacto: { width: 44, height: 44 },
});
