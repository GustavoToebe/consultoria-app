import { Ellipsis } from 'lucide-react-native';
import { useState } from 'react';
import { Platform, Pressable, StyleSheet, View } from 'react-native';

import type { TagDaConsultoria } from '../../api/tipos';
import { textoDosAlunosDaTag } from '../../dominio/listaDeTags';
import { useTema } from '../../tema/TemaProvider';
import { ALVO_TOQUE, espaco, RAIO_CONTROLE } from '../../tema/tokens';
import { IconeBotao } from '../../ui/IconeBotao';
import { LinkTexto } from '../../ui/LinkTexto';
import { Texto } from '../../ui/Texto';
import { ChipDeTag } from './ChipDeTag';

export const ID_DO_PAINEL_DA_TAG = 'painel-da-tag';
export const idDasAcoesDaTag = (id: string) => `acoes-da-tag-${id}`;

/** O link "N alunos" abre Alunos filtrado pela tag, todos (inativos também), como o "Ver todos" do painel. */
export const enderecoDosAlunosDaTag = (id: string) => ({ pathname: '/treinador/alunos' as const, params: { tag: id, meus: 'false', situacao: 'TODOS' } });

/**
 * Um item da grade de tags (28/11; item compacto com contorno em 08/12, regra "sem faixa vazia": a pílula, "N alunos" e o ⋯
 * ficam juntos num item de ~300 px e a lista ganha colunas, em vez de uma linha larga com o vazio no meio): o chip, "N alunos"
 * (link para Alunos filtrado) e o ⋯. Tocar no chip ou no vazio do item escolhe a tag (botão com `aria-current` na escolhida e
 * `aria-controls` para o painel); o link e o ⋯ são irmãos do botão, nunca filhos. O contorno é o `divisor`; a escolhida tem a
 * seleção neutra (`sobre` + contorno `bordaCampo`); o mouse em cima acende.
 */
export function LinhaDaTag({ tag, escolhida, ocupado, aoEscolher, aoAbrirAcoes }: {
  tag: TagDaConsultoria; escolhida: boolean; ocupado: boolean; aoEscolher: () => void;
  /** Sem ele (só leitura), a linha não tem ⋯. */
  aoAbrirAcoes?: () => void;
}) {
  const { cores } = useTema();
  const [aceso, setAceso] = useState(false);
  const realce = Platform.OS === 'web'
    ? { onPointerEnter: (e: { nativeEvent: { pointerType?: string } }) => { if (e.nativeEvent.pointerType === 'mouse') setAceso(true); }, onPointerLeave: () => setAceso(false) }
    : null;
  return (
    <View role="listitem" {...realce}
      style={[estilos.linha, { backgroundColor: escolhida || aceso ? cores.sobre : 'transparent', borderColor: escolhida ? cores.bordaCampo : cores.divisor }]}>
      <Pressable accessibilityRole="button" accessibilityLabel={`Tag ${tag.nome}`} aria-current={escolhida ? 'true' : undefined}
        {...(Platform.OS === 'web' ? { 'aria-controls': ID_DO_PAINEL_DA_TAG } : null)}
        onPress={aoEscolher} style={estilos.escolher}>
        {/* A pílula se alinha ao topo de quem a contém (`alignSelf`): a caixa dela fica no centro da linha, com a contagem. */}
        <View style={estilos.chip}><ChipDeTag tag={tag} larguraMaxima={320} /></View>
      </Pressable>
      <View style={estilos.fim}>
        {tag.totalAlunos > 0
          ? <LinkTexto href={enderecoDosAlunosDaTag(tag.id)} texto={textoDosAlunosDaTag(tag.totalAlunos)} />
          : <Texto variante="suave">{textoDosAlunosDaTag(0)}</Texto>}
        {aoAbrirAcoes ? (
          <View nativeID={idDasAcoesDaTag(tag.id)}>
            <IconeBotao Icone={Ellipsis} rotulo={`Mais ações da tag ${tag.nome}`} desabilitado={ocupado} aoTocar={aoAbrirAcoes} />
          </View>
        ) : null}
      </View>
    </View>
  );
}

const estilos = StyleSheet.create({
  // Contorno de 1 px sempre (o `divisor` fora da escolhida): o item não pula ao escolher.
  linha: { flexDirection: 'row', alignItems: 'center', gap: espaco(2), paddingLeft: espaco(1.5), paddingRight: espaco(0.5), borderWidth: 1, borderRadius: RAIO_CONTROLE, minHeight: ALVO_TOQUE + espaco(1) },
  // O botão ocupa o vazio do item até o link: tocar em qualquer lugar à esquerda escolhe a tag.
  escolher: { flexGrow: 1, flexShrink: 1, minWidth: 0, minHeight: ALVO_TOQUE, flexDirection: 'row', alignItems: 'center', borderRadius: RAIO_CONTROLE },
  // Em linha: o `alignSelf` da pílula vale na vertical (topo desta caixa, da altura dela) e o nome longo encolhe e corta.
  chip: { flexDirection: 'row', flexShrink: 1, minWidth: 0 },
  fim: { flexDirection: 'row', alignItems: 'center', gap: espaco(1), flexShrink: 0 },
});
