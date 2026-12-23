import { Check, ChevronRight } from 'lucide-react-native';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';
import Animated, { FadeOut, ReduceMotion } from 'react-native-reanimated';

import { notasNoCartao, rotuloDeMaisNotas, rotuloDeMarcar, type GrupoDeNotas, type LinhaDaNota } from '../../dominio/avisosDeNota';
import { useTema } from '../../tema/TemaProvider';
import { ALVO_TOQUE, espaco, misturar, RAIO_CONTROLE } from '../../tema/tokens';
import { Botao } from '../../ui/Botao';
import { IniciaisDePerfil } from '../../ui/FotoDePerfil';
import { IconeBotao } from '../../ui/IconeBotao';
import { Selo } from '../../ui/Selo';
import { sobre } from '../../ui/sobre';
import { Texto } from '../../ui/Texto';
import { useMovimentoReduzido } from '../../ui/useMovimentoReduzido';
import { RECUO_DO_BOTAO, useNotaInteira } from './NotaInteira';

/**
 * Notas de um aluno no mesmo dia, num cartão compacto (Notas para ver, bloco 14): o aluno e, na linha de baixo do nome (nome
 * longo não a empurra), quando a nota chegou e "N notas" se são várias; com dor, a borda âmbar suave; embaixo, uma linha por nota (exercício, selo "Dor" se
 * menciona dor e o trecho) que abre o treino do dia, e o "Marcar como vista" (vale para a equipe toda; com várias, "Marcar as N como
 * vistas", inclusive as que o cartão não mostra, e um ✓ em cada nota, para tirar uma só). `modo` `cartao`: até 2 notas (as de dor, todas;
 * `notasNoCartao`), com "+1 nota" para o resto, e o trecho em até 2 linhas; `modal`: o trecho e, se foi cortado, "Ver nota inteira", que busca a nota ao pedir (a lista nunca traz o texto
 * inteiro, D7) e a mostra quebrando em quantas linhas precisar.
 * Ao sair da lista (vista), esmaece rápido, a menos que o movimento esteja reduzido.
 */
export function GrupoDaNota({ grupo, modo, abrindo, aoAbrir, aoMarcar, podeMarcar, aoVerMais }: {
  grupo: GrupoDeNotas;
  modo: 'cartao' | 'modal';
  abrindo: string | null;
  aoAbrir: (chave: string) => void;
  aoMarcar: (chaves: string[]) => void;
  /** Com `REGISTRO_REAGIR`; sem ela a nota só se lê e se abre (a API recusaria o visto com 403). */
  podeMarcar: boolean;
  /** Só no `cartao`: abre o modal neste aluno. */
  aoVerMais?: () => void;
}) {
  const { cores } = useTema();
  const reduzido = useMovimentoReduzido();
  const varias = grupo.notas.length > 1;
  const mostradas = modo === 'cartao' ? notasNoCartao(grupo.notas) : grupo.notas;
  const escondidas = grupo.notas.length - mostradas.length;
  return (
    <Animated.View role="listitem" exiting={reduzido ? undefined : FadeOut.duration(160).reduceMotion(ReduceMotion.System)}
      style={[estilos.cartao, { backgroundColor: cores.superficie2, borderColor: grupo.dor ? misturar(cores.superficie2, cores.atencao, 0.5) : cores.divisor }]}>
      <View style={estilos.cabecalho}>
        <IniciaisDePerfil nome={grupo.alunoNome} tamanho={32} />
        <View style={estilos.nomeEQuando}>
          <Texto variante="bloco" numberOfLines={1} {...{ title: grupo.alunoNome }}>{grupo.alunoNome}</Texto>
          <View style={estilos.quando}>
            <Texto variante="pequeno" style={estilos.tabular} {...{ title: grupo.quandoCompleto }}>{grupo.quando}</Texto>
            {varias ? <Texto variante="pequeno" style={estilos.tabular}>{`${grupo.notas.length} notas`}</Texto> : null}
          </View>
        </View>
      </View>
      {mostradas.map((n) => <LinhaDeUmaNota key={n.chave} nota={n} modo={modo} carregando={abrindo === n.chave} aoAbrir={() => aoAbrir(n.chave)}
        aoMarcar={podeMarcar && varias ? () => aoMarcar([n.chave]) : undefined} />)}
      {podeMarcar || escondidas ? <View style={estilos.rodape}>
        {podeMarcar ? <Botao tipo="fantasma" tamanho="pequeno" Icone={Check} rotulo={rotuloDeMarcar(grupo.notas.length)}
          rotuloAcessivel={`${rotuloDeMarcar(grupo.notas.length)}: ${grupo.alunoNome}`}
          aoTocar={() => aoMarcar(grupo.notas.map((n) => n.chave))} /> : null}
        {escondidas && aoVerMais ? <Botao tipo="fantasma" tamanho="pequeno" rotulo={rotuloDeMaisNotas(escondidas)}
          rotuloAcessivel={`${rotuloDeMaisNotas(escondidas)}: ver todas de ${grupo.alunoNome}`} aoTocar={aoVerMais} /> : null}
      </View> : <View style={estilos.respiro} />}
    </Animated.View>
  );
}

function LinhaDeUmaNota({ nota, modo, carregando, aoAbrir, aoMarcar }: {
  nota: LinhaDaNota; modo: 'cartao' | 'modal'; carregando: boolean; aoAbrir: () => void;
  /** O ✓ só desta nota (no cartão com várias; com uma, o botão de baixo já é o dela). */
  aoMarcar?: () => void;
}) {
  const { cores } = useTema();
  const cartao = modo === 'cartao';
  const inteira = useNotaInteira(nota);
  const texto = (cartao ? nota.trecho : inteira.texto ?? nota.trecho) ?? null;
  return (
    <>
    <View style={estilos.linhaDaNota}>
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
    {aoMarcar ? <IconeBotao Icone={Check} rotulo={`Marcar como vista: ${nota.alunoNome}, ${nota.exercicio}`} dica="Marcar como vista" aoTocar={aoMarcar} /> : null}
    </View>
    {cartao ? null : inteira.rodape}
    </>
  );
}

const estilos = StyleSheet.create({
  cartao: { borderWidth: 1, borderRadius: RAIO_CONTROLE, paddingHorizontal: espaco(1), paddingTop: espaco(1), paddingBottom: espaco(0.25), gap: espaco(0.5) },
  cabecalho: { flexDirection: 'row', alignItems: 'center', gap: espaco(1) },
  nomeEQuando: { flex: 1, minWidth: 0 },
  quando: { flexDirection: 'row', flexWrap: 'wrap', columnGap: espaco(1) },
  // Horário na fonte do app, com algarismos da mesma largura (não em mono).
  tabular: { fontVariant: ['tabular-nums'] },
  linhaDaNota: { flexDirection: 'row', alignItems: 'center' },
  nota: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: espaco(1), minHeight: ALVO_TOQUE, paddingVertical: espaco(0.5), paddingHorizontal: espaco(0.5), borderRadius: 8 },
  textos: { flex: 1, minWidth: 0, gap: 2 },
  // A altura do selo (22) em toda linha, com ou sem "Dor": o cartão com dor não fica 2 px mais alto que os vizinhos.
  exercicio: { flexDirection: 'row', alignItems: 'center', gap: espaco(1), minHeight: 22 },
  nomeDoExercicio: { flexShrink: 1, minWidth: 0 },
  rodape: { flexDirection: 'row', flexWrap: 'wrap', marginLeft: RECUO_DO_BOTAO },
  respiro: { height: espaco(0.75) },
});
