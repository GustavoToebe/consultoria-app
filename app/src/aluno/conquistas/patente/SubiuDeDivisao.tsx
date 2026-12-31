import { useEffect, useRef } from 'react';
import { AccessibilityInfo, Platform, StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle, useDerivedValue } from 'react-native-reanimated';
import Svg from 'react-native-svg';

import type { EstiloDoElo, PatenteNova } from '../../../api/gamificacaoTipos';
import { fracaoDaBarra, TEMPOS_DA_DIVISAO, textoDaDivisao } from '../../../dominio/comemoracaoDaPatente';
import { entrando, macia, parte, pulo, raioDeDentro, saindo } from '../../../dominio/desenhoDaPatente';
import { progressoDaPatente } from '../../../dominio/gamificacao';
import { useTema } from '../../../tema/TemaProvider';
import { espaco, fontes } from '../../../tema/tokens';
import { tonsDaPatente } from '../../../ui/EnfeitesDaPatente';
import { DesenhoDaPatente, NumeroDaPatente, Patente, useArteDoElo } from '../../../ui/Patente';
import { Texto } from '../../../ui/Texto';
import { useMovimentoReduzido } from '../../../ui/useMovimentoReduzido';
import { vibrar } from '../../../ui/vibrar';
import { TrilhoDeXp } from './BarraDeXp';
import { cheio } from './pecas';
import { useRelogioDaCena } from './relogio';
import { BrilhoQuePassa } from './SimboloNovo';

const LADO = 80;
const DESENHO = '-50 -50 100 100';
const { enche, treme, troca, recomeca, fim } = TEMPOS_DA_DIVISAO;

/**
 * Subiu de divisão, no topo do cartão Conquistas: a barra enche, o símbolo treme e solta um anel de luz, o número troca com
 * um pulo e um brilho passa. Nada cai na tela. Com "Reduzir animações", só o resultado.
 */
export function SubiuDeDivisao({ nova, ganho = 0, aoMostrar }: { nova: PatenteNova & { estilo?: EstiloDoElo }; ganho?: number; aoMostrar: () => void }) {
  const { de, para, seguinte, xp, estilo } = nova;
  // Noutro estilo o número faz parte da arte: troca o símbolo inteiro.
  const comArte = useArteDoElo(estilo, para).arte !== null;
  const { cores, modo } = useTema();
  const parado = useMovimentoReduzido();
  const titulo = textoDaDivisao(para);
  const progresso = progressoDaPatente(xp, para, seguinte);
  const [saiu, chegou] = [fracaoDaBarra(xp - ganho, de), fracaoDaBarra(xp, para)];
  const { cena, vida } = useRelogioDaCena({ fim, marca: troca, parado, aoMarcar: vibrar.sucesso });
  // Uma vez, ao aparecer: avisa o leitor de tela (na web, o `status` de quem mostra; no Android, a região viva do cartão).
  const abertura = useRef({ titulo, aoMostrar });
  useEffect(() => {
    abertura.current.aoMostrar();
    if (Platform.OS === 'ios') AccessibilityInfo.announceForAccessibility(abertura.current.titulo);
  }, []);

  const fracao = useDerivedValue(() => {
    const t = cena.get();
    return t < troca ? saiu + (1 - saiu) * macia(parte(t, enche[0], enche[1] - enche[0])) : chegou * saindo(parte(t, recomeca[0], recomeca[1] - recomeca[0]));
  });
  const simbolo = useAnimatedStyle(() => {
    const t = cena.get();
    const forca = t < troca ? 2.5 * entrando(parte(t, treme[0], treme[1] - treme[0])) : 0;
    const salto = Math.sin(Math.PI * parte(t, troca, 0.4));
    return { transform: [{ translateX: Math.sin(t * 120) * forca }, { translateY: Math.cos(t * 101) * forca - 5 * salto }, { scale: 1 + 0.1 * salto }] };
  });
  const antigo = useAnimatedStyle(() => ({ opacity: cena.get() < troca ? 1 : 0 }));
  const novo = useAnimatedStyle(() => {
    const q = parte(cena.get(), troca, 0.4);
    return { opacity: Math.min(1, q * 5), transform: [{ scale: q < 1 ? 1 + 0.9 * (1 - pulo(q)) : 1 }] };
  });
  const anel = useAnimatedStyle(() => {
    const q = parte(cena.get(), troca, 0.6);
    return { opacity: q > 0 && q < 1 ? 1 - q : 0, transform: [{ scale: 0.8 + 0.5 * saindo(q) }] };
  });
  const numero = (patente: typeof para) => comArte ? <Patente patente={patente} estilo={estilo} tamanho={LADO} /> : <Svg width={LADO} height={LADO} viewBox={DESENHO}><NumeroDaPatente patente={patente} /></Svg>;
  return (
    <View testID="subiu-de-divisao" style={estilos.linha}>
      <View aria-hidden importantForAccessibility="no-hide-descendants" style={estilos.quadro}>
        <Animated.View style={[cheio, estilos.anel, { borderColor: tonsDaPatente(para.codigo, modo).luz }, anel]} />
        <Animated.View style={[estilos.quadro, simbolo]}>
          {comArte ? null : <Svg width={LADO} height={LADO} viewBox={DESENHO}><DesenhoDaPatente patente={para} semNumero /></Svg>}
          {parado ? null : <Animated.View style={[cheio, antigo]}>{numero(de)}</Animated.View>}
          <Animated.View style={[cheio, novo]}>{numero(para)}</Animated.View>
          {parado || comArte ? null : <BrilhoQuePassa centro={LADO / 2} raio={(raioDeDentro(para.codigo) * LADO) / 100} escala={LADO / 100} vida={vida} inicio={troca + 0.1} />}
        </Animated.View>
      </View>
      <View style={estilos.textos}>
        <Texto nivel={3} style={estilos.titulo}>{titulo}</Texto>
        <TrilhoDeXp fracao={fracao} valor={chegou} valorEmTexto={`${progresso.texto}.`} />
        <Texto variante="pequeno" numerico cor={cores.textoSuave}>{progresso.texto}</Texto>
      </View>
    </View>
  );
}

const estilos = StyleSheet.create({
  linha: { flexDirection: 'row', alignItems: 'center', gap: espaco(2) },
  quadro: { width: LADO, height: LADO },
  anel: { borderRadius: LADO / 2, borderWidth: 3 },
  textos: { flex: 1, minWidth: 0, gap: espaco(1) },
  titulo: { fontFamily: fontes.semi, fontSize: 18, lineHeight: 24 },
});
