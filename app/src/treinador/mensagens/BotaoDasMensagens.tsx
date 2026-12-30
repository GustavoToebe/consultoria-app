import { router, usePathname } from 'expo-router';
import { MessagesSquare } from 'lucide-react-native';
import { Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';

import { plural } from '../../dominio/formatos';
import { useSessao } from '../../sessao/SessaoProvider';
import { useTema } from '../../tema/TemaProvider';
import { ALVO_TOQUE, LARGURA_MENU_LATERAL, RAIO_CONTROLE } from '../../tema/tokens';
import { propsDeLink } from '../../ui/propsDeLink';
import { sobre } from '../../ui/sobre';
import { useContadorDeConversas } from './contador';
import { ContadorDeNaoLidas } from './ContadorDeNaoLidas';

/** Só no Início do celular, onde não há menu lateral: as Mensagens com o número, no desenho do sino ao lado. */
export function BotaoDasMensagens() {
  const { pode } = useSessao();
  const { width } = useWindowDimensions();
  const noInicio = usePathname() === '/treinador';
  return noInicio && width < LARGURA_MENU_LATERAL && pode('WHATSAPP_CONVERSAS_VER') ? <Botao /> : null;
}

function Botao() {
  const { cores } = useTema();
  const { naoLidas } = useContadorDeConversas();
  const nome = naoLidas ? `Mensagens, ${plural(naoLidas, 'conversa não lida', 'conversas não lidas')}` : 'Mensagens';
  return (
    <Pressable accessibilityRole="link" accessibilityLabel={nome} {...propsDeLink('/treinador/mensagens', () => router.push('/treinador/mensagens'))} style={estilos.alvo}>
      {(estado) => (
        <View style={[estilos.moldura, { borderColor: cores.bordaCampo, backgroundColor: sobre(estado) ? cores.sobreNaFaixa : cores.superficie }]}>
          <View>
            <MessagesSquare size={20} color={cores.texto} strokeWidth={2} />
            <ContadorDeNaoLidas total={naoLidas} noCanto />
          </View>
        </View>
      )}
    </Pressable>
  );
}

const estilos = StyleSheet.create({
  alvo: { width: ALVO_TOQUE, height: ALVO_TOQUE, alignItems: 'center', justifyContent: 'center' },
  moldura: { width: 40, height: 40, borderRadius: RAIO_CONTROLE, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
});
