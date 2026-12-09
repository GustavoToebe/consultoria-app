import { RefreshCw, X } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useTema } from '../tema/TemaProvider';
import { espaco, RAIO } from '../tema/tokens';
import { Botao } from '../ui/Botao';
import { IconeBotao } from '../ui/IconeBotao';
import { Texto } from '../ui/Texto';
import { aplicarAtualizacaoPwa, useEstadoPwa } from './estadoPwa';

/**
 * Barra discreta e flutuante quando há uma nova versão do Service Worker pronta para ativar.
 * Renderiza `null` fora desse estado para não interferir no layout nem nos testes visuais.
 */
export function BarraAtualizacaoPwa() {
  const { atualizacaoDisponivel } = useEstadoPwa();
  const { cores, bordas } = useTema();
  const margem = useSafeAreaInsets();
  const [dispensada, setDispensada] = useState(false);

  useEffect(() => {
    if (atualizacaoDisponivel) {
      setDispensada(false);
    }
  }, [atualizacaoDisponivel]);

  if (!atualizacaoDisponivel || dispensada) {
    return null;
  }

  return (
    <View
      pointerEvents="box-none"
      style={[estilos.camada, { bottom: Math.max(margem.bottom, espaco(2)) }]}
    >
      <View
        testID="barra-atualizacao-pwa"
        role="status"
        accessibilityLiveRegion="polite"
        style={[
          estilos.barra,
          {
            backgroundColor: cores.superficie,
            borderColor: cores.borda,
            borderWidth: bordas.bloco,
            boxShadow: cores.sombra,
          },
        ]}
      >
        <View style={estilos.mensagem}>
          <RefreshCw size={18} color={cores.acao} strokeWidth={2} aria-hidden />
          <Texto style={estilos.texto}>Uma nova versão do Overtraining está pronta.</Texto>
        </View>
        <View style={estilos.acoes}>
          <Botao tamanho="pequeno" rotulo="Atualizar agora" aoTocar={aplicarAtualizacaoPwa} />
          <IconeBotao
            Icone={X}
            rotulo="Fechar aviso de atualização"
            compacto
            aoTocar={() => setDispensada(true)}
          />
        </View>
      </View>
    </View>
  );
}

const estilos = StyleSheet.create({
  camada: {
    position: 'absolute',
    left: espaco(2),
    right: espaco(2),
    alignItems: 'center',
    zIndex: 1000,
  },
  barra: {
    width: '100%',
    maxWidth: 560,
    borderRadius: RAIO,
    paddingVertical: espaco(1.25),
    paddingLeft: espaco(2),
    paddingRight: espaco(1),
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: espaco(1.5),
  },
  mensagem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: espaco(1.25),
    flexShrink: 1,
    flexGrow: 1,
    minWidth: 200,
  },
  texto: {
    flexShrink: 1,
  },
  acoes: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: espaco(0.5),
  },
});
