import { router } from 'expo-router';
import { CalendarDays, ChevronLeft, ChevronRight, UserRound, type LucideIcon } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { obterRanking, participarDoRanking } from '../../api/gamificacao';
import type { ImpedimentoDoRanking, PeriodoDoRanking, PosicaoNoRanking } from '../../api/gamificacaoTipos';
import { mesVizinho, nomeDaPatente, nomeDoMes, rotuloDaPosicao, TEXTO_DO_IMPEDIMENTO, textoDoMesSemElo, textoDoXp } from '../../dominio/gamificacao';
import { FaixaDosElos } from '../../gamificacao/explicacao/FaixaDosElos';
import { useTema } from '../../tema/TemaProvider';
import { ALVO_TOQUE, espaco, fontes, RAIO_CONTROLE } from '../../tema/tokens';
import { Botao } from '../../ui/Botao';
import { Cartao } from '../../ui/Cartao';
import { textoDoErro } from '../../ui/erros';
import { Esqueleto } from '../../ui/Esqueleto';
import { MensagemErro } from '../../ui/Estados';
import { Escolha } from '../../ui/Escolha';
import { IconeBotao } from '../../ui/IconeBotao';
import { LinhaDeAcoes } from '../../ui/LinhaDeAcoes';
import { Patente } from '../../ui/Patente';
import { sobre } from '../../ui/sobre';
import { Texto } from '../../ui/Texto';
import { useCarregar } from '../../ui/useCarregar';
import { CHAVE_DO_MEU_PERFIL } from '../AvisoDoPerfil';
import { useHojeEmBrasilia } from '../useDiaDeHoje';

const VISOES: { valor: PeriodoDoRanking; rotulo: string }[] = [{ valor: 'TEMPORADA', rotulo: 'Temporada' }, { valor: 'MES', rotulo: 'Este mês' }];

/** O que resolve cada impedimento, na Conta; `MENOR` não tem o que fazer. */
const SAIDA: Partial<Record<ImpedimentoDoRanking, { rotulo: string; Icone: LucideIcon; secao: string }>> = {
  SEM_DATA: { rotulo: 'Preencher data de nascimento', Icone: CalendarDays, secao: 'meus-dados' },
  RESERVADO: { rotulo: 'Abrir Meu perfil', Icone: UserRound, secao: CHAVE_DO_MEU_PERFIL },
};

interface Props { /** Id do usuário; a folha do perfil é de quem monta a tela. */ aoAbrirPerfil: (autorId: string) => void }

/** O ranking e, embaixo, "Todos os elos". */
export function RankingDeXp({ aoAbrirPerfil }: Props) {
  return (
    <View style={estilos.blocos}>
      <Posicoes aoAbrirPerfil={aoAbrirPerfil} />
      <FaixaDosElos />
    </View>
  );
}

/**
 * As posições por XP: todo aluno elegível entra e pode sair; só quem participa vê. Quem não pode entrar lê o motivo que a API
 * mandou. Pede sempre o da temporada: se a API responde com o do mês, vale a regra permanente e a tela é a dos
 * meses, com as setas; se responde com o da temporada, as opções são "Temporada" e "Este mês", sem voltar a mês de outra regra.
 * No "Este mês" da temporada é outra disputa: a linha vai sem o elo.
 */
function Posicoes({ aoAbrirPerfil }: Props) {
  const hoje = useHojeEmBrasilia();
  const mesAtual = hoje.slice(0, 7);
  const [visao, setVisao] = useState<PeriodoDoRanking>('TEMPORADA');
  /** Escolhido nas setas da regra permanente; nulo = ainda não mexeu. */
  const [mes, setMes] = useState<string | null>(null);
  const periodo = mes ? 'MES' : visao;
  const leitura = useCarregar(`ranking:${periodo}:${mes ?? ''}`, () => obterRanking({ periodo, mes }));
  const [mudando, setMudando] = useState(false);
  const [falha, setFalha] = useState<unknown>(null);
  const ranking = leitura.dados;
  const porTemporada = !mes && (visao === 'MES' || leitura.dadosDeOutraChave || ranking?.periodo === 'TEMPORADA');
  const soDoMes = porTemporada && visao === 'MES';
  const titulo = soDoMes ? 'Quem mais ganhou XP no mês' : porTemporada ? 'Ranking da temporada' : 'Ranking do mês';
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
        <Texto>{`Você saiu do ranking. Ao participar, os colegas que também participam veem seu nome, seu elo e o XP que você ganhou ${porTemporada ? 'na temporada e no mês' : 'no mês'}.`}</Texto>
        <Botao rotulo="Participar do ranking" carregando={mudando} aoTocar={() => void participar(true)} />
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
      {soDoMes ? <Texto variante="suave">{textoDoMesSemElo(mesNaTela)}</Texto> : null}
      {leitura.dadosDeOutraChave ? <Esqueleto texto="Carregando o ranking" cartoes={1} /> : ranking.primeiros.length ? (
        <View role="list" aria-label="Posições" style={estilos.lista}>
          {[...ranking.primeiros, ...(voce ? [voce] : [])].map((p, i) => (
            <View key={p.autorId ?? i} role="listitem"><Posicao posicao={soDoMes ? { ...p, patente: undefined } : p} aoAbrirPerfil={aoAbrirPerfil} /></View>
          ))}
        </View>
      ) : <Texto variante="suave">{porTemporada && !soDoMes ? 'Ninguém pontuou nesta temporada ainda.' : 'Ninguém pontuou neste mês ainda.'}</Texto>}
      {falhou}
      <Botao tipo="fantasma" rotulo="Sair do ranking" carregando={mudando} aoTocar={() => void participar(false)} />
    </Cartao>
  );
}

/** A linha inteira abre o perfil (o próprio também). */
function Posicao({ posicao: p, aoAbrirPerfil }: { posicao: PosicaoNoRanking } & Props) {
  const { cores } = useTema();
  const { autorId, patente } = p;
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={rotuloDaPosicao(p)} accessibilityHint="Abre o perfil na Comunidade." disabled={!autorId}
      onPress={() => autorId && aoAbrirPerfil(autorId)}
      style={(estado) => [estilos.linha, { backgroundColor: sobre(estado) ? cores.sobre : cores.superficie2, borderColor: p.ehVoce ? cores.bordaCampo : 'transparent' }]}>
      <Texto numerico style={estilos.numero}>{`${p.posicao}º`}</Texto>
      {patente ? <Patente patente={patente} tamanho={32} /> : null}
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
  blocos: { gap: espaco(3) },
  mes: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: espaco(1) },
  nomeDoMes: { flex: 1, textAlign: 'center', fontFamily: fontes.semi },
  lista: { gap: espaco(0.5) },
  linha: {
    flexDirection: 'row', alignItems: 'center', gap: espaco(1), minHeight: ALVO_TOQUE, paddingHorizontal: espaco(1.5), paddingVertical: espaco(1),
    borderWidth: 1, borderRadius: RAIO_CONTROLE,
  },
  numero: { minWidth: 32, fontFamily: fontes.semi },
  quem: { flex: 1, minWidth: 0 },
  nome: { fontFamily: fontes.semi },
});
