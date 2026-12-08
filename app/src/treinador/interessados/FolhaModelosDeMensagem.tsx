import { router } from 'expo-router';
import { LayoutTemplate } from 'lucide-react-native';
import { StyleSheet, View } from 'react-native';

import { useSessao } from '../../sessao/SessaoProvider';
import { espaco } from '../../tema/tokens';
import { Botao } from '../../ui/Botao';
import { Folha } from '../../ui/Folha';
import { LinhaDeAcoes } from '../../ui/LinhaDeAcoes';
import { Texto } from '../../ui/Texto';

/**
 * As respostas prontas de interessados agora vivem no módulo unificado de Layouts (`Negócio › Layouts`, tipo
 * `Interessados e proposta`). Esta folha encaminha diretamente para lá.
 */
export function FolhaModelosDeMensagem({ visivel, aoFechar }: { visivel: boolean; aoFechar: () => void }) {
  const { pode } = useSessao();
  return (
    <Folha visivel={visivel} titulo="Respostas prontas" aoFechar={aoFechar}>
      <View style={estilos.corpo}>
        <Texto variante="suave">
          As respostas prontas para interessados agora são gerenciadas em Layouts, junto com os demais modelos de WhatsApp, e-mail e impressão.
        </Texto>
        {pode('LAYOUT_LER') ? (
          <LinhaDeAcoes>
            <Botao
              rotulo="Gerenciar layouts"
              Icone={LayoutTemplate}
              aoTocar={() => {
                aoFechar();
                router.push('/treinador/layouts');
              }}
            />
          </LinhaDeAcoes>
        ) : null}
      </View>
    </Folha>
  );
}

const estilos = StyleSheet.create({
  corpo: { gap: espaco(1.5) },
});
