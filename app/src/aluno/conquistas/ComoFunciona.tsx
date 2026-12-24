import { StyleSheet, useWindowDimensions, View } from 'react-native';

import { obterRegrasParaOAluno } from '../../api/gamificacao';
import type { ResumoDaGamificacao } from '../../api/gamificacaoTipos';
import { CartaoDasPatentes } from '../../gamificacao/explicacao/CartaoDasPatentes';
import { CartaoDaSequencia, CartaoDaTemporada, CartaoDoRanking, CartaoDoXp } from '../../gamificacao/explicacao/CartoesDasRegras';
import { espaco, LARGURA_FOLHA_LARGA } from '../../tema/tokens';
import { textoDoErro } from '../../ui/erros';
import { Esqueleto } from '../../ui/Esqueleto';
import { MensagemErro, Vazio } from '../../ui/Estados';
import { Folha } from '../../ui/Folha';
import { useCarregar } from '../../ui/useCarregar';

/**
 * "Como funciona" das Conquistas: a explicação da gamificação para o aluno, com a patente dele marcada. A API não manda os
 * secretos nem contagem de outros alunos; o ranking só entra com ele ligado. Lê as regras ao abrir.
 */
export function ComoFunciona({ aberta, aoFechar, resumo }: { aberta: boolean; aoFechar: () => void; resumo: ResumoDaGamificacao }) {
  const { width } = useWindowDimensions();
  const regras = useCarregar(aberta ? 'regras-da-gamificacao' : null, () => obterRegrasParaOAluno());
  // O corpo do cartão dentro da folha: a largura dela menos os recuos da folha e do cartão.
  const largura = Math.min(width, LARGURA_FOLHA_LARGA) - 2 * espaco(5);
  const r = regras.dados;
  const corpo = () => {
    if (!r) {
      return regras.erro
        ? <MensagemErro texto={textoDoErro(regras.erro)} erro={regras.erro} tentarDeNovo={regras.recarregar} />
        : <Esqueleto texto="Carregando a explicação" cartoes={2} />;
    }
    // Desligada entre a leitura da tela e a abertura da folha: a API responde sem patentes.
    if (!r.patentes.length) return <Vazio texto="Sua consultoria não está usando as conquistas." />;
    return (
      <View style={estilos.cartoes}>
        <CartaoDaTemporada regras={r} leitor="aluno" largura={largura} />
        {/* A temporada pode ter começado com a tela aberta: a patente lida antes é da outra regra e não entra na nova. */}
        <CartaoDasPatentes regras={r} largura={largura} meu={resumo.modo === r.modo ? resumo : undefined} />
        <CartaoDoXp regras={r} />
        <CartaoDaSequencia regras={r} leitor="aluno" largura={largura} />
        {resumo.rankingAtivo ? <CartaoDoRanking regras={r} leitor="aluno" largura={largura} /> : null}
      </View>
    );
  };
  return (
    <Folha visivel={aberta} titulo="Como funciona" aoFechar={aoFechar} largura={LARGURA_FOLHA_LARGA} telaCheiaNoCelular reservarBarra>
      {corpo()}
    </Folha>
  );
}

const estilos = StyleSheet.create({ cartoes: { gap: espaco(2) } });
