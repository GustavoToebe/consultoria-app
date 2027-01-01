import { router } from 'expo-router';
import { ChevronRight } from 'lucide-react-native';
import { useEffect, useRef } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { ReduceMotion, ZoomIn } from 'react-native-reanimated';

import { marcarNovidadesVistas, obterResumoDaGamificacao } from '../../api/gamificacao';
import type { NovidadesDaGamificacao, PatenteNova, ResumoDaGamificacao } from '../../api/gamificacaoTipos';
import { TEMPOS_DA_DIVISAO, textoDaDivisao } from '../../dominio/comemoracaoDaPatente';
import { NOME_DA_RARIDADE, resumoDoXp, textoDoXp } from '../../dominio/gamificacao';
import { useTema } from '../../tema/TemaProvider';
import { espaco, fontes } from '../../tema/tokens';
import { Botao } from '../../ui/Botao';
import { Cartao } from '../../ui/Cartao';
import { Emblema } from '../../ui/Emblema';
import { Texto } from '../../ui/Texto';
import { useCarregar } from '../../ui/useCarregar';
import { useMovimentoReduzido } from '../../ui/useMovimentoReduzido';
import { vibrar } from '../../ui/vibrar';
import { BarraDeXp } from './patente/BarraDeXp';
import { ComemoracaoDaPatente } from './patente/ComemoracaoDaPatente';
import { SubiuDeDivisao } from './patente/SubiuDeDivisao';
import { useComemoracaoDaPatente } from './patente/useComemoracaoDaPatente';

/**
 * O que o treino rendeu, no "Mandou bem!": a patente que subiu (nova, em tela cheia; de divisão, no topo do cartão), a barra
 * enchendo com o XP do dia e os emblemas ainda não vistos. Primeiro a patente, depois os emblemas. Aparecem uma vez: depois
 * de mostrados são marcados como vistos. `chave` nula (sem internet ou com a fila ainda enviando) não busca; sem novidade ou
 * com falha, não ocupa lugar.
 */
export function Celebracao({ chave }: { chave: string | null }) {
  const { novidades, esperando, divisao, telaCheia, comemorou, fechar, aoMostrar } = useComemoracaoDaPatente(chave);
  // Sem o resumo (falhou) o cartão sai igual, sem a barra; ele espera a resposta para não crescer depois de aparecer.
  const resumo = useCarregar(chave, () => obterResumoDaGamificacao());
  const ganho = resumoDoXp(novidades?.xpDeHoje ?? []).total;
  const temOQueMostrar = !!novidades && (ganho > 0 || novidades.emblemas.length > 0 || novidades.conquistasAtualizadas || !!divisao);
  const pronto = temOQueMostrar && !esperando && !telaCheia && (!!resumo.dados || !!resumo.erro);
  return (
    <>
      <View role="status" aria-live="polite" style={estilos.soLeitor}>{pronto && divisao ? <Texto>{textoDaDivisao(divisao.para)}</Texto> : null}</View>
      <ComemoracaoDaPatente subida={telaCheia ? { ...telaCheia, xpDeHoje: ganho } : null} aoMostrar={aoMostrar} aoFechar={fechar} />
      {pronto ? <CartaoDasConquistas novidades={novidades} divisao={divisao} aoMostrarDivisao={aoMostrar} comemorou={comemorou} resumo={resumo.dados} /> : null}
    </>
  );
}

function CartaoDasConquistas({ novidades, divisao, aoMostrarDivisao, comemorou, resumo }: {
  novidades: NovidadesDaGamificacao; divisao: PatenteNova | null; aoMostrarDivisao: () => void; comemorou: boolean; resumo?: ResumoDaGamificacao;
}) {
  const { cores } = useTema();
  const reduzido = useMovimentoReduzido();
  const avisar = novidades.emblemas.length > 0 || novidades.conquistasAtualizadas;
  const avisado = useRef(false);
  useEffect(() => {
    if (!avisar || avisado.current) return;
    avisado.current = true;
    // Uma vibração só: a da patente, quando ela subiu.
    if (novidades.emblemas.length && !comemorou) vibrar.sucesso();
    // Falhou: continuam como novos e aparecem na tela de conquistas.
    void marcarNovidadesVistas().catch(() => undefined);
  }, [avisar, comemorou, novidades]);

  const xp = resumoDoXp(novidades.xpDeHoje);
  const espera = 150 + (divisao ? TEMPOS_DA_DIVISAO.fim * 1000 : 0);
  return (
    <Cartao titulo="Conquistas">
      <View accessibilityLiveRegion="polite" style={estilos.pilha}>
        {divisao ? <SubiuDeDivisao nova={divisao} ganho={xp.total} aoMostrar={aoMostrarDivisao} /> : null}
        {!divisao && resumo?.ativa && xp.total ? <BarraDeXp patente={resumo.patente} estilo={resumo.estiloDoElo} seguinte={resumo.seguinte} xp={resumo.xp} ganho={xp.total} /> : null}
        {novidades.conquistasAtualizadas ? <Texto>Suas conquistas foram atualizadas.</Texto> : null}
        {xp.total ? (
          <View style={estilos.xp}>
            <Texto numerico style={estilos.total}>{`+${textoDoXp(xp.total)} hoje`}</Texto>
            {xp.linhas.map((l) => <Texto key={l.texto} variante="suave" numerico>{`${l.texto} · ${textoDoXp(l.pontos)}`}</Texto>)}
          </View>
        ) : null}
        {novidades.emblemas.map((e, i) => (
          <View key={e.tipo} style={estilos.linha}>
            <Animated.View entering={reduzido ? undefined : ZoomIn.duration(320).delay(espera + i * 120).reduceMotion(ReduceMotion.System)}>
              <Emblema face={e} tamanho={72} />
            </Animated.View>
            <View style={estilos.textos}>
              <Texto style={estilos.titulo}>{e.titulo}</Texto>
              <Texto variante="pequeno" cor={cores.conquista}>{`Emblema novo · ${NOME_DA_RARIDADE[e.raridade]}`}</Texto>
              <Texto variante="pequeno">{e.descricao}</Texto>
            </View>
          </View>
        ))}
      </View>
      <Botao tipo="fantasma" Icone={ChevronRight} rotulo="Ver conquistas" aoTocar={() => router.push('/aluno/conquistas')} />
    </Cartao>
  );
}

const estilos = StyleSheet.create({
  soLeitor: { position: 'absolute', width: 1, height: 1, overflow: 'hidden', opacity: 0 },
  pilha: { gap: espaco(2) },
  xp: { gap: 2 },
  total: { fontFamily: fontes.semi, fontSize: 24, lineHeight: 30 },
  linha: { flexDirection: 'row', alignItems: 'center', gap: espaco(2) },
  textos: { flex: 1, minWidth: 0, gap: 2 },
  titulo: { fontFamily: fontes.semi },
});
