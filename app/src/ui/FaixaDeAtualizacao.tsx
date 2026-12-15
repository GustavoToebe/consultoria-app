import { RefreshCw } from 'lucide-react-native';
import { createContext, type ReactNode, useContext, useEffect, useSyncExternalStore } from 'react';
import { AccessibilityInfo, Platform, StyleSheet, View } from 'react-native';
import { type EdgeInsets, SafeAreaInsetsContext, useSafeAreaInsets } from 'react-native-safe-area-context';
import { usePathname } from 'expo-router';

import { emTroca, inscreverNaTroca } from '../api/repetirNaTroca';
import { useTema } from '../tema/TemaProvider';
import { espaco } from '../tema/tokens';
import { Texto } from './Texto';

export const TEXTO_DA_FAIXA_DE_ATUALIZACAO = 'Estamos atualizando o Overtraining. Seus dados estão aqui; isso leva cerca de 1 minuto.';
/** Fora da área do treinador a marca na tela pode ser a da consultoria (página pública, área do aluno): sem o nome do app. */
export const TEXTO_NEUTRO_DA_ATUALIZACAO = 'Estamos atualizando. Seus dados estão aqui; isso leva cerca de 1 minuto.';

/** A API está na troca de versão (algum pedido repetindo há 3 s ou mais). */
export function useEmTroca(): boolean {
  return useSyncExternalStore(inscreverNaTroca, emTroca, () => false);
}

/** As margens seguras da janela, sem o desconto da faixa: o `Modal` cobre a faixa e precisa da margem de cima inteira. */
const MargemDaJanela = createContext<EdgeInsets | null>(null);

/** Devolve às peças dentro de um `Modal` (folha, visualizador) a margem segura de verdade, mesmo com a faixa ligada. */
export function ComMargemDaJanela({ children }: { children: ReactNode }) {
  const daJanela = useContext(MargemDaJanela);
  return daJanela ? <SafeAreaInsetsContext.Provider value={daJanela}>{children}</SafeAreaInsetsContext.Provider> : children;
}

/** A margem da janela para quem abre o `Modal` e lê a margem no mesmo componente (o Provider acima só vale para os filhos). */
export function useMargemDaJanela(): EdgeInsets {
  const daJanela = useContext(MargemDaJanela);
  const margem = useSafeAreaInsets();
  return daJanela ?? margem;
}

/**
 * Faixa neutra no topo enquanto a API está na troca de versão (o cliente repete o pedido há 3 s ou mais; `repetirNaTroca`).
 * Fica no fluxo, acima da tela (empurra o conteúdo, nunca cobre botão), e some sozinha quando a API volta. O contêiner, a
 * região viva (`role=status`, sempre montada: só o conteúdo muda, para o leitor de tela anunciar) e o Provider ficam
 * sempre montados: ligar e desligar a faixa não remonta a tela nem perde o que foi digitado. Com a faixa visível, ela
 * fica com a margem segura de cima e a tela recebe 0 (sem espaço vazio dobrado no iPhone); quem abre `Modal` usa
 * `ComMargemDaJanela`.
 */
export function ComFaixaDeAtualizacao({ children }: { children: ReactNode }) {
  const visivel = useEmTroca();
  const margem = useSafeAreaInsets();
  const { cores, bordas } = useTema();
  const texto = usePathname().startsWith('/treinador') ? TEXTO_DA_FAIXA_DE_ATUALIZACAO : TEXTO_NEUTRO_DA_ATUALIZACAO;
  useEffect(() => {
    // O VoiceOver não lê mudança de região viva: anuncia uma vez ao ligar.
    if (visivel && Platform.OS === 'ios') AccessibilityInfo.announceForAccessibility(texto);
  }, [visivel, texto]);
  return (
    <MargemDaJanela.Provider value={margem}>
      <SafeAreaInsetsContext.Provider value={visivel ? { ...margem, top: 0 } : margem}>
        <View style={estilos.coluna}>
          <View testID="regiao-da-atualizacao" role="status" aria-live="polite" accessibilityLiveRegion="polite">
            {visivel ? (
              <View
                testID="faixa-de-atualizacao"
                style={[estilos.faixa, { paddingTop: margem.top + espaco(1), backgroundColor: cores.superficie3, borderBottomColor: cores.borda, borderBottomWidth: bordas.bloco }]}
              >
                <RefreshCw size={16} color={cores.textoSuave} strokeWidth={2} aria-hidden />
                <Texto variante="pequeno" cor={cores.texto} style={estilos.texto}>{texto}</Texto>
              </View>
            ) : null}
          </View>
          {children}
        </View>
      </SafeAreaInsetsContext.Provider>
    </MargemDaJanela.Provider>
  );
}

const estilos = StyleSheet.create({
  coluna: { flex: 1 },
  faixa: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: espaco(1),
    paddingBottom: espaco(1),
    paddingHorizontal: espaco(2),
  },
  texto: { flexShrink: 1 },
});
