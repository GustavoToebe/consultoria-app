import { LayoutList, Plus } from 'lucide-react-native';
import { Pressable, StyleSheet, View } from 'react-native';

import type { SecaoMobilidade } from '../../dominio/mobilidade';
import { tituloDaSecao } from '../../dominio/resumoDaMobilidade';
import { useTema } from '../../tema/TemaProvider';
import { espaco } from '../../tema/tokens';
import { useArrasteDaLista } from '../../ui/ArrasteDaLista';
import { ChipArrastavel } from '../../ui/ChipArrastavel';
import { FaixaDeChips } from '../../ui/FaixaDeChips';
import { sobre } from '../../ui/sobre';
import { Texto } from '../../ui/Texto';
import { ChipDaSessao, estilosDoChip } from '../treino/ChipDaSessao';

/**
 * As seções da mobilidade em abas (14/12, a mobilidade na estrutura do treino): o mesmo chip das sessões do treino
 * (`ChipDaSessao`: ícone, nome, a caixinha com quantos itens, a aba ativa no destaque de ação, ponto vermelho na seção com
 * problema) e "+ Seção" tracejado no fim, como o "+ Sessão" do `SeletorDeSessoes`.
 */
export function AbasDasSecoes({ secoes, selecionada, comProblema, aoSelecionar, aoAdicionar, aoMover }: {
  secoes: readonly SecaoMobilidade[];
  selecionada: string | null;
  comProblema: ReadonlySet<string>;
  aoSelecionar: (uid: string) => void;
  /** "+ Seção"; sem ele (a visualização, ou o limite) a faixa só troca de seção. */
  aoAdicionar?: () => void;
  /** Arrastar o chip para reordenar (21/12), pela alça ⠿ ou por ele inteiro, como as sessões do treino. */
  aoMover?: (de: number, para: number) => void;
}) {
  const { cores } = useTema();
  const arraste = useArrasteDaLista({ total: aoMover ? secoes.length : 0, eixo: 'linhas', folga: espaco(0.5), aoSoltar: (de, para) => aoMover?.(de, para) });
  return (
    <View style={estilos.barra} testID="abas-das-secoes">
      <View style={estilos.rolagem}><FaixaDeChips quebrar accessibilityRole="tablist" accessibilityLabel="Seções da mobilidade">
        {secoes.map((s, i) => {
          const erro = comProblema.has(s.uid);
          const titulo = tituloDaSecao(s, i);
          return (
            <ChipArrastavel key={s.uid} arraste={arraste} indice={i} aberta={s.uid === selecionada}>
              <ChipDaSessao papel="tab" Icone={LayoutList} nome={titulo} contagem={s.itens.length} ativo={s.uid === selecionada} erro={erro} comAlca={arraste.ativo}
                rotuloAcessivel={`${titulo}, ${s.itens.length} ${s.itens.length === 1 ? 'item' : 'itens'}${erro ? ', precisa corrigir' : ''}`}
                aoTocar={() => { if (!arraste.arrastouHaPouco()) aoSelecionar(s.uid); }} />
            </ChipArrastavel>
          );
        })}
        {aoAdicionar ? (
          <Pressable accessibilityRole="button" accessibilityLabel="Adicionar seção" onPress={aoAdicionar}
            style={(st) => [estilosDoChip.chip, estilos.adicionar, { borderColor: cores.bordaCampo, backgroundColor: sobre(st) ? cores.sobre : 'transparent' }]}>
            <Plus size={16} color={cores.texto} strokeWidth={2} />
            <Texto style={[estilosDoChip.nome, { color: cores.texto }]}>Seção</Texto>
          </Pressable>
        ) : null}
      </FaixaDeChips></View>
    </View>
  );
}

const estilos = StyleSheet.create({
  barra: { flexDirection: 'row', alignItems: 'flex-start', gap: espaco(1) },
  rolagem: { flex: 1, flexGrow: 1 },
  adicionar: { borderStyle: 'dashed' },
});
