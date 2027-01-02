import { ArrowLeftRight, ChevronDown, ChevronUp } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import type { SubstitutoDieta } from '../../api/tipos';
import { numeroParaTela } from '../../dominio/formatos';
import { quantidadeDoSubstituto } from '../../dominio/substitutos';
import { useTema } from '../../tema/TemaProvider';
import { ALVO_TOQUE, espaco, fontes, RAIO_CONTROLE } from '../../tema/tokens';
import { AlertaDeAlergeno } from '../../ui/AlertaDeAlergeno';
import { sobre } from '../../ui/sobre';
import { Texto } from '../../ui/Texto';

/**
 * "Pode trocar por 3 opções" embaixo do alimento na dieta do aluno (D3, lote 3A; redesenho de 30/12: o aluno não percebia o
 * chip de 28 px nem a letra miúda): um botão de 44 px na largura do item, com contorno de controle. Aberto, o título diz o que
 * fazer e cada opção é uma linha com o nome em destaque e a quantidade forte ao lado. A kcal, de apoio, só quando o modo de
 * exibição da dieta mostra kcal (`comKcal`) e o substituto a tem gravada; nunca macros. Não soma em nada (é só alternativa).
 * Disclosure (APG): `aria-expanded` no botão. Sem substitutos, nada aparece. Não marca nada: a marcação é da refeição (18/12).
 */
export function SubstitutosDoItem({ substitutos, nome, comKcal }: { substitutos: SubstitutoDieta[] | undefined; nome: string; comKcal: boolean }) {
  const { cores } = useTema();
  const [aberto, setAberto] = useState(false);
  if (!substitutos?.length) return null;
  const Seta = aberto ? ChevronUp : ChevronDown;
  const rotulo = `Pode trocar por ${substitutos.length} ${substitutos.length === 1 ? 'opção' : 'opções'}`;
  return (
    <View style={[estilos.bloco, { borderColor: cores.bordaCampo }]}>
      <Pressable accessibilityRole="button" accessibilityLabel={`${rotulo}: ${nome}`}
        aria-expanded={aberto} accessibilityState={{ expanded: aberto }} onPress={() => setAberto((a) => !a)}
        style={(st) => [estilos.botao, aberto ? estilos.botaoAberto : null, { backgroundColor: sobre(st) ? cores.sobre : cores.superficie2 }]}>
        <ArrowLeftRight size={18} color={cores.texto} strokeWidth={2} aria-hidden />
        <Texto numerico style={estilos.rotulo}>{rotulo}</Texto>
        <Seta size={20} color={cores.texto} strokeWidth={2} aria-hidden />
      </Pressable>
      {aberto ? (
        <View style={[estilos.lista, { borderTopColor: cores.divisor }]} testID="substitutos-do-alimento">
          <Texto variante="bloco" nivel={3}>Use um deles no lugar, na quantidade indicada</Texto>
          <View role="list" aria-label={`Opções para trocar ${nome}`}>
            {substitutos.map((s, i) => (
              <View key={`${s.alimentoId ?? s.nome}-${i}`} role="listitem" style={[estilos.opcao, { borderTopColor: cores.divisor }]}>
                <View style={estilos.alimento}>
                  <Texto numerico style={estilos.forte}>{s.nome.trim() || 'Alimento'}</Texto>
                  <AlertaDeAlergeno itens={[s]} />
                </View>
                <View style={estilos.valores}>
                  <Texto numerico style={estilos.quantidade}>{quantidadeDoSubstituto(s)}</Texto>
                  {comKcal && s.kcal != null ? <Texto variante="pequeno" numerico>{`${numeroParaTela(s.kcal, 0)} kcal`}</Texto> : null}
                </View>
              </View>
            ))}
          </View>
        </View>
      ) : null}
    </View>
  );
}

const estilos = StyleSheet.create({
  bloco: { alignSelf: 'stretch', borderWidth: 1, borderRadius: RAIO_CONTROLE },
  // Os cantos são do botão, sem `overflow: hidden` no bloco: cortaria o anel de foco do teclado.
  botao: { borderRadius: RAIO_CONTROLE - 1, minHeight: ALVO_TOQUE, flexDirection: 'row', alignItems: 'center', gap: espaco(1), paddingHorizontal: espaco(1.25), paddingVertical: espaco(0.75) },
  botaoAberto: { borderBottomLeftRadius: 0, borderBottomRightRadius: 0 },
  rotulo: { flex: 1, minWidth: 0, fontFamily: fontes.semi },
  lista: { borderTopWidth: 1, paddingHorizontal: espaco(1.25), paddingTop: espaco(1), gap: espaco(1) },
  opcao: { flexDirection: 'row', alignItems: 'center', gap: espaco(1.5), borderTopWidth: 1, paddingVertical: espaco(1) },
  alimento: { flex: 1, minWidth: 0, gap: 2 },
  forte: { fontFamily: fontes.semi },
  valores: { flexShrink: 0, maxWidth: '50%', alignItems: 'flex-end' },
  quantidade: { fontFamily: fontes.negrito, fontSize: 18, lineHeight: 24, textAlign: 'right' },
});
