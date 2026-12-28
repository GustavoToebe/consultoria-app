import { router } from 'expo-router';
import { CheckCheck, RotateCcw, Trophy } from 'lucide-react-native';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { FadeIn, ReduceMotion } from 'react-native-reanimated';

import type { Configuracao, Sessao } from '../api/tipos';
import { contagemDeSeries, podeConcluirEm } from '../dominio/conclusaoDoTreino';
import { conclusaoLiberada, motivoSemSeries } from '../dominio/conclusaoComSeries';
import { disponivelAPartirDe, resumoDaConclusao } from '../dominio/conclusaoNaTela';
import { rotuloDoConcluir } from '../dominio/destaqueDaConclusao';
import { useAluno } from '../offline/AlunoProvider';
import { useSessao } from '../sessao/SessaoProvider';
import { espaco } from '../tema/tokens';
import { useAviso } from '../ui/Aviso';
import { Botao } from '../ui/Botao';
import { LinhaDeAcoes } from '../ui/LinhaDeAcoes';
import { Selo } from '../ui/Selo';
import { Texto } from '../ui/Texto';
import { textoDoErro } from '../ui/erros';
import { MOTIVO_NA_PREVIA, useEmPrevia } from '../ui/emPrevia';
import { useMovimentoReduzido } from '../ui/useMovimentoReduzido';
import { FilaDeMidiaDoTreino } from './salvar/FilaDeMidiaDoTreino';
import { caminhoDoSalvar } from './salvar/rascunhoDoSalvar';
import { caminhoDaConclusao } from './useSessaoDoDia';

interface Props {
  /** Versão do plano executada (`treino.versaoId`). */
  versaoId: string;
  sessao: Sessao;
  /** Dia do treino na tela e o "hoje" do aparelho. */
  data: string;
  hoje: string;
  /** Metodologia da versão: a contagem "x de y" e o Completa/Parcial olham só as séries de trabalho e pós-trabalho (D6). */
  metodologia: Configuracao | null;
  /** A série (pelo `uid`) está feita nesta data? Dá a sugestão "Fiz tudo"/"Fiz em parte". */
  feita: (serieUid: string) => boolean;
  /** A série tem número digitado ainda sem registro? Também libera o botão (28/12): o "Salvar treino" pergunta por elas. */
  preenchida?: (serieUid: string) => boolean;
  /**
   * Um primário por área: o rodapé do último exercício (e o da lista quando não há o que começar) é primário; com todas
   * as séries marcadas, também o rodapé de qualquer exercício (`concluirEmDestaque`, B5). `fantasma`: no cartão do dia,
   * enquanto nenhuma série foi feita (15/12), abaixo do "Começar/Continuar". O primário sai na cor de ação cheia (22/12).
   */
  tipo: 'primario' | 'secundario' | 'fantasma';
  cheio?: boolean;
  /** Em data futura, mostra aqui a linha "Você poderá concluir..." (só num dos pontos da tela, para não repetir). */
  avisarDataFutura?: boolean;
  /** Mostra as fotos e o vídeo que ainda não enviaram (só num dos pontos da tela, como `avisarDataFutura`). */
  comFilaDeMidia?: boolean;
  /** Concluído: sem o "Ver resumo" daqui, porque a tela já o mostra como botão principal (divisão concluída hoje, 01/12). */
  semVerResumo?: boolean;
}

/**
 * "Concluir treino" (frente Engajamento, passo 0.1): o botão que abre a tela cheia "Salvar treino" (F3, 30/11; antes era
 * uma Folha), ou, depois de concluído, a linha "Treino concluído" com o resultado e a duração e, embaixo, "Ver resumo" e "Reabrir". O mesmo
 * componente vai no topo e no rodapé da lista do dia e do último exercício; todos leem a mesma conclusão do
 * `AlunoProvider`, então mostram o mesmo estado. A fila de mídia aparece só no ponto com `comFilaDeMidia`. Com a chave `retornoHabilitado` desligada não desenha nada.
 */
export function ConcluirTreino(props: Props) {
  return useEmPrevia() ? <ConcluirNaPrevia {...props} /> : <ConcluirDoAluno {...props} />;
}

/** "Ver como o aluno": o botão de quem ainda não concluiu, no mesmo lugar, desabilitado (concluir abre o Salvar do aluno). */
function ConcluirNaPrevia({ sessao, data, hoje, metodologia, feita, tipo, cheio, avisarDataFutura }: Props) {
  const { retornoHabilitado } = useSessao();
  if (!retornoHabilitado) return null;
  if (!podeConcluirEm(data, hoje)) return avisarDataFutura && data > hoje ? <Texto variante="suave">{disponivelAPartirDe(data)}</Texto> : null;
  const marcadas = contagemDeSeries(sessao, feita, metodologia);
  return <Botao rotulo={rotuloDoConcluir(marcadas.total, marcadas.feitas)} tipo={tipo === 'primario' ? 'acaoCheia' : tipo} cheio={cheio} Icone={CheckCheck} desabilitado motivo={MOTIVO_NA_PREVIA} aoTocar={() => undefined} />;
}

function ConcluirDoAluno({ versaoId, sessao, data, hoje, metodologia, feita, preenchida, tipo, cheio, avisarDataFutura, comFilaDeMidia, semVerResumo }: Props) {
  const { retornoHabilitado } = useSessao();
  const { sessaoConcluidaDe, reabrirTreino, sessoesConcluidasNoAparelho, midias, reenviarMidia, removerMidia } = useAluno();
  const { avisar } = useAviso();
  const reduzido = useMovimentoReduzido();
  const [reabrindo, setReabrindo] = useState(false);

  if (!retornoHabilitado) return null;
  if (!podeConcluirEm(data, hoje)) {
    return avisarDataFutura && data > hoje ? <Texto variante="suave">{disponivelAPartirDe(data)}</Texto> : null;
  }

  const conclusao = sessaoConcluidaDe(versaoId, sessao.uid, data);
  // B5 (30/10): com todas as séries marcadas o botão diz "Revisar e concluir treino"; o toque só abre o Salvar treino.
  const marcadas = contagemDeSeries(sessao, feita, metodologia);
  const rotulo = rotuloDoConcluir(marcadas.total, marcadas.feitas);
  const liberado = conclusaoLiberada(sessao, metodologia, (uid) => feita(uid) || !!preenchida?.(uid));

  const reabrir = async () => {
    setReabrindo(true);
    try {
      const r = await reabrirTreino({ planoVersaoId: versaoId, sessaoUid: sessao.uid, data });
      if (r.ok) avisar('Treino reaberto.', 'sucesso');
      else avisar(r.problemas.data ?? r.problemas.geral ?? 'Não foi possível reabrir o treino agora.', 'perigo');
    } catch (erro) {
      avisar(textoDoErro(erro), 'perigo');
    } finally {
      setReabrindo(false);
    }
  };

  // Fotos e vídeo deste treino ainda no aparelho (presos à conclusão gravada aqui): o que espera e o que não enviou.
  const doAparelho = sessoesConcluidasNoAparelho.find((c) => c.planoVersaoId === versaoId && c.sessaoUid === sessao.uid && c.data === data);
  const midiasDoTreino = doAparelho ? midias.filter((m) => m.sessaoConcluidaId === doAparelho.id) : [];
  const falhaAoMexer = (erro: unknown) => avisar(textoDoErro(erro), 'perigo');

  const ponto = conclusao?.concluida ? (
    <Animated.View
      entering={reduzido ? undefined : FadeIn.duration(180).reduceMotion(ReduceMotion.System)}
      style={estilos.concluido}>
      {/* Os selos e o resultado numa linha acima dos botões: o selo nunca encolhe (no Android, dividindo a linha com os
          botões, "Treino concluído" quebrava no meio da palavra, 01/12); o que não cabe desce inteiro para a linha de baixo. */}
      <View style={estilos.linhaDoSelo}>
        <View style={estilos.seloInteiro}><Selo texto="Treino concluído" tipo="sucesso" /></View>
        {conclusao.vistoEm ? <View style={estilos.seloInteiro}><Selo texto="Visto pelo treinador" tipo="sucesso" /></View> : null}
        {resumoDaConclusao(conclusao) ? (
          <Texto variante="suave" numerico style={estilos.resumo}>
            {resumoDaConclusao(conclusao)}
          </Texto>
        ) : null}
      </View>
      <LinhaDeAcoes>
        {semVerResumo ? null : (
          <Botao
            rotulo="Ver resumo"
            rotuloAcessivel="Ver o resumo do treino"
            tipo="secundario"
            Icone={Trophy}
            aoTocar={() => router.push(caminhoDaConclusao(sessao.uid, data))}
          />
        )}
        <Botao
          rotulo="Reabrir"
          rotuloAcessivel="Reabrir o treino"
          tipo="secundario"
          Icone={RotateCcw}
          carregando={reabrindo}
          aoTocar={() => void reabrir()}
        />
      </LinhaDeAcoes>
      {comFilaDeMidia ? (
        <FilaDeMidiaDoTreino midias={midiasDoTreino}
          aoTentarDeNovo={(id) => void reenviarMidia(id).catch(falhaAoMexer)} aoRemover={(id) => void removerMidia(id).catch(falhaAoMexer)} />
      ) : null}
    </Animated.View>
  ) : (
    // D1 (21/12): sem série marcada não conclui (a sessão só-guia, sim); o motivo fica sob o botão.
    <Botao rotulo={rotulo} tipo={tipo === 'primario' ? 'acaoCheia' : tipo} cheio={cheio} Icone={CheckCheck} desabilitado={!liberado} motivo={motivoSemSeries(sessao, feita)}
      aoTocar={() => router.push(caminhoDoSalvar(sessao.uid, data))} />
  );

  return ponto;
}

const estilos = StyleSheet.create({
  concluido: { gap: espaco(1) },
  linhaDoSelo: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: espaco(1), rowGap: espaco(0.5) },
  seloInteiro: { flexShrink: 0 },
  resumo: { flexShrink: 1 },
});
