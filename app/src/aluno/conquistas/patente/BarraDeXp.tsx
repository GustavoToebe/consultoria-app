import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { cancelAnimation, Easing, ReduceMotion, useAnimatedStyle, useSharedValue, withDelay, withRepeat, withTiming, type SharedValue } from 'react-native-reanimated';

import type { EstiloDoElo, PatenteDoAluno } from '../../../api/gamificacaoTipos';
import { faltaPouco, fracaoDaBarra, TEMPO_DA_BARRA } from '../../../dominio/comemoracaoDaPatente';
import { nomeDaPatente, progressoDaPatente, textoDoXp } from '../../../dominio/gamificacao';
import { useTema } from '../../../tema/TemaProvider';
import { espaco, fontes } from '../../../tema/tokens';
import { Patente } from '../../../ui/Patente';
import { Texto } from '../../../ui/Texto';
import { useMovimentoReduzido } from '../../../ui/useMovimentoReduzido';

/** O trilho com o cheio que escorrega: só o transform muda e a ponta continua redonda. `fracao` vai de 0 a 1. */
export function TrilhoDeXp({ fracao, valor, valorEmTexto }: { fracao: SharedValue<number>; valor: number; valorEmTexto: string }) {
  const { cores } = useTema();
  const estilo = useAnimatedStyle(() => ({ transform: [{ translateX: `${(fracao.get() - 1) * 100}%` }] }));
  return (
    <View role="progressbar" aria-label="Progresso até o próximo elo" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(valor * 100)}
      aria-valuetext={valorEmTexto} style={[estilos.trilho, { backgroundColor: cores.faixaForte }]}>
      <Animated.View style={[estilos.cheio, { backgroundColor: cores.conquista }, estilo]} />
    </View>
  );
}

const MS = TEMPO_DA_BARRA * 1000;

/**
 * A patente e a barra em todo treino, no "Mandou bem!": sai de onde estava antes do XP de hoje e enche até agora, com o
 * ganho subindo ao lado. Faltando até 20 XP, a barra pulsa devagar e o texto avisa.
 */
export function BarraDeXp({ patente, estilo, seguinte, xp, ganho }: { patente: PatenteDoAluno; estilo?: EstiloDoElo; seguinte?: PatenteDoAluno | null; xp: number; ganho: number }) {
  const reduzido = useMovimentoReduzido();
  const [antes, agora] = [fracaoDaBarra(xp - ganho, patente), fracaoDaBarra(xp, patente)];
  const quase = faltaPouco(xp, patente, seguinte);
  const pulsa = !!quase && !reduzido;
  const fracao = useSharedValue(reduzido ? agora : antes);
  const subida = useSharedValue(reduzido ? 1 : 0);
  const pulso = useSharedValue(1);
  useEffect(() => {
    if (reduzido) return;
    fracao.set(withTiming(agora, { duration: MS, easing: Easing.out(Easing.cubic), reduceMotion: ReduceMotion.Never }));
    subida.set(withTiming(1, { duration: MS * 1.75, easing: Easing.out(Easing.cubic), reduceMotion: ReduceMotion.Never }));
  }, [reduzido, agora, fracao, subida]);
  useEffect(() => {
    if (!pulsa) return;
    pulso.set(withDelay(MS, withRepeat(withTiming(0.5, { duration: 900, easing: Easing.inOut(Easing.sin), reduceMotion: ReduceMotion.Never }), -1, true, undefined, ReduceMotion.Never)));
    return () => { cancelAnimation(pulso); pulso.set(1); };
  }, [pulsa, pulso]);
  const opacidade = useAnimatedStyle(() => ({ opacity: pulso.get() }));
  const mais = useAnimatedStyle(() => {
    const q = subida.get();
    return { opacity: q < 0.15 ? q / 0.15 : q > 0.75 ? (1 - q) / 0.25 : 1, transform: [{ translateY: 10 - 20 * q }] };
  });
  const texto = quase ?? progressoDaPatente(xp, patente, seguinte).texto;
  const nome = nomeDaPatente(patente);
  return (
    <View style={estilos.linha}>
      <Patente patente={patente} estilo={estilo} tamanho={48} />
      <View style={estilos.textos}>
        <View style={estilos.topo}>
          <Texto style={estilos.nome}>{nome}</Texto>
          {ganho > 0 && !reduzido ? (
            <Animated.View aria-hidden importantForAccessibility="no-hide-descendants" style={mais}><Texto numerico style={estilos.nome}>{`+${textoDoXp(ganho)}`}</Texto></Animated.View>
          ) : null}
        </View>
        <Animated.View style={opacidade}><TrilhoDeXp fracao={fracao} valor={agora} valorEmTexto={`${nome}. ${texto}.`} /></Animated.View>
        <Texto variante="pequeno" numerico>{texto}</Texto>
      </View>
    </View>
  );
}

const estilos = StyleSheet.create({
  trilho: { height: 6, borderRadius: 3, overflow: 'hidden' },
  cheio: { width: '100%', height: '100%', borderRadius: 3 },
  linha: { flexDirection: 'row', alignItems: 'center', gap: espaco(2) },
  textos: { flex: 1, minWidth: 0, gap: espaco(0.5) },
  topo: { flexDirection: 'row', justifyContent: 'space-between', gap: espaco(1) },
  nome: { fontFamily: fontes.semi },
});
