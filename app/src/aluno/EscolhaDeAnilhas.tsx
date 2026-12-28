import { X } from 'lucide-react-native';
import { StyleSheet, View } from 'react-native';

import { ANILHAS_POR_SUPORTE_MAXIMO, comAnilha, type AnilhaNoSuporte } from '../dominio/aparelho';
import { ANILHAS_COMUNS } from '../dominio/cargasPossiveis';
import { numeroParaTela } from '../dominio/formatos';
import { useTema } from '../tema/TemaProvider';
import { espaco } from '../tema/tokens';
import { Botao } from '../ui/Botao';
import { IconeBotao } from '../ui/IconeBotao';
import { Texto } from '../ui/Texto';
import { OutroPeso } from './conta/FolhaMinhaAcademia';

/**
 * Uma lista de anilhas (kg): cada toque num peso põe mais uma, o ✕ tira uma. Os pesos são os da Minha academia ou, sem ela, os
 * comuns. Usada nos suportes do aparelho e no adicional da carga extra. `de` diz de onde são ("do suporte 1, lado esquerdo").
 */
export function EscolhaDeAnilhas({ anilhas, de, aoMudar }: { anilhas: AnilhaNoSuporte[]; de: string; aoMudar: (anilhas: AnilhaNoSuporte[]) => void }) {
  const { preferencias } = useTema();
  const pesos = preferencias.academia?.anilhasKg.length ? preferencias.academia.anilhasKg : ANILHAS_COMUNS;
  const cheio = anilhas.length >= ANILHAS_POR_SUPORTE_MAXIMO;
  const mudar = (kg: number, delta: 1 | -1) => aoMudar(comAnilha({ nome: '', anilhas }, kg, delta).anilhas);
  return (
    <>
      <View style={estilos.chips}>
        {/* No teto de pesos diferentes, só os que já estão na lista ainda somam (o "Outra anilha" diz o limite). */}
        {pesos.filter((kg) => !cheio || anilhas.some((a) => a.kg === kg)).map((kg) => (
          <Botao key={kg} rotulo={`+ ${numeroParaTela(kg)}`} rotuloAcessivel={`Adicionar anilha de ${numeroParaTela(kg)} kg ${de}`} tipo="secundario" tamanho="pequeno"
            aoTocar={() => mudar(kg, 1)} />
        ))}
      </View>
      <OutroPeso rotulo={`Outra anilha ${de}`} lista={anilhas.map((a) => a.kg)} maximo={ANILHAS_POR_SUPORTE_MAXIMO} aoAdicionar={(kg) => mudar(kg, 1)} />
      {anilhas.map((a) => (
        <View key={a.kg} style={estilos.linha}>
          <Texto numerico style={estilos.texto}>{a.quantidade} × {numeroParaTela(a.kg)} kg</Texto>
          <IconeBotao Icone={X} rotulo={`Tirar uma anilha de ${numeroParaTela(a.kg)} kg ${de}`} aoTocar={() => mudar(a.kg, -1)} />
        </View>
      ))}
    </>
  );
}

const estilos = StyleSheet.create({
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: espaco(1) },
  linha: { flexDirection: 'row', alignItems: 'center', gap: espaco(1) },
  texto: { flex: 1, minWidth: 0 },
});
