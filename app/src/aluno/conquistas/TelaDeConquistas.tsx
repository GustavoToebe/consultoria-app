import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';

import { obterResumoDaGamificacao } from '../../api/gamificacao';
import { PainelDaPatente } from '../../gamificacao/PainelDaPatente';
import { useAluno } from '../../offline/AlunoProvider';
import { useSessao } from '../../sessao/SessaoProvider';
import { Abas } from '../../ui/Abas';
import { Cabecalho } from '../../ui/Cabecalho';
import { Cartao } from '../../ui/Cartao';
import { textoDoErro } from '../../ui/erros';
import { Esqueleto } from '../../ui/Esqueleto';
import { MensagemErro, Vazio } from '../../ui/Estados';
import { useCarregar } from '../../ui/useCarregar';
import { TelaDoAluno } from '../TelaDoAluno';
import { EmblemasDoAluno } from './EmblemasDoAluno';
import { ExtratoDeXp } from './ExtratoDeXp';
import { RankingDoMes } from './RankingDoMes';

type Aba = 'emblemas' | 'extrato' | 'ranking';

/** "Conquistas" (gamificação, G7): patente, sequência, emblemas, extrato de XP e o ranking do mês. Precisa de internet. */
export function TelaDeConquistas() {
  const { online } = useAluno();
  const { retornoHabilitado } = useSessao();
  const params = useLocalSearchParams<{ aba?: string }>();
  const resumo = useCarregar(online && retornoHabilitado ? 'conquistas' : null, () => obterResumoDaGamificacao());
  const [escolhida, setAba] = useState<Aba>(params.aba === 'ranking' ? 'ranking' : 'emblemas');
  const dados = resumo.dados;

  const corpo = () => {
    if (!retornoHabilitado) return <Vazio texto="As conquistas não estão disponíveis." />;
    if (!dados) {
      if (!online) return <Vazio texto="Sem conexão: as conquistas precisam de internet." />;
      return resumo.erro
        ? <MensagemErro texto={textoDoErro(resumo.erro)} erro={resumo.erro} tentarDeNovo={resumo.recarregar} />
        : <Esqueleto texto="Carregando suas conquistas" cartoes={2} />;
    }
    if (!dados.ativa) return <Vazio texto="Sua consultoria não está usando as conquistas." />;
    const aba: Aba = escolhida === 'ranking' && !dados.rankingAtivo ? 'emblemas' : escolhida;
    const abas: { valor: Aba; rotulo: string }[] = [{ valor: 'emblemas', rotulo: 'Emblemas' }, { valor: 'extrato', rotulo: 'Extrato' }];
    if (dados.rankingAtivo) abas.push({ valor: 'ranking', rotulo: 'Ranking' });
    return (
      <>
        <Cartao titulo="Sua patente">
          <PainelDaPatente resumo={dados} />
        </Cartao>
        <Abas abas={abas} ativa={aba} aoMudar={setAba}>
          {aba === 'emblemas' ? <EmblemasDoAluno avisar={dados.avisarEmblemas} /> : aba === 'extrato' ? <ExtratoDeXp /> : <RankingDoMes />}
        </Abas>
      </>
    );
  };

  return (
    <TelaDoAluno>
      <Cabecalho titulo="Conquistas" />
      {corpo()}
    </TelaDoAluno>
  );
}
