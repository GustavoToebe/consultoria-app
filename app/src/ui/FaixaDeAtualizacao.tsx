import { RefreshCw } from 'lucide-react-native';
import { type ReactNode, useSyncExternalStore } from 'react';
import { StyleSheet, View } from 'react-native';
import { SafeAreaInsetsContext, useSafeAreaInsets } from 'react-native-safe-area-context';

import { emTroca, inscreverNaTroca } from '../api/repetirNaTroca';
import { useTema } from '../tema/TemaProvider';
import { espaco } from '../tema/tokens';
import { Texto } from './Texto';

export const TEXTO_DA_FAIXA_DE_ATUALIZACAO = 'Estamos atualizando o Overtraining. Seus dados estão aqui; isso leva cerca de 1 minuto.';

/**
 * Faixa neutra no topo enquanto a API está na troca de versão (o cliente repete o pedido há 3 s ou mais; `repetirNaTroca`).
 * Fica no fluxo, acima da tela (empurra o conteúdo, nunca cobre botão), e some sozinha quando a API volta. O contêiner e
 * o Provider ficam sempre montados: ligar e desligar a faixa não remonta a tela nem perde o que foi digitado. Com a faixa
 * visível, ela fica com a margem segura de cima e a tela recebe 0 (sem espaço vazio dobrado no iPhone).
 */
export function ComFaixaDeAtualizacao({ children }: { children: ReactNode }) {
  const visivel = useSyncExternalStore(inscreverNaTroca, emTroca, () => false);
  const margem = useSafeAreaInsets();
  const { cores, bordas } = useTema();
  return (
    <SafeAreaInsetsContext.Provider value={visivel ? { ...margem, top: 0 } : margem}>
      <View style={estilos.coluna}>
        {visivel ? (
          <View
            testID="faixa-de-atualizacao"
            role="status"
            aria-live="polite"
            accessibilityLiveRegion="polite"
            style={[estilos.faixa, { paddingTop: margem.top + espaco(1), backgroundColor: cores.superficie3, borderBottomColor: cores.borda, borderBottomWidth: bordas.bloco }]}
          >
            <RefreshCw size={16} color={cores.textoSuave} strokeWidth={2} aria-hidden />
            <Texto variante="pequeno" cor={cores.texto} style={estilos.texto}>{TEXTO_DA_FAIXA_DE_ATUALIZACAO}</Texto>
          </View>
        ) : null}
        {children}
      </View>
    </SafeAreaInsetsContext.Provider>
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
