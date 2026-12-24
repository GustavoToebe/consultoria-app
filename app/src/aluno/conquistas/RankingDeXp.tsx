import { ChevronLeft, ChevronRight } from 'lucide-react-native';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { obterRanking, participarDoRanking } from '../../api/gamificacao';
import type { PeriodoDoRanking, PosicaoNoRanking } from '../../api/gamificacaoTipos';
import { hojeEmBrasilia } from '../../dominio/financeiro';
import { mesVizinho, nomeDoMes, textoDoXp } from '../../dominio/gamificacao';
import { useTema } from '../../tema/TemaProvider';
import { espaco, fontes, RAIO_CONTROLE } from '../../tema/tokens';
import { Botao } from '../../ui/Botao';
import { Cartao } from '../../ui/Cartao';
import { textoDoErro } from '../../ui/erros';
import { Esqueleto } from '../../ui/Esqueleto';
import { MensagemErro } from '../../ui/Estados';
import { Escolha } from '../../ui/Escolha';
import { IconeBotao } from '../../ui/IconeBotao';
import { Texto } from '../../ui/Texto';
import { useCarregar } from '../../ui/useCarregar';

const VISOES: { valor: PeriodoDoRanking; rotulo: string }[] = [{ valor: 'TEMPORADA', rotulo: 'Temporada' }, { valor: 'MES', rotulo: 'Este mês' }];

/**
 * O ranking por XP: só entre quem escolheu participar, e só quem participa vê. Menor de idade e perfil reservado não entram (o
 * servidor decide). Pede sempre o da temporada: se a API responde com o do mês, vale a regra permanente e a tela é a dos
 * meses, com as setas; se responde com o da temporada, as opções são "Temporada" e "Este mês", sem voltar a mês de outra regra.
 */
export function RankingDeXp() {
  const mesAtual = hojeEmBrasilia().slice(0, 7);
  const [visao, setVisao] = useState<PeriodoDoRanking>('TEMPORADA');
  /** Escolhido nas setas da regra permanente; nulo = ainda não mexeu. */
  const [mes, setMes] = useState<string | null>(null);
  const periodo = mes ? 'MES' : visao;
  const leitura = useCarregar(`ranking:${periodo}:${mes ?? ''}`, () => obterRanking({ periodo, mes }));
  const [mudando, setMudando] = useState(false);
  const [falha, setFalha] = useState<unknown>(null);
  const ranking = leitura.dados;
  const porTemporada = !mes && (visao === 'MES' || leitura.dadosDeOutraChave || ranking?.periodo === 'TEMPORADA');
  const titulo = porTemporada ? 'Ranking da temporada' : 'Ranking do mês';
  const opcoes = porTemporada ? <Escolha descricao="Período do ranking" opcoes={VISOES} valor={visao} aoMudar={setVisao} distribuida="larguraToda" /> : null;

  if (!ranking) {
    if (!leitura.erro) return <Esqueleto texto="Carregando o ranking" cartoes={1} />;
    const erro = <MensagemErro texto={textoDoErro(leitura.erro)} erro={leitura.erro} tentarDeNovo={leitura.recarregar} />;
    // Falhou ao trocar para "Este mês": as opções continuam, para voltar.
    return opcoes ? <Cartao titulo={titulo}>{opcoes}{erro}</Cartao> : erro;
  }
  const participar = async (participa: boolean) => {
    setMudando(true);
    setFalha(null);
    try {
      await participarDoRanking(participa);
      leitura.recarregar();
    } catch (erro) {
      setFalha(erro);
    } finally {
      setMudando(false);
    }
  };
  const falhou = falha ? <MensagemErro texto={textoDoErro(falha)} erro={falha} /> : null;

  if (!ranking.participa) {
    return (
      <Cartao titulo={titulo}>
        {ranking.podeParticipar ? (
          <>
            <Texto>{`Ao participar, os colegas que também participam veem seu nome e o XP que você ganhou ${porTemporada ? 'na temporada e no mês' : 'no mês'}. Você sai quando quiser.`}</Texto>
            <Botao rotulo="Participar do ranking" carregando={mudando} aoTocar={() => void participar(true)} />
          </>
        ) : (
          <Texto>O ranking é para maiores de 18 anos com o perfil visível. Suas conquistas continuam valendo.</Texto>
        )}
        {falhou}
      </Cartao>
    );
  }
  const voce = ranking.voce && !ranking.primeiros.some((p) => p.ehVoce) ? ranking.voce : null;
  const mesNaTela = mes ?? ranking.mes ?? mesAtual;
  return (
    <Cartao titulo={titulo}>
      {opcoes ?? (
        <View style={estilos.mes}>
          <IconeBotao Icone={ChevronLeft} rotulo="Mês anterior" aoTocar={() => setMes(mesVizinho(mesNaTela, -1))} />
          <Texto style={estilos.nomeDoMes}>{nomeDoMes(mesNaTela)}</Texto>
          <IconeBotao Icone={ChevronRight} rotulo="Próximo mês" desabilitado={mesNaTela >= mesAtual} motivo="Este é o mês atual." aoTocar={() => setMes(mesVizinho(mesNaTela, 1))} />
        </View>
      )}
      {leitura.dadosDeOutraChave ? <Esqueleto texto="Carregando o ranking" cartoes={1} /> : ranking.primeiros.length ? (
        <View style={estilos.lista}>
          {ranking.primeiros.map((p, i) => <Posicao key={i} posicao={p} />)}
          {voce ? <Posicao posicao={voce} /> : null}
        </View>
      ) : <Texto variante="suave">{visao === 'TEMPORADA' && porTemporada ? 'Ninguém pontuou nesta temporada ainda.' : 'Ninguém pontuou neste mês ainda.'}</Texto>}
      {falhou}
      <Botao tipo="fantasma" rotulo="Sair do ranking" carregando={mudando} aoTocar={() => void participar(false)} />
    </Cartao>
  );
}

function Posicao({ posicao: p }: { posicao: PosicaoNoRanking }) {
  const { cores } = useTema();
  return (
    <View accessible accessibilityLabel={`${p.posicao}º, ${p.nome}${p.ehVoce ? ', você' : ''}, ${textoDoXp(p.xp)}`}
      style={[estilos.linha, { backgroundColor: p.ehVoce ? cores.sobre : cores.superficie2 }]}>
      <Texto numerico style={estilos.numero}>{`${p.posicao}º`}</Texto>
      <Texto style={estilos.nome} numberOfLines={1}>{p.ehVoce ? `${p.nome} (você)` : p.nome}</Texto>
      <Texto numerico>{textoDoXp(p.xp)}</Texto>
    </View>
  );
}

const estilos = StyleSheet.create({
  mes: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: espaco(1) },
  nomeDoMes: { flex: 1, textAlign: 'center', fontFamily: fontes.semi },
  lista: { gap: espaco(0.5) },
  linha: { flexDirection: 'row', alignItems: 'center', gap: espaco(1.5), padding: espaco(1.5), borderRadius: RAIO_CONTROLE },
  numero: { minWidth: 36, fontFamily: fontes.semi },
  nome: { flex: 1, minWidth: 0 },
});
