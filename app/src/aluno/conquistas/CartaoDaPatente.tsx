import { router, useFocusEffect } from 'expo-router';
import { ChevronRight, Gem } from 'lucide-react-native';
import { useCallback, useRef, useState } from 'react';
import { useWindowDimensions, View, type StyleProp, type ViewStyle } from 'react-native';

import { obterResumoDaGamificacao } from '../../api/gamificacao';
import { PainelDaPatente } from '../../gamificacao/PainelDaPatente';
import { FolhaDosElos } from '../../gamificacao/explicacao/FolhaDosElos';
import { useAluno } from '../../offline/AlunoProvider';
import { useSessao } from '../../sessao/SessaoProvider';
import { LARGURA_MENU_LATERAL } from '../../tema/tokens';
import { Botao } from '../../ui/Botao';
import { Cartao } from '../../ui/Cartao';
import { textoDoErro } from '../../ui/erros';
import { Esqueleto } from '../../ui/Esqueleto';
import { MensagemErro } from '../../ui/Estados';
import { LinhaDeAcoes } from '../../ui/LinhaDeAcoes';
import { Texto } from '../../ui/Texto';
import { useCarregar } from '../../ui/useCarregar';
import { SubiuDeDivisao } from './patente/SubiuDeDivisao';
import { useAVista } from './patente/useAVista';
import type { useComemoracaoDaPatente } from './patente/useComemoracaoDaPatente';

/**
 * "Seu elo" no Início e na Comunidade (gamificação, G7). Some com o retorno desligado ou a gamificação desligada
 * pela consultoria. Nada fica no aparelho: sem internet mostra o último valor lido nesta abertura, avisando; aberto já sem
 * internet, não aparece. Lê de novo a cada vez que a aba ganha o foco (a volta do "Mandou bem!"). No Início recebe a
 * `comemoracao`: subiu de divisão e ainda não viu, comemora aqui, quando o
 * cartão entra na tela.
 */
export function CartaoDaPatente({ style, comemoracao }: { style?: StyleProp<ViewStyle>; comemoracao?: ReturnType<typeof useComemoracaoDaPatente> } = {}) {
  const { online } = useAluno();
  const { retornoHabilitado } = useSessao();
  const largo = useWindowDimensions().width >= LARGURA_MENU_LATERAL;
  // shortcut: o resumo vive só na memória; guardar no aparelho (para abrir sem internet) quando um aluno pedir.
  const leitura = useCarregar(online && retornoHabilitado ? 'patente-do-aluno' : null, () => obterResumoDaGamificacao());
  const { recarregar } = leitura;
  const [vendoElos, setVendoElos] = useState(false);
  // O primeiro foco é a própria montagem, que já busca: só as voltas leem de novo.
  const montou = useRef(false);
  useFocusEffect(useCallback(() => {
    if (montou.current) recarregar();
    montou.current = true;
  }, [recarregar]));

  const miolo = useAVista(!!comemoracao?.esperaVista, () => comemoracao?.aoVer());

  if (!retornoHabilitado) return null;
  const dados = leitura.dados;
  if (!dados) {
    if (leitura.erro) {
      return (
        <Cartao titulo="Seu elo" style={style}>
          <MensagemErro texto={textoDoErro(leitura.erro)} erro={leitura.erro} tentarDeNovo={recarregar} />
        </Cartao>
      );
    }
    return leitura.carregando ? <View style={style}><Esqueleto texto="Carregando seu elo" cartoes={1} /></View> : null;
  }
  if (!dados.ativa) return null;

  const acoes = (
    <LinhaDeAcoes>
      <Botao tipo="fantasma" Icone={Gem} rotulo="Ver elos" aoTocar={() => setVendoElos(true)} />
      <Botao tipo="fantasma" Icone={ChevronRight} rotulo="Ver conquistas" aoTocar={() => router.push('/aluno/conquistas')} />
    </LinhaDeAcoes>
  );
  // Na tela larga os botões vão na faixa do título (o cartão baixo mantém as colunas do Início niveladas); no celular ali eles quebrariam de linha.
  return (
    <Cartao titulo="Seu elo" style={style} acoes={largo ? acoes : undefined}>
      <View ref={miolo} collapsable={false}>
        {comemoracao?.divisao ? <SubiuDeDivisao nova={{ ...comemoracao.divisao, estilo: dados.estiloDoElo }} aoMostrar={comemoracao.aoMostrar} /> : <PainelDaPatente resumo={dados} />}
      </View>
      {!online ? <Texto variante="pequeno">Sem conexão: mostrando o último valor lido.</Texto> : null}
      {largo ? null : acoes}
      <FolhaDosElos aberta={vendoElos} aoFechar={() => setVendoElos(false)} />
    </Cartao>
  );
}
