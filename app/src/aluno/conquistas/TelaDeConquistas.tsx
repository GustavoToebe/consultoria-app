import { useLocalSearchParams } from 'expo-router';
import { CircleHelp } from 'lucide-react-native';
import { useState } from 'react';
import { useWindowDimensions } from 'react-native';

import { obterResumoDaGamificacao } from '../../api/gamificacao';
import { degrauAnterior } from '../../dominio/comemoracaoDaPatente';
import { PainelDaPatente } from '../../gamificacao/PainelDaPatente';
import { useAluno } from '../../offline/AlunoProvider';
import { useSessao } from '../../sessao/SessaoProvider';
import { LARGURA_MENU_LATERAL } from '../../tema/tokens';
import { Abas } from '../../ui/Abas';
import { Botao } from '../../ui/Botao';
import { Cabecalho } from '../../ui/Cabecalho';
import { Cartao } from '../../ui/Cartao';
import { textoDoErro } from '../../ui/erros';
import { Esqueleto } from '../../ui/Esqueleto';
import { MensagemErro, Vazio } from '../../ui/Estados';
import { useCarregar } from '../../ui/useCarregar';
import { useTreinoEmAndamentoAtual } from '../barra/TreinoEmAndamento';
import { TelaDoAluno } from '../TelaDoAluno';
import { ComoFunciona } from './ComoFunciona';
import { EmblemasDoAluno } from './EmblemasDoAluno';
import { ExtratoDeXp } from './ExtratoDeXp';
import { ComemoracaoDaPatente } from './patente/ComemoracaoDaPatente';
import { SubiuDeDivisao } from './patente/SubiuDeDivisao';
import { useComemoracaoDaPatente } from './patente/useComemoracaoDaPatente';
import { RankingDoMes } from './RankingDoMes';

type Aba = 'emblemas' | 'extrato' | 'ranking';

/**
 * "Conquistas" (gamificação, G7): patente, sequência, emblemas, extrato de XP e o ranking do mês. Precisa de internet. Se o
 * aluno subiu e ainda não viu, comemora aqui.
 */
export function TelaDeConquistas() {
  const { online } = useAluno();
  const { retornoHabilitado } = useSessao();
  const params = useLocalSearchParams<{ aba?: string }>();
  const resumo = useCarregar(online && retornoHabilitado ? 'conquistas' : null, () => obterResumoDaGamificacao());
  const [escolhida, setAba] = useState<Aba>(params.aba === 'ranking' ? 'ranking' : 'emblemas');
  const [explicando, setExplicando] = useState(false);
  const largo = useWindowDimensions().width >= LARGURA_MENU_LATERAL;
  const dados = resumo.dados;
  const comemoracao = useComemoracaoDaPatente(dados?.ativa ? 'novidades-na-galeria' : null, { ocupado: !!useTreinoEmAndamentoAtual()?.andamento });
  /** Tocar no símbolo passa a animação de novo; não grava nada. */
  const [revendo, setRevendo] = useState(false);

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
    const comoFunciona = <Botao tipo="fantasma" Icone={CircleHelp} rotulo="Como funciona" aoTocar={() => setExplicando(true)} />;
    // Como no cartão do Início: o botão vai na faixa do título e, no celular, embaixo (ali ele quebraria a linha).
    return (
      <>
        <Cartao titulo="Sua patente" acoes={largo ? comoFunciona : undefined}>
          {comemoracao.divisao
            ? <SubiuDeDivisao nova={comemoracao.divisao} aoMostrar={comemoracao.aoMostrar} />
            : <PainelDaPatente resumo={dados} aoTocarNoSimbolo={() => setRevendo(true)} />}
          {largo ? null : comoFunciona}
        </Cartao>
        <ComoFunciona aberta={explicando} aoFechar={() => setExplicando(false)} resumo={dados} />
        <Abas abas={abas} ativa={aba} aoMudar={setAba}>
          {aba === 'emblemas' ? <EmblemasDoAluno avisar={dados.avisarEmblemas} novas={comemoracao.novidades} /> : aba === 'extrato' ? <ExtratoDeXp /> : <RankingDoMes />}
        </Abas>
        <ComemoracaoDaPatente subida={comemoracao.telaCheia} aoMostrar={comemoracao.aoMostrar} aoFechar={comemoracao.fechar} />
        <ComemoracaoDaPatente subida={revendo ? { de: degrauAnterior(dados.patente), para: dados.patente, seguinte: dados.seguinte, xp: dados.xp } : null}
          aoFechar={() => setRevendo(false)} />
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
