import { useLocalSearchParams } from 'expo-router';
import { CircleHelp, Gem, Palette } from 'lucide-react-native';
import { useState } from 'react';
import { useWindowDimensions } from 'react-native';

import { obterResumoDaGamificacao } from '../../api/gamificacao';
import { degrauAnterior } from '../../dominio/comemoracaoDaPatente';
import { PainelDaPatente } from '../../gamificacao/PainelDaPatente';
import { FolhaPerfilDoColega } from '../../comunidade/FolhaPerfilDoColega';
import { FolhaDosElos } from '../../gamificacao/explicacao/FolhaDosElos';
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
import { LinhaDeAcoes } from '../../ui/LinhaDeAcoes';
import { useCarregar } from '../../ui/useCarregar';
import { useTreinoEmAndamentoAtual } from '../barra/TreinoEmAndamento';
import { TelaDoAluno } from '../TelaDoAluno';
import { ComoFunciona } from './ComoFunciona';
import { EmblemasDoAluno } from './EmblemasDoAluno';
import { ExtratoDeXp } from './ExtratoDeXp';
import { estilosLiberados, FolhaDoEstiloDoElo } from './FolhaDoEstiloDoElo';
import { ComemoracaoDaPatente, ComemoracaoDoFimDeTemporada } from './patente/ComemoracaoDaPatente';
import { SubiuDeDivisao } from './patente/SubiuDeDivisao';
import { useComemoracaoDaPatente } from './patente/useComemoracaoDaPatente';
import { RankingDeXp } from './RankingDeXp';
import { SuasTemporadas } from './SuasTemporadas';

type Aba = 'emblemas' | 'extrato' | 'ranking';

/**
 * "Conquistas" (gamificação, G7): elo, sequência, emblemas, extrato de XP e o ranking; com as temporadas valendo, a atual
 * em destaque e as que passaram. Precisa de internet. Se a temporada acabou ou o aluno subiu, e ele ainda não viu, comemora aqui.
 */
export function TelaDeConquistas() {
  const { online } = useAluno();
  const { retornoHabilitado } = useSessao();
  const params = useLocalSearchParams<{ aba?: string }>();
  const resumo = useCarregar(online && retornoHabilitado ? 'conquistas' : null, () => obterResumoDaGamificacao(), { aoVoltar: true });
  const [escolhida, setAba] = useState<Aba>(params.aba === 'ranking' ? 'ranking' : 'emblemas');
  const [explicando, setExplicando] = useState(false);
  const [vendoElos, setVendoElos] = useState(false);
  const [mudandoEstilo, setMudandoEstilo] = useState(false);
  const [perfilAberto, setPerfilAberto] = useState<string | null>(null);
  const largo = useWindowDimensions().width >= LARGURA_MENU_LATERAL;
  const dados = resumo.dados;
  const comemoracao = useComemoracaoDaPatente(dados?.ativa ? 'novidades-na-galeria' : null, {
    ocupado: !!useTreinoEmAndamentoAtual()?.andamento, comFimDeTemporada: true,
  });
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
    // Como no cartão do Início: os botões vão na faixa do título e, no celular, embaixo (ali eles quebrariam a linha).
    const acoes = (
      <LinhaDeAcoes>
        <Botao tipo="fantasma" Icone={Gem} rotulo="Ver elos" aoTocar={() => setVendoElos(true)} />
        {estilosLiberados(dados).length > 1 ? <Botao tipo="fantasma" Icone={Palette} rotulo="Estilo do elo" aoTocar={() => setMudandoEstilo(true)} /> : null}
        <Botao tipo="fantasma" Icone={CircleHelp} rotulo="Como funciona" aoTocar={() => setExplicando(true)} />
      </LinhaDeAcoes>
    );
    return (
      <>
        <Cartao titulo={dados.temporada ? 'Temporada atual' : 'Seu elo'} acoes={largo ? acoes : undefined}>
          {comemoracao.divisao
            ? <SubiuDeDivisao nova={{ ...comemoracao.divisao, estilo: dados.estiloDoElo }} aoMostrar={comemoracao.aoMostrar} />
            : <PainelDaPatente resumo={dados} tamanho={dados.temporada ? 96 : 64} aoTocarNoSimbolo={() => setRevendo(true)} />}
          {largo ? null : acoes}
        </Cartao>
        {dados.temporada ? <SuasTemporadas atual={dados.temporada} estilo={dados.estiloDoElo} /> : null}
        <ComoFunciona aberta={explicando} aoFechar={() => setExplicando(false)} />
        <FolhaDosElos aberta={vendoElos} aoFechar={() => setVendoElos(false)} />
        <FolhaDoEstiloDoElo aberta={mudandoEstilo} resumo={dados} online={online} aoFechar={() => setMudandoEstilo(false)} aoRecusar={resumo.recarregar}
          aoSalvar={(estiloDoElo) => resumo.definir({ ...dados, estiloDoElo })} />
        <Abas abas={abas} ativa={aba} aoMudar={setAba}>
          {aba === 'emblemas' ? <EmblemasDoAluno avisar={dados.avisarEmblemas} novas={comemoracao.novidades} modo={dados.modo} />
            : aba === 'extrato' ? <ExtratoDeXp modo={dados.modo} /> : <RankingDeXp aoAbrirPerfil={setPerfilAberto} estilo={dados.estiloDoElo} />}
        </Abas>
        <FolhaPerfilDoColega autorId={perfilAberto} online={online} aoFechar={() => setPerfilAberto(null)} />
        <ComemoracaoDoFimDeTemporada {...comemoracao.fimDeTemporada} />
        <ComemoracaoDaPatente subida={comemoracao.telaCheia} aoMostrar={comemoracao.aoMostrar} aoFechar={comemoracao.fechar} />
        <ComemoracaoDaPatente subida={revendo ? { de: degrauAnterior(dados.patente), para: dados.patente, seguinte: dados.seguinte, xp: dados.xp, estilo: dados.estiloDoElo } : null}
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
