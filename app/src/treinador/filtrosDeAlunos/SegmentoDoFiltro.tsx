import { Check } from 'lucide-react-native';
import { StyleSheet, View } from 'react-native';

import { ToggleGroup, ToggleGroupItem } from '../../components/ui/toggle-group';
import { useTema } from '../../tema/TemaProvider';
import { ALVO_TOQUE, espaco, fontes, RAIO_CONTROLE } from '../../tema/tokens';
import { visualDoChip } from '../../ui/ChipsDeFiltro';
import { Texto } from '../../ui/Texto';

/**
 * Uma escolha curta do painel "Filtros de alunos" (Situação, Plano em uso, Cobrança): segmento na largura toda, com a
 * opção "Todos" à vista. O escolhido tem o MESMO desenho do chip marcado (`visualDoChip`: fundo tonal da ação, ✓ e
 * semibold), para o estado escolhido ser igual em todo o painel; os outros ficam na trilha, sem contorno. Grupo de rádio
 * da APG pelo primitivo do `Escolha` (setas entre as opções, uma parada de Tab); tocar no escolhido não o desmarca.
 */
export function SegmentoDoFiltro<T extends string>({ rotulo, opcoes, valor, aoMudar }: {
  rotulo: string; opcoes: readonly { valor: T; rotulo: string }[]; valor: T; aoMudar: (valor: T) => void;
}) {
  const { cores } = useTema();
  const indice = opcoes.findIndex((o) => o.valor === valor);
  return (
    <View style={estilos.grupo}>
      <Texto variante="rotulo" cor={cores.texto}>{rotulo}</Texto>
      <ToggleGroup type="single" role="radiogroup" accessibilityRole="radiogroup" accessibilityLabel={rotulo} value={String(indice)}
        onValueChange={(v) => { const o = v ? opcoes[Number(v)] : undefined; if (o) aoMudar(o.valor); }}
        style={[estilos.trilha, { backgroundColor: cores.superficie2 }]}>
        {opcoes.map((o, i) => {
          const marcado = i === indice;
          const v = visualDoChip(cores, marcado, false);
          return (
            <ToggleGroupItem key={o.valor} value={String(i)} role="radio" accessibilityRole="radio" accessibilityLabel={o.rotulo}
              accessibilityState={{ checked: marcado }}
              style={[estilos.opcao, marcado ? { backgroundColor: v.fundo, borderColor: v.borda } : estilos.solta]}>
              {marcado ? <Check size={16} color={v.texto} strokeWidth={2.5} aria-hidden /> : null}
              <Texto style={[estilos.texto, { color: marcado ? v.texto : cores.textoSuave, fontFamily: marcado ? fontes.semi : fontes.medio }]}>{o.rotulo}</Texto>
            </ToggleGroupItem>
          );
        })}
      </ToggleGroup>
    </View>
  );
}

const estilos = StyleSheet.create({
  grupo: { gap: espaco(1) },
  // A largura inline vence o `w-fit` que o grupo põe na web; uma fileira só, os segmentos na altura do maior.
  trilha: { width: '100%', alignSelf: 'stretch', flexDirection: 'row', flexWrap: 'nowrap', alignItems: 'stretch', gap: 2, padding: 3, borderRadius: RAIO_CONTROLE + 3 },
  opcao: {
    flexBasis: 0, flexGrow: 1, flexShrink: 1, minWidth: 0, height: 'auto', minHeight: ALVO_TOQUE, paddingHorizontal: espaco(0.75),
    borderRadius: RAIO_CONTROLE, borderWidth: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6,
  },
  solta: { backgroundColor: 'transparent', borderColor: 'transparent' },
  texto: { fontSize: 14, flexShrink: 1, paddingVertical: 4, textAlign: 'center' },
});
