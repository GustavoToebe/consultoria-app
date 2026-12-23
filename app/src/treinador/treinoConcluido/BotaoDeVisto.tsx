import { Check, Eye } from 'lucide-react-native';
import { useRef } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import type { SessaoConcluidaDoServidor } from '../../api/tipos';
import { rotuloDoVisto } from '../../dominio/painelDoTreinoConcluido';
import { DicaEscura, useDicaDePassar } from '../../ui/Balao';
import { espaco } from '../../tema/tokens';
import { Botao } from '../../ui/Botao';

/** O maior dos dois rótulos ("Marcar como visto") com o ícone: marcar e desmarcar não muda a largura nem empurra o vizinho. */
export const LARGURA_DO_VISTO = 192;

/**
 * "Marcar como visto" ⇄ "Visto" (tocar de novo desfaz), com a mesma largura nos dois estados e enquanto salva; visto, a dica diz quem
 * viu e quando ("✓ Visto por Saraiva · hoje"), com o mouse, no foco e no nome lido. `treino` é o título do treino, para o nome.
 */
export function BotaoDeVisto({ sessao: s, treino, hoje, salvando, aoAlternar, style }: {
  sessao: Pick<SessaoConcluidaDoServidor, 'vistoEm' | 'vistoPorNome'>; treino: string; hoje: string; salvando: boolean; aoAlternar: () => void; style?: StyleProp<ViewStyle>;
}) {
  const envolve = useRef<View>(null);
  const visto = s.vistoEm ? rotuloDoVisto(s.vistoPorNome, s.vistoEm, hoje) : null;
  const dica = useDicaDePassar(!!visto);
  return (
    <View ref={envolve} collapsable={false} style={[estilos.envolve, style]} onFocus={dica.focar} onBlur={dica.desfocar} onPointerLeave={dica.sair}
      onPointerEnter={(e) => { if (e.nativeEvent.pointerType === 'mouse') dica.entrar(); }}>
      <Botao cheio tipo="secundario" rotulo={visto ? 'Visto' : 'Marcar como visto'} Icone={visto ? Check : Eye} carregando={salvando} aoTocar={aoAlternar} style={estilos.botao}
        rotuloAcessivel={visto ? `${treino}. ${visto}. Tocar desfaz.` : `Marcar ${treino} como visto`} />
      {dica.aberta && visto ? <DicaEscura ancora={envolve} texto={`✓ ${visto}`} lado="acima" alinhar="fim" testID="dica-do-visto" aoEntrar={dica.ficar} aoSair={dica.sair} /> : null}
    </View>
  );
}

const estilos = StyleSheet.create({
  envolve: { width: LARGURA_DO_VISTO, maxWidth: '100%', flexShrink: 0 },
  // Com o recuo comum (16) o rótulo maior cabia no limite: meio pixel de diferença na fonte quebrava em duas linhas e o botão mudava de altura.
  botao: { paddingHorizontal: espaco(1.5) },
});
