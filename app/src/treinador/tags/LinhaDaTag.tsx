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
 * Uma linha da lista de tags (15/12; antes, item de uma grade): o chip na cor da tag, "N alunos" (link para Alunos filtrado
 * pela tag) e o ⋯ (Editar, Excluir). Tocar no chip ou no vazio da linha também abre a tag no painel para editar (botão com
 * `aria-current` na que está em edição e `aria-controls` para o painel); o link e o ⋯ são irmãos do botão, nunca filhos. A
 * linha em edição tem a seleção neutra (`sobre` + contorno `bordaCampo`); o mouse em cima acende. Só leitura: sem botão nem ⋯.
 */
export function LinhaDaTag({ tag, editando, ocupado, aoEditar, aoAbrirAcoes, soProprios = false }: {
  tag: TagDaConsultoria; editando: boolean; ocupado: boolean;
  /** Trava "só os próprios alunos": a contagem é só dos meus, e o zero diz isso. */
  soProprios?: boolean;
  /** Sem ele (só leitura), a linha não abre o painel. */
  aoEditar?: () => void;
  /** Sem ele (só leitura), a linha não tem ⋯. */
  aoAbrirAcoes?: () => void;
}) {
  const { cores } = useTema();
  const [aceso, setAceso] = useState(false);
  const realce = Platform.OS === 'web' && aoEditar
    ? { onPointerEnter: (e: { nativeEvent: { pointerType?: string } }) => { if (e.nativeEvent.pointerType === 'mouse') setAceso(true); }, onPointerLeave: () => setAceso(false) }
    : null;
  const chip = <View style={estilos.chip}><ChipDeTag tag={tag} larguraMaxima={320} /></View>;
  return (
    <View role="listitem" testID={`linha-da-tag-${tag.id}`} {...realce}
      style={[estilos.linha, { backgroundColor: editando || aceso ? cores.sobre : 'transparent', borderColor: editando ? cores.bordaCampo : cores.divisor }]}>
      {aoEditar ? (
        <Pressable accessibilityRole="button" accessibilityLabel={`Editar a tag ${tag.nome}`} aria-current={editando ? 'true' : undefined}
          {...(Platform.OS === 'web' ? { 'aria-controls': ID_DO_PAINEL_DA_TAG } : null)}
          onPress={aoEditar} style={estilos.escolher}>
          {chip}
        </Pressable>
      ) : <View style={estilos.escolher}>{chip}</View>}
      {/* A contagem logo depois do chip (não na outra ponta da linha larga). */}
      {tag.totalAlunos > 0
        ? <LinkTexto href={enderecoDosAlunosDaTag(tag.id)} texto={textoDosAlunosDaTag(tag.totalAlunos)} />
        : <Texto variante="suave">{soProprios ? 'Nenhum aluno seu' : textoDosAlunosDaTag(0)}</Texto>}
      {/* O vazio até o ⋯ também abre a tag com o mouse; para o teclado e o leitor de tela, o botão do chip já basta. */}
      {aoEditar ? <Pressable accessible={false} focusable={false} tabIndex={-1} aria-hidden onPress={aoEditar} style={estilos.resto} /> : <View style={estilos.resto} />}
      {aoAbrirAcoes ? (
        <View nativeID={idDasAcoesDaTag(tag.id)}>
          <IconeBotao Icone={Ellipsis} rotulo={`Mais ações da tag ${tag.nome}`} desabilitado={ocupado} aoTocar={aoAbrirAcoes} />
        </View>
      ) : null}
    </View>
  );
}

const estilos = StyleSheet.create({
  // Contorno de 1 px sempre (o `divisor` fora da em edição): a linha não pula ao editar.
  linha: { flexDirection: 'row', alignItems: 'center', gap: espaco(2), paddingLeft: espaco(1.5), paddingRight: espaco(0.5), borderWidth: 1, borderRadius: RAIO_CONTROLE, minHeight: ALVO_TOQUE + espaco(1) },
  escolher: { flexShrink: 1, minWidth: 0, minHeight: ALVO_TOQUE, flexDirection: 'row', alignItems: 'center', borderRadius: RAIO_CONTROLE },
  resto: { flexGrow: 1, alignSelf: 'stretch' },
  chip: { flexDirection: 'row', flexShrink: 1, minWidth: 0 },
});
