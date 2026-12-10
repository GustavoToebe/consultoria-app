import { RefreshCw, X } from 'lucide-react-native';
import { useState, useSyncExternalStore } from 'react';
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
  if (!atualizacaoDisponivel) {
    return null;
  }
  return <BarraAtualizacaoPwaVisivel />;
}

/**
 * Distância do pé da janela ao topo da barra de baixo do celular (as abas e o que o aluno empilha sobre elas: treino em
 * andamento, sincronização, descanso), ou 0 sem ela (PC, menu lateral). A barra só existe na web, então lê o DOM.
 */
export function alturaDaBarraDeBaixo(): number {
  if (typeof document === 'undefined' || typeof document.querySelectorAll !== 'function' || typeof window === 'undefined') return 0;
  const janela = window.innerHeight;
  let topo = janela;
  // O menu lateral também é `menubar`, mas começa no alto: só conta o que começa na metade de baixo.
  for (const el of document.querySelectorAll('[data-testid="bloco-de-baixo"], [role="menubar"]')) {
    const r = el.getBoundingClientRect();
    if (r.height > 0 && r.top >= janela / 2 && r.top < topo) topo = r.top;
  }
  return Math.round(janela - topo);
}

/** `bottom` da barra: acima da barra de baixo (8 px) e nunca dentro da área segura (indicador de início do iPhone). */
export function baseDaBarraPwa(margemInferior: number, barraDeBaixo: number): number {
  return Math.max(margemInferior + espaco(2), barraDeBaixo > 0 ? barraDeBaixo + espaco(1) : 0);
}

// shortcut: a barra de baixo muda sem avisar (some ao rolar e na execução do treino, cresce com o texto grande); com a
// barra na tela, mede de novo duas vezes por segundo. Trocar por uma medida publicada pela `Navegacao` se pesar.
function assinarMedida(mudou: () => void): () => void {
  const relogio = setInterval(mudou, 500);
  return () => clearInterval(relogio);
}

function BarraAtualizacaoPwaVisivel() {
  const { cores, bordas } = useTema();
  const margem = useSafeAreaInsets();
  const [dispensada, setDispensada] = useState(false);
  const barraDeBaixo = useSyncExternalStore(assinarMedida, alturaDaBarraDeBaixo, () => 0);

  if (dispensada) {
    return null;
  }

  return (
    <View
      pointerEvents="box-none"
      style={[estilos.camada, { bottom: baseDaBarraPwa(margem.bottom, barraDeBaixo) }]}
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
          <Texto style={estilos.texto}>Uma nova versão do app está pronta</Texto>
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
