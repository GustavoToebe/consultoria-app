import { Check, ChevronRight } from 'lucide-react-native';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';
import Animated, { FadeOut, ReduceMotion } from 'react-native-reanimated';

import type { GrupoDeNotas, LinhaDaNota } from '../../dominio/avisosDeNota';
import { useTema } from '../../tema/TemaProvider';
import { ALVO_TOQUE, espaco, RAIO_CONTROLE } from '../../tema/tokens';
import { Botao } from '../../ui/Botao';
import { IniciaisDePerfil } from '../../ui/FotoDePerfil';
import { Selo } from '../../ui/Selo';
import { sobre } from '../../ui/sobre';
import { Texto } from '../../ui/Texto';
import { useMovimentoReduzido } from '../../ui/useMovimentoReduzido';
import { useNotaInteira } from './NotaInteira';

/**
 * Notas de um aluno no mesmo dia, num cartão compacto (Notas para ver, bloco 14): o aluno, quando a nota chegou logo ao lado do
 * nome (nunca empurrada para a ponta) e "N notas" se são várias; embaixo, uma linha por nota (exercício, selo "Dor" se
 * menciona dor e o trecho) que abre o treino do dia, e o "Marcar como vista" (vale para a equipe toda). `modo` `cartao`: o trecho
 * em até 2 linhas; `modal`: o trecho e, se foi cortado, "Ver nota inteira", que busca a nota ao pedir (a lista nunca traz o texto
 * inteiro, D7) e a mostra quebrando em quantas linhas precisar.
 * Ao sair da lista (vista), esmaece rápido, a menos que o movimento esteja reduzido.
 */
export function GrupoDaNota({ grupo, modo, abrindo, aoAbrir, aoMarcar, podeMarcar }: {
  grupo: GrupoDeNotas;
  modo: 'cartao' | 'modal';
  abrindo: string | null;
  aoAbrir: (chave: string) => void;
  aoMarcar: (chaves: string[]) => void;
  /** Com `REGISTRO_REAGIR`; sem ela a nota só se lê e se abre (a API recusaria o visto com 403). */
  podeMarcar: boolean;
}) {
  const { cores } = useTema();
  const reduzido = useMovimentoReduzido();
  const varias = grupo.notas.length > 1;
  return (
    <Animated.View role="listitem" exiting={reduzido ? undefined : FadeOut.duration(160).reduceMotion(ReduceMotion.System)}
      style={[estilos.cartao, { backgroundColor: cores.superficie2, borderColor: cores.divisor }]}>
      <View style={estilos.cabecalho}>
        <IniciaisDePerfil nome={grupo.alunoNome} tamanho={32} />
        <View style={estilos.nomeEQuando}>
          <Texto variante="bloco" numberOfLines={1} style={estilos.nome}>{grupo.alunoNome}</Texto>
          <Texto variante="pequeno" numerico style={estilos.quando} {...{ title: grupo.quandoCompleto }}>{grupo.quando}</Texto>
        </View>
        {varias ? <Texto variante="pequeno" numerico>{`${grupo.notas.length} notas`}</Texto> : null}
      </View>
      {grupo.notas.map((n) => <LinhaDeUmaNota key={n.chave} nota={n} modo={modo} carregando={abrindo === n.chave} aoAbrir={() => aoAbrir(n.chave)} />)}
      {podeMarcar ? <View style={estilos.rodape}>
        <Botao tipo="fantasma" tamanho="pequeno" Icone={Check} rotulo="Marcar como vista"
          rotuloAcessivel={`Marcar como vista: ${grupo.alunoNome}${varias ? `, ${grupo.notas.length} notas` : ''}`}
          aoTocar={() => aoMarcar(grupo.notas.map((n) => n.chave))} />
      </View> : <View style={estilos.respiro} />}
    </Animated.View>
  );
}

function LinhaDeUmaNota({ nota, modo, carregando, aoAbrir }: { nota: LinhaDaNota; modo: 'cartao' | 'modal'; carregando: boolean; aoAbrir: () => void }) {
  const { cores } = useTema();
  const cartao = modo === 'cartao';
  const inteira = useNotaInteira(nota);
  const texto = (cartao ? nota.trecho : inteira.texto ?? nota.trecho) ?? null;
  return (
    <>
    {/* Botão, não link: abre o treino numa folha, sem trocar de tela. */}
    <Pressable accessibilityRole="button" accessibilityLabel={nota.falado} accessibilityHint="Abre o treino com a nota"
      accessibilityState={{ busy: carregando }} onPress={aoAbrir}
      style={(e) => [estilos.nota, { backgroundColor: sobre(e) ? cores.sobre : 'transparent' }]}>
      <View style={estilos.textos}>
        <View style={estilos.exercicio}>
          <Texto variante="suave" numberOfLines={1} style={estilos.nomeDoExercicio}>{nota.exercicio}</Texto>
          {nota.dor ? <Selo texto="Dor" tipo="atencao" /> : null}
        </View>
        {texto ? (
          <Texto numberOfLines={cartao ? 2 : undefined}>{`“${texto}”`}</Texto>
        ) : null}
      </View>
      {carregando
        ? <ActivityIndicator size="small" color={cores.textoSuave} accessibilityLabel="Abrindo o treino" />
        : <ChevronRight size={16} color={cores.textoSuave} aria-hidden />}
    </Pressable>
    {cartao ? null : inteira.rodape}
    </>
  );
}

const estilos = StyleSheet.create({
  cartao: { borderWidth: 1, borderRadius: RAIO_CONTROLE, paddingHorizontal: espaco(1), paddingTop: espaco(1), paddingBottom: espaco(0.25), gap: espaco(0.5) },
  cabecalho: { flexDirection: 'row', alignItems: 'center', gap: espaco(1) },
  // Nome e quando colados, à esquerda: o nome encolhe antes da data (sem vão no cartão largo).
  nomeEQuando: { flexShrink: 1, flexDirection: 'row', alignItems: 'baseline', gap: espaco(1) },
  nome: { flexShrink: 1, minWidth: 0 },
  quando: { flexShrink: 0 },
  nota: { flexDirection: 'row', alignItems: 'center', gap: espaco(1), minHeight: ALVO_TOQUE, paddingVertical: espaco(0.5), paddingHorizontal: espaco(0.5), borderRadius: 8 },
  textos: { flex: 1, minWidth: 0, gap: 2 },
  exercicio: { flexDirection: 'row', alignItems: 'center', gap: espaco(1) },
  nomeDoExercicio: { flexShrink: 1, minWidth: 0 },
  rodape: { alignItems: 'flex-end' },
  respiro: { height: espaco(0.75) },
});
