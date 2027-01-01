import { router } from 'expo-router';
import { CalendarDays, ChevronRight, UserRound, type LucideIcon } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { obterRanking, participarDoRanking } from '../../api/gamificacao';
import type { EstiloDoElo, ImpedimentoDoRanking, PeriodoDoRanking, PosicaoNoRanking } from '../../api/gamificacaoTipos';
import { nomeDaPatente, rotuloDaPosicao, TEXTO_DO_IMPEDIMENTO, textoDoRankingDoMes, textoDoXp } from '../../dominio/gamificacao';
import { FaixaDosElos } from '../../gamificacao/explicacao/FaixaDosElos';
import { useTema } from '../../tema/TemaProvider';
import { ALVO_TOQUE, espaco, fontes, RAIO_CONTROLE } from '../../tema/tokens';
import { Botao } from '../../ui/Botao';
import { Cartao } from '../../ui/Cartao';
import { textoDoErro } from '../../ui/erros';
import { Esqueleto } from '../../ui/Esqueleto';
import { MensagemErro } from '../../ui/Estados';
import { Escolha } from '../../ui/Escolha';
import { LinhaDeAcoes } from '../../ui/LinhaDeAcoes';
import { Patente } from '../../ui/Patente';
import { sobre } from '../../ui/sobre';
import { Texto } from '../../ui/Texto';
import { useCarregar } from '../../ui/useCarregar';
import { CHAVE_DO_MEU_PERFIL } from '../AvisoDoPerfil';
import { useHojeEmBrasilia } from '../useDiaDeHoje';

/** O que resolve cada impedimento, na Conta; `MENOR` não tem o que fazer. */
const SAIDA: Partial<Record<ImpedimentoDoRanking, { rotulo: string; Icone: LucideIcon; secao: string }>> = {
  SEM_DATA: { rotulo: 'Preencher data de nascimento', Icone: CalendarDays, secao: 'meus-dados' },
  RESERVADO: { rotulo: 'Abrir Meu perfil', Icone: UserRound, secao: CHAVE_DO_MEU_PERFIL },
};

interface Props { /** Id do usuário; a folha do perfil é de quem monta a tela. */ aoAbrirPerfil: (autorId: string) => void }

/** O ranking e, embaixo, "Todos os elos". */
export function RankingDeXp({ aoAbrirPerfil, estilo }: Props & { estilo?: EstiloDoElo }) {
  return (
    <View style={estilos.blocos}>
      {/* Trocou o próprio estilo: a lista é lida de novo. */}
      <Posicoes key={estilo} aoAbrirPerfil={aoAbrirPerfil} />
      <FaixaDosElos estilo={estilo} />
    </View>
  );
}

/**
 * As posições por XP: todo aluno elegível entra e pode sair; só quem participa vê. Quem não pode entrar lê o motivo que a API
 * mandou. Duas listas, ambas com o elo: a da temporada (ou da pré-temporada, quando a API diz) e a do XP ganho no mês.
 */
function Posicoes({ aoAbrirPerfil }: Props) {
  const hoje = useHojeEmBrasilia();
  const [visao, setVisao] = useState<PeriodoDoRanking>('TEMPORADA');
  /** Da última resposta: a falha apaga os dados, e o rótulo das opções não pode mudar junto. */
  const [preTemporada, setPreTemporada] = useState<boolean | null>(null);
  const leitura = useCarregar(`ranking:${visao}`, async () => {
    const resposta = await obterRanking(visao);
    setPreTemporada(resposta.preTemporada ?? false);
    return resposta;
  });
  const [mudando, setMudando] = useState(false);
  const [falha, setFalha] = useState<unknown>(null);
  const ranking = leitura.dados;
  const soDoMes = visao === 'MES';
  const daTemporada = preTemporada ? 'pré-temporada' : 'temporada';
  const titulo = soDoMes ? 'Quem mais ganhou XP no mês' : `Ranking da ${daTemporada}`;
  const visoes: { valor: PeriodoDoRanking; rotulo: string }[] = [
    { valor: 'TEMPORADA', rotulo: preTemporada ? 'Pré-temporada' : 'Temporada' }, { valor: 'MES', rotulo: 'Este mês' },
  ];
  const opcoes = <Escolha descricao="Período do ranking" opcoes={visoes} valor={visao} aoMudar={setVisao} distribuida="larguraToda" />;

  if (!ranking) {
    if (!leitura.erro) return <Esqueleto texto="Carregando o ranking" cartoes={1} />;
    const erro = <MensagemErro texto={textoDoErro(leitura.erro)} erro={leitura.erro} tentarDeNovo={leitura.recarregar} />;
    // Falhou ao trocar de lista: as opções continuam, para voltar.
    return preTemporada === null ? erro : <Cartao titulo={titulo}>{opcoes}{erro}</Cartao>;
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

  if (!ranking.podeParticipar) {
    const motivo = ranking.impedimentoDoRanking;
    const saida = motivo ? SAIDA[motivo] : undefined;
    return (
      <Cartao titulo={titulo}>
        <Texto>{TEXTO_DO_IMPEDIMENTO[motivo ?? 'MENOR']}</Texto>
        {saida ? (
          <LinhaDeAcoes>
            <Botao rotulo={saida.rotulo} Icone={saida.Icone} aoTocar={() => router.push({ pathname: '/aluno/conta', params: { secao: saida.secao } })} />
          </LinhaDeAcoes>
        ) : null}
      </Cartao>
    );
  }
  if (!ranking.participa) {
    return (
      <Cartao titulo={titulo}>
        <Texto>{`Você saiu do ranking. Ao participar, os colegas que também participam veem seu nome, seu elo e o XP que você ganhou na ${daTemporada} e no mês.`}</Texto>
        <Botao rotulo="Participar do ranking" carregando={mudando} aoTocar={() => void participar(true)} />
        {falhou}
      </Cartao>
    );
  }
  const voce = ranking.voce && !ranking.primeiros.some((p) => p.ehVoce) ? ranking.voce : null;
  return (
    <Cartao titulo={titulo}>
      {opcoes}
      {soDoMes ? <Texto variante="suave">{textoDoRankingDoMes(ranking.mes ?? hoje.slice(0, 7), !!preTemporada)}</Texto> : null}
      {leitura.dadosDeOutraChave ? <Esqueleto texto="Carregando o ranking" cartoes={1} /> : ranking.primeiros.length ? (
        <View role="list" aria-label="Posições" style={estilos.lista}>
          {[...ranking.primeiros, ...(voce ? [voce] : [])].map((p, i) => (
            <View key={p.autorId ?? i} role="listitem"><Posicao posicao={p} aoAbrirPerfil={aoAbrirPerfil} /></View>
          ))}
        </View>
      ) : <Texto variante="suave">{`Ninguém pontuou ${soDoMes ? 'neste mês' : `nesta ${daTemporada}`} ainda.`}</Texto>}
      {falhou}
      <Botao tipo="fantasma" rotulo="Sair do ranking" carregando={mudando} aoTocar={() => void participar(false)} />
    </Cartao>
  );
}

/** A linha inteira abre o perfil (o próprio também). */
function Posicao({ posicao: p, aoAbrirPerfil }: { posicao: PosicaoNoRanking } & Props) {
  const { cores } = useTema();
  const { autorId, patente, estiloDoElo } = p;
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={rotuloDaPosicao(p)} accessibilityHint="Abre o perfil na Comunidade." disabled={!autorId}
      onPress={() => autorId && aoAbrirPerfil(autorId)}
      style={(estado) => [estilos.linha, { backgroundColor: sobre(estado) ? cores.sobre : cores.superficie2, borderColor: p.ehVoce ? cores.bordaCampo : 'transparent' }]}>
      <Texto numerico style={estilos.numero}>{`${p.posicao}º`}</Texto>
      {/* O cinturão passa da caixa: a folga o separa do nome. */}
      {patente ? <View style={estilos.simbolo}><Patente patente={patente} estilo={estiloDoElo} tamanho={40} /></View> : null}
      <View style={estilos.quem}>
        <Texto style={estilos.nome} numberOfLines={1}>{p.ehVoce ? `${p.nome} (você)` : p.nome}</Texto>
        {patente ? <Texto variante="pequeno">{nomeDaPatente(patente)}</Texto> : null}
      </View>
      <Texto numerico>{textoDoXp(p.xp)}</Texto>
      <ChevronRight size={18} color={cores.textoSuave} aria-hidden />
    </Pressable>
  );
}

const estilos = StyleSheet.create({
  simbolo: { marginRight: espaco(0.5) },
  blocos: { gap: espaco(3) },
  lista: { gap: espaco(0.5) },
  linha: {
    flexDirection: 'row', alignItems: 'center', gap: espaco(1), minHeight: ALVO_TOQUE, paddingHorizontal: espaco(1.5), paddingVertical: espaco(1),
    borderWidth: 1, borderRadius: RAIO_CONTROLE,
  },
  numero: { minWidth: 32, fontFamily: fontes.semi },
  quem: { flex: 1, minWidth: 0 },
  nome: { fontFamily: fontes.semi },
});
