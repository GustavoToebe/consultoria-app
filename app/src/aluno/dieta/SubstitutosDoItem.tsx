import { ArrowLeftRight, ChevronDown, ChevronUp } from 'lucide-react-native';
import { useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import type { SubstitutoDieta } from '../../api/tipos';
import { textoDoSubstituto } from '../../dominio/substitutos';
import { useTema } from '../../tema/TemaProvider';
import { ALVO_TOQUE, espaco, RAIO_CONTROLE } from '../../tema/tokens';
import { sobre } from '../../ui/sobre';
import { Texto } from '../../ui/Texto';

/**
 * "Pode trocar por (N)" embaixo do alimento na dieta do aluno (D3, lote 3A): um chip que abre a lista dos substitutos com a
 * quantidade equivalente ("Macarrão · 110 g"). Nome e quantidade; a kcal ("· 154 kcal") só quando o modo de exibição da dieta
 * mostra kcal (`comKcal`) e o substituto a tem gravada; nunca macros. Não soma em nada (é só alternativa).
 * Disclosure (APG): `aria-expanded` no botão. Sem substitutos, nada aparece. `acao` (marcação da dieta, 18/12): o "Comi o
 * substituto" ao lado do chip, na mesma linha (desce para a de baixo se faltar espaço).
 */
export function SubstitutosDoItem({ substitutos, nome, comKcal, acao }: { substitutos: SubstitutoDieta[] | undefined; nome: string; comKcal: boolean; acao?: ReactNode }) {
  const { cores } = useTema();
  const [aberto, setAberto] = useState(false);
  if (!substitutos?.length) return null;
  const Seta = aberto ? ChevronUp : ChevronDown;
  return (
    <View style={estilos.bloco}>
      <View style={estilos.linha}>
        <Pressable accessibilityRole="button" accessibilityLabel={`Pode trocar ${nome} por ${substitutos.length} ${substitutos.length === 1 ? 'alimento' : 'alimentos'}`}
          aria-expanded={aberto} accessibilityState={{ expanded: aberto }} onPress={() => setAberto((a) => !a)} style={estilos.alvo}>
          {(st) => (
            <View style={[estilos.chip, { borderColor: cores.borda, backgroundColor: sobre(st) ? cores.sobre : cores.superficie2 }]}>
              <ArrowLeftRight size={14} color={cores.textoSuave} strokeWidth={2} />
              <Texto variante="pequeno" cor={cores.texto}>{`Pode trocar por (${substitutos.length})`}</Texto>
              <Seta size={14} color={cores.textoSuave} strokeWidth={2} />
            </View>
          )}
        </Pressable>
        {acao}
      </View>
      {aberto ? (
        <View style={estilos.lista} testID="substitutos-do-alimento">
          {substitutos.map((s, i) => <Texto key={`${s.alimentoId ?? s.nome}-${i}`} variante="pequeno" numerico>{`ou ${textoDoSubstituto(s, comKcal)}`}</Texto>)}
          <Texto variante="pequeno" cor="suave">Use um deles no lugar, na quantidade indicada.</Texto>
        </View>
      ) : null}
    </View>
  );
}

const estilos = StyleSheet.create({
  bloco: { gap: espaco(0.5), alignItems: 'flex-start' },
  linha: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: espaco(1) },
  // O desenho tem 28 px; o alvo, 44.
  alvo: { minHeight: ALVO_TOQUE, justifyContent: 'center' },
  chip: { flexDirection: 'row', alignItems: 'center', gap: espaco(0.5), minHeight: 28, paddingHorizontal: espaco(1), borderWidth: 1, borderRadius: RAIO_CONTROLE },
  lista: { gap: 2, paddingLeft: espaco(1) },
});
