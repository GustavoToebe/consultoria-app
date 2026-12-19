import { useEffect, useState } from 'react';
import { View } from 'react-native';
import Animated, { cancelAnimation, useAnimatedStyle, useSharedValue, withRepeat, withTiming } from 'react-native-reanimated';
import { useTema } from '../tema/TemaProvider';
import { useMovimentoReduzido } from './useMovimentoReduzido';
/** Quanto o esqueleto espera para aparecer (texto D2, 15/12): o que chega antes disso não pisca o carregamento. */
export const ESPERA_DO_ESQUELETO = 200;
/**
 * Carregamento de conteúdo: formas sólidas, sem gradiente nem mudança de tamanho. Nos primeiros `ESPERA_DO_ESQUELETO` ms
 * ocupa o lugar invisível (o leitor de tela já ouve "carregando"; a altura não pula quando aparece).
 */
export function Esqueleto({ texto = 'Carregando conteúdo', cartoes = 3 }: {texto?:string;cartoes?:number}) {
 const { cores } = useTema();
 const reduzido = useMovimentoReduzido();
 const opacidade = useSharedValue(1);
 const [visivel, setVisivel] = useState(false);
 useEffect(() => {
  const relogio = setTimeout(() => setVisivel(true), ESPERA_DO_ESQUELETO);
  return () => clearTimeout(relogio);
 }, []);
 useEffect(() => {
  opacidade.set(reduzido ? 1 : withRepeat(withTiming(0.5, {duration:900}), -1, true));
  return () => cancelAnimation(opacidade);
 }, [reduzido, opacidade]);
 const estilo = useAnimatedStyle(() => ({opacity:opacidade.get()}));
 return <View style={visivel ? undefined : {opacity:0}}><Animated.View accessibilityRole="progressbar" accessibilityLabel={texto} style={[{gap:16}, estilo]}>
  {Array.from({length:cartoes}, (_,i) => <View key={i} style={{gap:16,padding:16,borderWidth:1,borderColor:cores.divisor,borderRadius:12}}>
   <View style={{height:16,width:'60%',borderRadius:8,backgroundColor:cores.superficie2}} />
   <View style={{height:44,borderRadius:8,backgroundColor:cores.superficie2}} />
   <View style={{height:16,width:'80%',borderRadius:8,backgroundColor:cores.superficie2}} />
  </View>)}
 </Animated.View></View>;
}
