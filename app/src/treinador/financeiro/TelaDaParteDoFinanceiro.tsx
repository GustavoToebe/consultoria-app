import { View } from 'react-native';

import { useSessao } from '../../sessao/SessaoProvider';
import { espaco, LARGURA_LISTA } from '../../tema/tokens';
import { Cabecalho } from '../../ui/Cabecalho';
import { Tela } from '../../ui/Tela';
import { AbaLembretes } from './AbaLembretes';
import { AbaPlanos } from './AbaPlanos';
import { AbaRecebimentoOnline } from './AbaRecebimentoOnline';

export type ParteDoFinanceiro = 'planos' | 'lembretes' | 'recebimento';

/**
 * Uma aba de configuração do Financeiro (Planos, Lembretes ou Recebimento) aberta sozinha dentro de Configurações (28/11),
 * com o título do item e sem as outras abas; é a mesma peça da tela Financeiro, com a mesma permissão para alterar. A
 * guarda de saída das abas com "Salvar" continua valendo: a coluna da esquerda pergunta antes de trocar de item.
 */
export function TelaDaParteDoFinanceiro({ parte, titulo, descricao }: { parte: ParteDoFinanceiro; titulo: string; descricao: string }) {
  const podeAlterar = useSessao().pode('FINANCEIRO_ALTERAR');
  return (
    <Tela largura={LARGURA_LISTA} bordas={['top']}>
      <Cabecalho titulo={titulo} descricao={descricao} />
      <View style={{ gap: espaco(2) }}>
        {parte === 'planos' ? <AbaPlanos podeAlterar={podeAlterar} /> : null}
        {/* Aqui a prévia vai ao lado sempre que a área do item a comporta (07/12); na tela Financeiro, pela faixa. */}
        {parte === 'lembretes' ? <AbaLembretes podeAlterar={podeAlterar} lugar="configuracoes" /> : null}
        {parte === 'recebimento' ? <AbaRecebimentoOnline podeAlterar={podeAlterar} lugar="configuracoes" /> : null}
      </View>
    </Tela>
  );
}
