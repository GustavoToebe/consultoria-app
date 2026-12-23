import { router, type Href } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { TelaDoAluno } from '../aluno/TelaDoAluno';
import { espaco, LARGURA_FORMULARIO } from '../tema/tokens';
import { Cabecalho } from '../ui/Cabecalho';
import { Cartao } from '../ui/Cartao';
import { useSaidaGuardada } from '../ui/GuardaDeSaida';
import { ConteudoDoSino } from './ConteudoDoSino';
import { useListaDoSino } from './useListaDoSino';

/**
 * Histórico do sino do aluno (`/aluno/notificacoes`, aberto pelo "Ver histórico" do painel): o mesmo miolo do painel numa
 * página, com "Carregar mais antigas" até o fim. Só online (fora do pacote do aluno, decisão 8 do plano). Coluna de leitura.
 */
export function TelaDoHistorico() {
  const lista = useListaDoSino(true);
  const { confirmar } = useSaidaGuardada();
  return (
    <TelaDoAluno bordas={['top']}>
      <View style={estilos.coluna}>
        <Cabecalho titulo="Notificações"
          descricao="Os avisos do seu plano e dos compromissos e os comunicados, do mais novo ao mais antigo. Tocar num aviso abre a tela dele e conta como lido." />
        {/* No cartão, como no painel: o fundo da não lida se destaca da superfície (da página do PC, quase não). */}
        <Cartao><ConteudoDoSino lista={lista} irPara={(destino) => confirmar(() => router.navigate(destino as Href))} /></Cartao>
      </View>
    </TelaDoAluno>
  );
}

const estilos = StyleSheet.create({
  coluna: { width: '100%', maxWidth: LARGURA_FORMULARIO, alignSelf: 'center', gap: espaco(3) },
});
