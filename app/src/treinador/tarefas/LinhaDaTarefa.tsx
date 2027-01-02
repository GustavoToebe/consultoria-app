import { router } from 'expo-router';
import { Repeat } from 'lucide-react-native';
import { Pressable, StyleSheet, View } from 'react-native';

import type { Tarefa } from '../../api/tipos';
import { legendaDaTarefa } from '../../dominio/tarefas';
import { useTema } from '../../tema/TemaProvider';
import { espaco, fontes, RAIO_CONTROLE } from '../../tema/tokens';
import { CaixaRedonda } from '../../ui/CaixaRedonda';
import { propsDeLink } from '../../ui/propsDeLink';
import { sobre } from '../../ui/sobre';
import { Texto } from '../../ui/Texto';

/**
 * Três alvos irmãos, nunca um dentro do outro: a bolinha conclui, a linha abre a tarefa e o nome leva à pessoa (só quando dá
 * para vê-la). O botão da linha fica por baixo do texto, para o nome continuar sendo um link de verdade.
 */
export function LinhaDaTarefa({ tarefa: t, hoje, marcada, atrasada, aoMarcar, aoAbrir }: {
  tarefa: Tarefa; hoje: string;
  /** O que a bolinha mostra: já muda no toque, antes da resposta. */
  marcada: boolean;
  atrasada?: boolean; aoMarcar: () => void; aoAbrir: () => void;
}) {
  const { cores } = useTema();
  const { pessoa } = t;
  const feita = !!t.concluidaEm;
  const cor = atrasada ? cores.atencao : cores.textoSuave;
  const href = pessoa?.id && pessoa.nome ? (pessoa.tipo === 'ALUNO' ? `/treinador/alunos/${pessoa.id}` as const : `/treinador/interessados/${pessoa.id}` as const) : null;
  const legenda = legendaDaTarefa(t, hoje);
  const quando = legendaDaTarefa({ ...t, pessoa: null }, hoje);
  return (
    <View role="listitem" style={estilos.linha} {...({ dataSet: { tarefa: t.id } } as object)}>
      <CaixaRedonda rotulo={`${feita ? 'Reabrir' : 'Concluir'} ${t.titulo}`} marcado={marcada} aoMudar={aoMarcar} />
      <View style={estilos.corpo}>
        <Pressable accessibilityRole="button" accessibilityLabel={[`Abrir ${t.titulo}`, legenda, t.repeticao === 'NUNCA' ? null : 'repete'].filter(Boolean).join(', ')}
          onPress={aoAbrir} style={(e) => [StyleSheet.absoluteFill, estilos.fundo, sobre(e) && { backgroundColor: cores.sobre }]} />
        <View pointerEvents="box-none" style={estilos.textos}>
          <Texto aria-hidden pointerEvents="none" style={[estilos.titulo, feita && { color: cores.textoSuave, textDecorationLine: 'line-through' }]}>{t.titulo}</Texto>
          {legenda || t.repeticao !== 'NUNCA' ? (
            <View pointerEvents="box-none" style={estilos.legenda}>
              {href ? (
                <Pressable accessibilityRole="link" accessibilityLabel={pessoa!.nome!} {...propsDeLink(href, () => router.navigate(href))}
                  style={(e) => [estilos.pessoa, sobre(e) && { backgroundColor: cores.sobreNaFaixa }]}>
                  <Texto variante="pequeno" cor={cor} style={estilos.nome}>{pessoa!.nome}</Texto>
                </Pressable>
              ) : null}
              <Texto variante="pequeno" aria-hidden pointerEvents="none" cor={cor}>{href ? (quando ? `· ${quando}` : '') : legenda}</Texto>
              {t.repeticao !== 'NUNCA' ? <View pointerEvents="none" aria-hidden><Repeat size={14} color={cor} strokeWidth={2} /></View> : null}
            </View>
          ) : null}
        </View>
      </View>
    </View>
  );
}

const estilos = StyleSheet.create({
  // A bolinha no alto: com o título em várias linhas, ela fica junto da primeira. O recuo põe o desenho dela (26 no alvo de
  // 48) na borda do campo e dos títulos.
  linha: { flexDirection: 'row', alignItems: 'flex-start', gap: espaco(0.5), marginLeft: -11 },
  corpo: { flex: 1, minWidth: 0, minHeight: 48, justifyContent: 'center' },
  fundo: { borderRadius: RAIO_CONTROLE },
  textos: { paddingHorizontal: espaco(1), paddingVertical: espaco(0.5) },
  titulo: { fontFamily: fontes.semi },
  legenda: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: 4, minHeight: 24 },
  // 24 px de altura: o mínimo da WCAG 2.5.8 para um link no meio do texto, sem roubar o toque do título.
  pessoa: { minHeight: 24, justifyContent: 'center', borderRadius: RAIO_CONTROLE, maxWidth: '100%' },
  nome: { textDecorationLine: 'underline' },
});
