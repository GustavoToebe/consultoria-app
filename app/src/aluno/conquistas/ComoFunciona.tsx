import { StyleSheet, View } from 'react-native';

import { CartaoDaSequencia, CartaoDaTemporada, CartaoDoRanking, CartaoDoXp } from '../../gamificacao/explicacao/CartoesDasRegras';
import { ElosDoAluno } from '../../gamificacao/explicacao/ElosDoAluno';
import { FolhaDasRegras } from '../../gamificacao/explicacao/FolhaDosElos';
import { espaco } from '../../tema/tokens';
import { Cartao } from '../../ui/Cartao';

/**
 * "Como funciona" das Conquistas: a explicação da gamificação para o aluno, com o elo dele marcado. A API não manda os
 * secretos nem o nome de outros alunos; o ranking só entra com ele ligado.
 */
export function ComoFunciona({ aberta, aoFechar }: { aberta: boolean; aoFechar: () => void }) {
  return (
    <FolhaDasRegras aberta={aberta} titulo="Como funciona" aoFechar={aoFechar}>
      {(r, resumo, largura) => (
        <View style={estilos.cartoes}>
          <CartaoDaTemporada regras={r} leitor="aluno" largura={largura} />
          <Cartao titulo="Os elos"><ElosDoAluno regras={r} meu={resumo} largura={largura} /></Cartao>
          <CartaoDoXp regras={r} />
          <CartaoDaSequencia regras={r} leitor="aluno" largura={largura} />
          {resumo.rankingAtivo ? <CartaoDoRanking regras={r} leitor="aluno" largura={largura} /> : null}
        </View>
      )}
    </FolhaDasRegras>
  );
}

const estilos = StyleSheet.create({ cartoes: { gap: espaco(2) } });
