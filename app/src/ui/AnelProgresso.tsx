import { useEffect } from 'react';
import { View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';
import Animated, { useAnimatedProps, useSharedValue, withTiming } from 'react-native-reanimated';
import { useTema } from '../tema/TemaProvider';
import { useMovimentoReduzido } from './useMovimentoReduzido';
const Circulo = Animated.createAnimatedComponent(Circle);
export function AnelProgresso({ proporcao, rotulo, tamanho = 64, duracao = 400, cor, trilho, espessura = 6 }: {proporcao:number;rotulo:string;tamanho?:number;duracao?:number;/** Padrão `sucesso`; os créditos do assistente mudam com o que resta. */cor?:string;/** Cor do trilho; padrão `superficie2`. */trilho?:string;espessura?:number}) {
 const {cores} = useTema();
 const reduzido = useMovimentoReduzido();
 const progresso = useSharedValue(0);
 const alvo = Math.max(0, Math.min(1, proporcao));
 const raio=(tamanho-espessura-2)/2, perimetro=2*Math.PI*raio;
 // Anel pequeno: ponta reta (a redonda cobria a folga) e pelo menos 2,5 px de folga e de arco, para 98% não parecer cheio nem 1% vazio.
 const pequeno = tamanho < 32, minimo = 2.5/perimetro;
 const arco = pequeno && alvo > 0 && alvo < 1 ? Math.max(minimo, Math.min(1-minimo, alvo)) : alvo;
 useEffect(() => { progresso.set(reduzido ? arco : withTiming(arco,{duration:duracao})); },[arco,duracao,reduzido,progresso]);
 const props=useAnimatedProps(()=>({strokeDashoffset:perimetro*(1-progresso.get())}));
 return <View accessible accessibilityLabel={rotulo} accessibilityRole="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(alvo*100)}>
  <Svg width={tamanho} height={tamanho} aria-hidden>
   <Circle cx={tamanho/2} cy={tamanho/2} r={raio} stroke={trilho ?? cores.superficie2} strokeWidth={espessura} fill="none" />
   <Circulo animatedProps={props} cx={tamanho/2} cy={tamanho/2} r={raio} stroke={cor ?? cores.sucesso} strokeWidth={espessura} fill="none" strokeDasharray={[perimetro,perimetro]} strokeLinecap={pequeno ? 'butt' : 'round'} rotation={-90} origin={`${tamanho/2}, ${tamanho/2}`} />
  </Svg>
 </View>;
}
