import { X } from 'lucide-react-native';
import { Pressable, StyleSheet, View } from 'react-native';

import type { ChipDoRascunho } from '../../dominio/filtrosDeAlunos';
import { useTema } from '../../tema/TemaProvider';
import { ALVO_TOQUE, espaco, RAIO_CONTROLE } from '../../tema/tokens';
import { Botao } from '../../ui/Botao';
import { sobre } from '../../ui/sobre';
import { Texto } from '../../ui/Texto';

/**
 * Topo do painel "Filtros de alunos": o que está marcado no rascunho agora, um chip por valor com ✕ (tira só aquele, ainda
 * no rascunho) e "Limpar tudo". Mesmo desenho das etiquetas do "Filtrando:" da página (`ui/BarraDeFiltros`), que mostram
 * o aplicado; aqui é o que vai ser aplicado no "Mostrar N". Sem nada marcado, não aparece.
 */
export function ChipsDoRascunho({ chips, aoTirar, aoLimpar }: { chips: readonly ChipDoRascunho[]; aoTirar: (chave: string) => void; aoLimpar: () => void }) {
  const { cores } = useTema();
  if (chips.length === 0) return null;
  return (
    <View style={estilos.linha}>
      <View style={[estilos.linha, estilos.chips]} role="group" aria-label="Filtros escolhidos">
        {chips.map((c) => (
          <Pressable key={c.chave} accessibilityRole="button" accessibilityLabel={`Tirar filtro: ${c.texto}`} onPress={() => aoTirar(c.chave)}
            style={(e) => [estilos.chip, { borderColor: cores.bordaCampo, backgroundColor: sobre(e) ? cores.superficie3 : cores.superficie2 }]}>
            <Texto variante="pequeno" cor={cores.texto} style={estilos.texto}>{c.texto}</Texto>
            <X size={14} color={cores.texto} strokeWidth={2.5} aria-hidden />
          </Pressable>
        ))}
      </View>
      <Botao rotulo="Limpar tudo" tipo="fantasma" aoTocar={aoLimpar} />
    </View>
  );
}

const estilos = StyleSheet.create({
  linha: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: espaco(1) },
  chips: { flexShrink: 1, maxWidth: '100%' },
  chip: {
    minHeight: ALVO_TOQUE, flexDirection: 'row', alignItems: 'center', gap: espaco(0.75), paddingHorizontal: espaco(1.25),
    borderWidth: 1, borderRadius: RAIO_CONTROLE, maxWidth: '100%',
  },
  texto: { flexShrink: 1 },
});
