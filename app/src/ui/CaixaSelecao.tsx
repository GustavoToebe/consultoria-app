import { Check } from 'lucide-react-native';
import type { ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { escalar } from '../dominio/preferencias';
import { useTema } from '../tema/TemaProvider';
import { ALVO_TOQUE, espaco, RAIO_CONTROLE } from '../tema/tokens';
import { coresDoDesabilitado } from './desabilitado';
import { Texto } from './Texto';
/**
 * `desabilitado` apaga a caixa e não deixa mudar; o `ajuda` é onde cabe o motivo ("Disponível em outro plano"). O texto
 * da opção usa o corpo, como as escolhas únicas: no `rotulo` (pequeno e cinza) parecia opção desativada. `marca` é um enfeite
 * antes do texto (a bolinha da modalidade), fora do nome acessível. `emCartao`: dentro de um cartão que já tem moldura, sem a dela;
 * o número é quantas linhas a `ajuda` guarda, para a frase dar lugar ao motivo sem mudar a altura.
 * `semMoldura`: numa linha de campos (o "Dia inteiro" da Agenda), só a caixa e o texto, com o alvo de 44.
 */
export function CaixaSelecao({rotulo,ajuda,marcado,aoMudar,desabilitado,marca,emCartao,semMoldura}:{rotulo:string;ajuda?:string;marcado:boolean;aoMudar:(valor:boolean)=>void;desabilitado?:boolean;marca?:ReactNode;semMoldura?:boolean;emCartao?:1|2}) {
  const {cores,fatorTexto}=useTema();
  const cinza=coresDoDesabilitado(cores);
  return <Pressable accessibilityRole="checkbox" accessibilityLabel={rotulo} accessibilityState={{checked:marcado,disabled:!!desabilitado}} aria-checked={marcado} aria-disabled={!!desabilitado} accessibilityHint={desabilitado?ajuda:undefined}
    disabled={desabilitado} onPress={()=>aoMudar(!marcado)} style={({pressed})=>[estilos.linha,semMoldura?[estilos.semMoldura,{backgroundColor:pressed?cores.sobre:'transparent'}]:emCartao?[estilos.emCartao,{backgroundColor:pressed?cores.sobre:'transparent'}]:{backgroundColor:desabilitado?cinza.fundo:pressed?cores.sobre:cores.superficie2,borderColor:cores.divisor}]}>
    <View style={[estilos.caixa,{backgroundColor:desabilitado?(marcado?cinza.texto:cinza.fundo):marcado?cores.texto:cores.campo,borderColor:desabilitado?cinza.borda:marcado?cores.texto:cores.bordaCampo}]}>{marcado?<Check size={18} color={desabilitado?cinza.fundo:cores.fundo}/>:null}</View>
    {marca}<View style={estilos.textos}><Texto cor={desabilitado?cinza.texto:undefined}>{rotulo}</Texto>{ajuda?<Texto variante="pequeno" style={emCartao?{minHeight:emCartao*escalar(18,fatorTexto)}:undefined}>{ajuda}</Texto>:null}</View>
  </Pressable>;
}
const estilos=StyleSheet.create({linha:{flexDirection:'row',alignItems:'center',gap:espaco(1.5),padding:espaco(1.5),minHeight:48,borderWidth:1,borderRadius:RAIO_CONTROLE},emCartao:{alignItems:'flex-start',padding:0,borderWidth:0},semMoldura:{gap:espaco(1),padding:0,paddingRight:espaco(0.5),minHeight:ALVO_TOQUE,borderWidth:0},caixa:{width:24,height:24,borderWidth:1,borderRadius:4,alignItems:'center',justifyContent:'center'},textos:{flex:1,gap:4}});
