import { ChevronLeft, ChevronRight } from 'lucide-react-native';
import type { ReactNode } from 'react';
import { Platform, Pressable, StyleSheet, View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';

import { ROTULO_DO_MODELO, type ModeloDoCartao } from '../../dominio/cartaoDoTreino';
import { useTema } from '../../tema/TemaProvider';
import { ALVO_TOQUE, espaco } from '../../tema/tokens';
import { IconeBotao } from '../../ui/IconeBotao';
import { Texto } from '../../ui/Texto';

/** Arraste mínimo (px) para trocar de modelo; abaixo disso é toque ou rolagem. */
const LIMIAR = 40;

/**
 * Troca do modelo do cartão: deslizar para os lados (só quando o gesto é mais horizontal que vertical, para não brigar
 * com a rolagem da tela), botões "Modelo anterior"/"Próximo modelo" (quem não desliza, teclado e web; WCAG 2.5.7) e os
 * pontinhos, um por modelo, que também escolhem (padrão de abas do carrossel da APG: `tab` com `selected`). Só o modelo
 * da vez é montado: o export pega o único `<svg>` do cartão.
 */
export function CarrosselDoCartao({ modelos, atual, aoMudar, children }: {
  modelos: readonly ModeloDoCartao[];
  atual: ModeloDoCartao;
  aoMudar: (m: ModeloDoCartao) => void;
  children: ReactNode;
}) {
  const { cores } = useTema();
  const i = Math.max(0, modelos.indexOf(atual));
  const ir = (passo: number) => aoMudar(modelos[(i + passo + modelos.length) % modelos.length]!);
  // Arrastar na horizontal troca de modelo; o vertical fica com a rolagem da tela (o mesmo gesto do visualizador de fotos).
  const deslize = Gesture.Pan().runOnJS(true).activeOffsetX([-16, 16]).failOffsetY([-24, 24])
    .onEnd((e) => {
      if (e.translationX <= -LIMIAR) ir(1);
      else if (e.translationX >= LIMIAR) ir(-1);
    });
  return (
    <View style={estilos.raiz}>
      <View style={estilos.linha}>
        <IconeBotao Icone={ChevronLeft} rotulo="Modelo anterior" aoTocar={() => ir(-1)} moldura />
        <GestureDetector gesture={deslize}>
          <View testID="area-de-deslizar" style={[estilos.palco, Platform.OS === 'web' ? estilos.semSelecao : null]}>{children}</View>
        </GestureDetector>
        <IconeBotao Icone={ChevronRight} rotulo="Próximo modelo" aoTocar={() => ir(1)} moldura />
      </View>
      <View accessibilityRole="tablist" aria-label="Modelos do cartão" style={estilos.pontos}>
        {modelos.map((m, n) => {
          const ativo = m === atual;
          return (
            <Pressable
              key={m}
              accessibilityRole="tab"
              accessibilityState={{ selected: ativo }}
              aria-selected={ativo}
              accessibilityLabel={`Modelo ${n + 1} de ${modelos.length}: ${ROTULO_DO_MODELO[m]}`}
              onPress={() => aoMudar(m)}
              style={({ hovered, pressed }: { hovered?: boolean; pressed: boolean }) => [estilos.alvo, (hovered || pressed) && { backgroundColor: cores.sobre }]}>
              <View style={[estilos.ponto, { backgroundColor: ativo ? cores.texto : 'transparent', borderColor: ativo ? cores.texto : cores.bordaCampo }, ativo && estilos.pontoAtivo]} />
            </Pressable>
          );
        })}
      </View>
      {/* Diz o nome do modelo a quem vê e anuncia a troca ao leitor de tela (os botões não mudam de nome). */}
      <Texto variante="pequeno" accessibilityLiveRegion="polite" aria-live="polite">{`${ROTULO_DO_MODELO[atual]} · ${i + 1} de ${modelos.length}`}</Texto>
    </View>
  );
}

const estilos = StyleSheet.create({
  raiz: { alignItems: 'center', gap: espaco(0.5), width: '100%' },
  linha: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: espaco(1), width: '100%' },
  palco: { flexShrink: 1, alignItems: 'center' },
  semSelecao: { userSelect: 'none', cursor: 'grab' } as object,
  pontos: { flexDirection: 'row', justifyContent: 'center' },
  alvo: { width: ALVO_TOQUE, height: ALVO_TOQUE, alignItems: 'center', justifyContent: 'center', borderRadius: ALVO_TOQUE / 2 },
  ponto: { width: 10, height: 10, borderRadius: 5, borderWidth: 1.5 },
  pontoAtivo: { width: 22 },
});
