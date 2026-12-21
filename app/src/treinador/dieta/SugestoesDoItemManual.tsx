import { Search } from 'lucide-react-native';
import { StyleSheet, View } from 'react-native';

import type { Alimento } from '../../api/tipos';
import { tituloDaSugestao } from '../../dominio/sugestaoDeAlimento';
import { useTema } from '../../tema/TemaProvider';
import { espaco, RAIO_CONTROLE } from '../../tema/tokens';
import { Botao } from '../../ui/Botao';
import { Texto } from '../../ui/Texto';
import { kcalNaTela } from '../../ui/ValoresDaDieta';

/**
 * "Parece com um alimento da biblioteca" (A2 de 21/12): sob o nome de um item manual, os alimentos da biblioteca que
 * combinam com o que foi digitado (`sugestoesDaBiblioteca`). "Usar este alimento" liga o item a ele (kcal e macros vêm
 * da biblioteca pela quantidade); sem escolher, o item segue manual e sem valor, nunca com número inventado.
 */
export function SugestoesDoItemManual({ sugestoes, aoUsar }: { sugestoes: readonly Alimento[]; aoUsar: (a: Alimento) => void }) {
  const { cores } = useTema();
  if (sugestoes.length === 0) return null;
  return (
    <View testID="sugestoes-da-biblioteca" style={[estilos.caixa, { backgroundColor: cores.superficie, borderColor: cores.borda }]}>
      <View style={estilos.titulo}>
        <Search size={16} color={cores.textoSuave} strokeWidth={2.25} aria-hidden />
        <Texto variante="rotulo">{tituloDaSugestao(sugestoes.length)}</Texto>
      </View>
      {sugestoes.map((a) => (
        <View key={a.id} testID="sugestao-da-biblioteca" style={estilos.linha}>
          <View style={estilos.nome}>
            <Texto numberOfLines={2}>{a.nome}</Texto>
            <Texto variante="pequeno" cor="suave">{`Por ${a.baseQuantidade} ${a.baseUnidade} · ${a.kcal === null ? 'sem kcal' : `${kcalNaTela(a.kcal)} kcal`}`}</Texto>
          </View>
          <Botao rotulo="Usar este alimento" rotuloAcessivel={`Usar este alimento: ${a.nome}`} tipo="secundario" tamanho="pequeno" aoTocar={() => aoUsar(a)} />
        </View>
      ))}
    </View>
  );
}

const estilos = StyleSheet.create({
  caixa: { borderWidth: 1, borderRadius: RAIO_CONTROLE, padding: espaco(1.5), gap: espaco(1) },
  titulo: { flexDirection: 'row', alignItems: 'center', gap: espaco(0.75) },
  linha: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: espaco(1) },
  nome: { flex: 1, minWidth: 160, gap: 2 },
});
