import { DicaDeTexto } from '../../ui/DicaDeTexto';
import { ChevronUp, Trash2 } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated, { cancelAnimation, FadeInDown, ReduceMotion, useAnimatedStyle, useSharedValue, withRepeat, withTiming } from 'react-native-reanimated';

import type { ExercicioPlano } from '../../api/tipos';
import { contagemDoExercicio, exercicioConcluido } from '../../dominio/semana';
import { duracaoFalada, textoDaDuracaoAoVivo } from '../../dominio/treinoAoVivo';
import { useTema } from '../../tema/TemaProvider';
import { espaco, fontes } from '../../tema/tokens';
import { IconeBotao } from '../../ui/IconeBotao';
import { PainelConfirmacao } from '../../ui/PainelConfirmacao';
import { sobre } from '../../ui/sobre';
import { Texto } from '../../ui/Texto';
import { useMovimentoReduzido } from '../../ui/useMovimentoReduzido';
import { useDuracaoAoVivo } from '../ResumoAoVivo';
import { useRouter } from 'expo-router';
import { caminhoDoSalvar } from '../salvar/rascunhoDoSalvar';
import { useSessaoDoDia } from '../useSessaoDoDia';
import { useTreinoEmAndamentoAtual, type ValorDoTreinoEmAndamento } from './TreinoEmAndamento';

export const PERGUNTA_DO_DESCARTE = 'Descartar o treino em andamento?';
// O descarte tira só o andamento (`descartarAndamento`, 15/12): o aviso diz que o feito fica.
export const AVISO_DO_DESCARTE = 'O treino deixa de ficar em andamento. As séries já marcadas continuam registradas.';

/**
 * Barra do treino em andamento (pedido de 30/11, referência Hevy), logo acima da navegação de baixo em todas as telas do
 * aluno fora da execução (o layout decide onde): a seta volta à execução no exercício em que o aluno estava, o miolo mostra
 * a bolinha pulsando, "Treino" e a duração ao vivo (a mesma conta do resumo, pelo horário de início) e o exercício atual, e
 * a lixeira descarta com confirmação. Treino de ontem esquecido aberto: a seta e o miolo abrem a tela "Salvar treino" daquele dia. A preferência `barraNoApp` desligada a esconde. Tocar fora da lixeira também volta ao treino. Região "Treino em andamento"; o pulso e
 * a entrada somem com "Reduzir animações".
 */
export function BarraDoTreinoEmAndamento() {
  const contexto = useTreinoEmAndamentoAtual();
  const { preferencias } = useTema();
  // "Barra no app" desligada (Preferências › Treino): só esconde; o treino segue em andamento para todo o resto.
  if (!contexto?.andamento || !preferencias.barraNoApp) return null;
  return <Barra contexto={contexto} andamento={contexto.andamento} />;
}

function Barra({ contexto, andamento }: { contexto: ValorDoTreinoEmAndamento; andamento: NonNullable<ValorDoTreinoEmAndamento['andamento']> }) {
  const { cores, marcaPeca } = useTema();
  const reduzido = useMovimentoReduzido();
  const dia = useSessaoDoDia(andamento.sessao.uid, andamento.data);
  const [confirmando, setConfirmando] = useState(false);
  const [descartando, setDescartando] = useState(false);
  const exercicios = dia.sessao?.exercicios ?? andamento.sessao.exercicios;
  const atual = exercicioDaBarra(exercicios, contexto.exercicioAtual(andamento.sessao.uid, andamento.data), dia);
  const doDia = atual ? dia.diaDe(atual) : null;
  // A mesma conta da tela do exercício: aquecimento e feeder não entram no "x de y séries".
  const contagem = doDia ? contagemDoExercicio(doDia, (uid) => dia.estaFeita(uid) || dia.estaPreenchida(uid), dia.config.metodologia) : null;
  const detalhe = !doDia ? andamento.sessao.nome : contagem?.total ? `${doDia.nome} · ${contagem.feitas} de ${contagem.total} ${contagem.total === 1 ? 'série' : 'séries'}` : doDia.nome;
  const router = useRouter();
  // Treino de ontem esquecido aberto: vai direto à tela de salvar daquele dia.
  const deOntem = andamento.data < dia.hoje;
  const voltar = () => (deOntem ? router.push(caminhoDoSalvar(andamento.sessao.uid, andamento.data)) : contexto.voltarAoTreino(atual?.uid ?? null));
  return (
    <Animated.View entering={reduzido ? undefined : FadeInDown.duration(200).reduceMotion(ReduceMotion.System)}
      role="region" aria-label="Treino em andamento" testID="barra-do-treino"
      style={[estilos.barra, { backgroundColor: cores.superficie, borderTopColor: cores.divisor }]}>
      <IconeBotao Icone={ChevronUp} rotulo={deOntem ? 'Salvar o treino de ontem' : 'Voltar ao treino'} aoTocar={voltar} />
      <Pressable accessibilityRole="button" accessibilityLabel={`${deOntem ? 'Treino de ontem não concluído. Abrir para salvar' : 'Abrir o treino'}: ${detalhe}`} onPress={voltar}
        style={(estado) => [estilos.miolo, { backgroundColor: sobre(estado) ? cores.superficie2 : 'transparent' }]}>
        <View style={estilos.linha}>
          <Pulso cor={marcaPeca} reduzido={reduzido} />
          <Texto style={estilos.rotulo}>{deOntem ? 'Treino de ontem não concluído' : 'Treino'}</Texto>
          {deOntem ? null : <Duracao versaoId={andamento.versaoId} sessaoUid={andamento.sessao.uid} data={andamento.data} hoje={dia.hoje} />}
        </View>
        <Texto variante="pequeno" numerico numberOfLines={2}>{detalhe}</Texto>
      </Pressable>
      {doDia && doDia.nome.length > 36 ? <DicaDeTexto rotulo="Ver nome completo do exercício em andamento" texto={doDia.nome} /> : null}
      <IconeBotao Icone={Trash2} rotulo="Descartar treino" cor={cores.perigo} aoTocar={() => setConfirmando(true)} />
      <PainelConfirmacao visivel={confirmando} titulo={PERGUNTA_DO_DESCARTE} mensagem={AVISO_DO_DESCARTE}
        rotuloConfirmar="Descartar treino" rotuloCancelar="Continuar treinando" perigo carregando={descartando}
        aoCancelar={() => setConfirmando(false)}
        aoConfirmar={() => {
          setDescartando(true);
          void contexto.descartar().then(() => { setDescartando(false); setConfirmando(false); });
        }} />
    </Animated.View>
  );
}

/** O exercício em que o aluno estava; sem ele (app reaberto), o primeiro com série por fazer, senão o primeiro. */
function exercicioDaBarra(exercicios: readonly ExercicioPlano[], atualUid: string | null, dia: Pick<ReturnType<typeof useSessaoDoDia>, 'diaDe' | 'estaFeita' | 'config'>) {
  return exercicios.find((e) => e.uid === atualUid) ?? exercicios.find((e) => !exercicioConcluido(dia.diaDe(e), dia.estaFeita, dia.config.metodologia)) ?? exercicios[0] ?? null;
}

/** O relógio de 1 s mora aqui: só este texto redesenha. O leitor de tela ouve minutos, sem anúncio a cada segundo. */
function Duracao({ versaoId, sessaoUid, data, hoje }: { versaoId: string; sessaoUid: string; data: string; hoje: string }) {
  const { cores } = useTema();
  const segundos = useDuracaoAoVivo(versaoId, sessaoUid, data, hoje);
  if (segundos === null) return null;
  return (
    <Texto style={[estilos.duracao, { color: cores.texto }]} accessibilityLabel={`há ${duracaoFalada(segundos)}`}>
      {textoDaDuracaoAoVivo(segundos)}
    </Texto>
  );
}

/** Bolinha que pulsa (opacidade, em laço); parada com "Reduzir animações". Decorativa: o texto "Treino" diz o que é. */
function Pulso({ cor, reduzido }: { cor: string; reduzido: boolean }) {
  const opacidade = useSharedValue(1);
  useEffect(() => {
    if (reduzido) {
      opacidade.set(1);
      return undefined;
    }
    opacidade.set(withRepeat(withTiming(0.35, { duration: 900 }), -1, true));
    return () => cancelAnimation(opacidade);
  }, [reduzido, opacidade]);
  const estilo = useAnimatedStyle(() => ({ opacity: opacidade.get() }));
  return <Animated.View aria-hidden style={[estilos.pulso, { backgroundColor: cor }, estilo]} />;
}

const estilos = StyleSheet.create({
  barra: { flexDirection: 'row', alignItems: 'center', gap: espaco(0.5), paddingHorizontal: espaco(1), paddingVertical: espaco(0.5), borderTopWidth: 1 },
  miolo: { flex: 1, minWidth: 0, minHeight: 44, justifyContent: 'center', borderRadius: 8, paddingHorizontal: espaco(1), gap: 2 },
  linha: { flexDirection: 'row', alignItems: 'center', gap: espaco(1) },
  rotulo: { fontFamily: fontes.semi, fontSize: 15 },
  duracao: { fontFamily: fontes.semi, fontSize: 15, fontVariant: ['tabular-nums'] },
  pulso: { width: 8, height: 8, borderRadius: 4 },
});
