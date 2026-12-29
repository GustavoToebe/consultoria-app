import { createContext, useContext, useEffect, useRef, type ReactNode, type RefObject } from 'react';
import { Platform, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';

import type { CardioEmAndamento } from '../../offline/repositorioLocal';
import { useTema } from '../../tema/TemaProvider';
import { ALVO_TOQUE, espaco } from '../../tema/tokens';

/** Altura dos botões enquanto o aluno se exercita: o alvo é maior que o de 44 (pedido de 28/12). */
export const ALTURA_DO_BOTAO = 56;
/** Janela baixa (celular deitado): os botões numa fila só, para sobrar altura para o tempo. */
export const JANELA_BAIXA = 480;

/** O que a janela conta para quem está dentro dela durante o cardio. */
export interface PropsDoDurante {
  andamento: CardioEmAndamento;
  aoFechar: () => void;
  aoPausarOuRetomar: () => void;
  aoFinalizar: () => void;
  aoDescartar: () => void;
}

/**
 * O que o voltar (Esc, botão do Android e do navegador) faz na etapa aberta. O "Como foi?" troca pelo dele, que pergunta antes de
 * perder o que foi digitado.
 */
export const VoltarDaJanela = createContext<RefObject<() => void> | null>(null);
export function useVoltarDaJanela(aoVoltar: () => void) {
  const voltarRef = useContext(VoltarDaJanela);
  useEffect(() => {
    if (!voltarRef) return;
    const antes = voltarRef.current;
    voltarRef.current = aoVoltar;
    return () => { voltarRef.current = antes; };
  });
}

/**
 * O esqueleto de cada etapa: o topo (fechar, título, menu), o corpo que rola quando não cabe e os botões presos embaixo. Na web o
 * foco entra no primeiro botão ao abrir e ao trocar de etapa (o que tinha o foco saiu da tela).
 */
export function EtapaDaJanela({ topo, children, rodape, noMeio = false, largura = 640 }: { topo?: ReactNode; children: ReactNode; rodape: ReactNode; noMeio?: boolean; largura?: number }) {
  const { cores } = useTema();
  const raiz = useRef<View>(null);
  useEffect(() => {
    if (Platform.OS === 'web') (raiz.current as unknown as HTMLElement | null)?.querySelector?.<HTMLElement>('button, [role="button"]')?.focus();
  }, []);
  return (
    <View ref={raiz} collapsable={false} style={estilos.cheia}>
      {topo ? <View style={[estilos.faixa, { maxWidth: largura }]}>{topo}</View> : null}
      <ScrollView style={estilos.cheia} contentContainerStyle={[estilos.corpo, { maxWidth: largura }, noMeio && estilos.noMeio]} keyboardShouldPersistTaps="handled">{children}</ScrollView>
      <View style={[estilos.rodape, { borderTopColor: cores.divisor }]}><View style={[estilos.botoes, { maxWidth: largura }]}>{rodape}</View></View>
    </View>
  );
}

/** Fila de botões lado a lado na janela baixa; em pilha no resto. Cada filho ocupa a mesma largura. */
export function BotoesDaJanela({ children, emFila }: { children: ReactNode; emFila?: boolean }) {
  const { height } = useWindowDimensions();
  return <View style={emFila || height < JANELA_BAIXA ? estilos.fila : estilos.pilha}>{children}</View>;
}

const estilos = StyleSheet.create({
  cheia: { flex: 1 },
  faixa: { width: '100%', alignSelf: 'center', minHeight: ALVO_TOQUE + espaco(2), flexDirection: 'row', alignItems: 'center', gap: espaco(1), paddingHorizontal: espaco(2), paddingVertical: espaco(1) },
  corpo: { flexGrow: 1, width: '100%', alignSelf: 'center', padding: espaco(2), gap: espaco(2) },
  noMeio: { justifyContent: 'center' },
  rodape: { borderTopWidth: 1, paddingHorizontal: espaco(2), paddingVertical: espaco(1.5) },
  botoes: { width: '100%', alignSelf: 'center', gap: espaco(1) },
  pilha: { gap: espaco(1) },
  fila: { flexDirection: 'row', gap: espaco(1) },
});
