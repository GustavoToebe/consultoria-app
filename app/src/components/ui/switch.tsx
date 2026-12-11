import * as Primitivo from '@rn-primitives/switch';
import { View } from 'react-native';
import { useTema } from '../../tema/TemaProvider';
import { coresDoInterruptor } from '../../ui/interruptor';
/**
 * Adaptado do RNR: alvo de 44 px, trilho flat e sem transições que ignorem movimento reduzido. Ligado usa a cor de
 * destaque do app (trilho `acao`, botão `sobreAcao`), em todos os temas.
 */
export function Switch(props: React.ComponentProps<typeof Primitivo.Root>) {
 const { cores } = useTema();
 const { trilho, botao, borda } = coresDoInterruptor(cores, !!props.checked, !!props.disabled);
 return <Primitivo.Root {...props} className="min-h-11 min-w-11 items-center justify-center focus-visible:outline-2 focus-visible:outline-ring">
  <View style={{ width: 40, height: 24, borderRadius: 8, padding: 2, borderWidth: 1, borderColor: borda, backgroundColor: trilho }}>
   <Primitivo.Thumb style={{width:18,height:18,borderRadius:6,backgroundColor:botao,transform:[{translateX:props.checked?16:0}]}} />
  </View>
 </Primitivo.Root>;
}
