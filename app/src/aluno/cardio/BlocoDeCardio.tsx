import { Pencil, Play } from 'lucide-react-native';
import { useState, type ComponentProps } from 'react';

import type { Cardio, ExercicioPlano } from '../../api/tipos';
import { fasesDoBloco, nomeDaFase, voltaDaFase, type TimerDoBloco } from '../../dominio/cardio';
import { chaveDoCardio, tempoDoCardio } from '../../dominio/registroDeCardio';
import { todasAsSessoes } from '../../dominio/semanasDoTreino';
import { useAluno } from '../../offline/AlunoProvider';
import type { CardioEmAndamento } from '../../offline/repositorioLocal';
import { useAviso } from '../../ui/Aviso';
import { Botao } from '../../ui/Botao';
import { LinhaDeAcoes } from '../../ui/LinhaDeAcoes';
import { PainelConfirmacao } from '../../ui/PainelConfirmacao';
import { Texto } from '../../ui/Texto';
import { CartaoSerieDeCardio } from '../CartaoSerieDeCardio';
import { alvoDoBloco, alvoDoRegistro, chegouAoFim, ehDoBloco, linhaDoCardio, segundosDoAndamento, type VinculoDoCardio } from './alvoDoCardio';
import { useAcoesDoCardio } from './useAcoesDoCardio';
import { useAgora } from './useAgora';
import { useRelogioDoIntervalado } from './useRelogioDoIntervalado';

type Props = ComponentProps<typeof CartaoSerieDeCardio> & {
  exercicio: ExercicioPlano;
  data: string;
  /** `versaoId|serieUid|data` do bloco: só o bloco do plano em uso ganha cronômetro e registro. */
  execucao: string;
};

/**
 * O bloco de cardio na tela do aluno: o cartão de sempre mais "Começar" (a tela cheia), "Registrar o que fiz" e o que já foi
 * registrado. Ao salvar, a tela cheia volta a este exercício com o ✓ feito. Com o cardio deste bloco correndo e a tela cheia
 * fechada, o tempo fica aqui e é daqui que sai o fim do intervalado. Desmarcar o ✓ com registro pergunta antes, porque apaga o
 * registro (D4). A prévia do treinador usa o `CartaoSerieDeCardio` puro: ela roda fora do `AlunoProvider` e não grava nada.
 */
export function BlocoDeCardio({ exercicio, data, execucao, ...cartao }: Props) {
  const { pacote, cardios, salvarCardio } = useAluno();
  const { avisar } = useAviso();
  const { serie, numero, feita, aoMarcar } = cartao;
  const acoes = useAcoesDoCardio({ noExercicio: true, aoMarcar: () => { if (!feita) aoMarcar(true); } });
  const [desmarcando, setDesmarcando] = useState(false);

  const treino = pacote?.pacote.treino;
  const sessao = treino && execucao === `${treino.versaoId}|${serie.uid}|${data}`
    ? todasAsSessoes(treino.conteudo).find((s) => s.exercicios.some((e) => e.uid === exercicio.uid)) : undefined;
  if (!treino || !sessao) return <CartaoSerieDeCardio {...cartao} />;

  const vinculo: VinculoDoCardio = { planoVersaoId: treino.versaoId, sessaoUid: sessao.uid, exercicioUid: exercicio.uid, serieUid: serie.uid, exercicioId: exercicio.exercicioId ?? null };
  const tipo = (exercicio.exercicioId && pacote.pacote.tiposDeCardio?.[exercicio.exercicioId]) || null;
  const prescrito = serie.cardio ?? null;
  const chave = chaveDoCardio({ ...vinculo, id: '', data });
  const registro = cardios.find((c) => chaveDoCardio(c) === chave) ?? null;
  const andamento = ehDoBloco(acoes.andamento, vinculo, data) ? acoes.andamento : null;
  const pausadoEm = andamento?.timer.pausadoEm;
  // Terminado e parado = o fim já foi tratado (✓ e "Como foi?"): não corre de novo ao voltar à tela.
  const terminado = !!andamento && pausadoEm != null && chegouAoFim(andamento, pausadoEm);
  const fases = andamento?.cardio && fasesDoBloco(andamento.cardio).length ? andamento.cardio : null;
  const doBloco = `do bloco ${numero}`;

  const marcar = (concluida: boolean) => {
    if (!concluida && registro) return setDesmarcando(true);
    // Desfez o ✓ do fim do timer: o tempo guardado sai junto, senão a faixa cobraria um cardio que o aluno desfez.
    if (!concluida && terminado) acoes.encerrar();
    aoMarcar(concluida);
  };
  const desmarcarEApagar = () => {
    setDesmarcando(false);
    if (!registro) return;
    if (terminado) acoes.encerrar();
    aoMarcar(false);
    salvarCardio({ ...registro, removido: true }).catch(() => avisar('O bloco foi desmarcado, mas o registro não foi apagado. Apague em Histórico.', 'perigo'));
  };

  return (
    <>
      <CartaoSerieDeCardio {...cartao} aoMarcar={marcar} emCurso={!!andamento} semTimer>
        {andamento ? (
          <>
            {fases && !terminado
              // Um dono por vez para o fim: com a tela cheia aberta, é ela quem conta.
              ? acoes.aberta ? null : <TempoDaFase timer={andamento.timer} cardio={fases} aoTerminar={acoes.chegarAoFim} />
              : <TempoDoBloco andamento={andamento} terminado={terminado} />}
            <LinhaDeAcoes>
              <Botao rotulo={terminado ? 'Salvar cardio' : 'Continuar'} rotuloAcessivel={`${terminado ? 'Salvar' : 'Continuar'} cardio ${doBloco}`} Icone={terminado ? undefined : Play} tipo="secundario" aoTocar={acoes.abrir} />
            </LinhaDeAcoes>
          </>
        ) : (
          <>
            {registro ? <Texto numerico accessibilityLabel={`Registrado: ${linhaDoCardio(registro)}`}>{linhaDoCardio(registro)}</Texto> : null}
            <LinhaDeAcoes>
              {feita || registro ? null : <Botao rotulo="Começar" rotuloAcessivel={`Começar cardio ${doBloco}`} Icone={Play} tipo="secundario" aoTocar={() => acoes.comecar({ data, tipo, ...vinculo, cardio: prescrito })} />}
              {registro
                ? <Botao rotulo="Editar registro" rotuloAcessivel={`Editar registro ${doBloco}`} Icone={Pencil} tipo="fantasma" aoTocar={() => acoes.registrar(alvoDoRegistro(registro, prescrito))} />
                : <Botao rotulo="Registrar o que fiz" rotuloAcessivel={`Registrar o que fiz no bloco ${numero}`} Icone={Pencil} tipo="fantasma" aoTocar={() => acoes.registrar(alvoDoBloco(vinculo, data, tipo, prescrito))} />}
            </LinhaDeAcoes>
          </>
        )}
      </CartaoSerieDeCardio>
      {acoes.pecas}
      <PainelConfirmacao visivel={desmarcando} titulo="Desmarcar apaga o que você registrou"
        mensagem={registro ? `${linhaDoCardio(registro)}. O bloco volta a ficar por fazer.` : undefined}
        rotuloCancelar="Manter" rotuloConfirmar="Desmarcar e apagar" perigo
        aoCancelar={() => setDesmarcando(false)} aoConfirmar={desmarcarEApagar} />
    </>
  );
}

function TempoDoBloco({ andamento, terminado }: { andamento: CardioEmAndamento; terminado: boolean }) {
  const pausado = andamento.timer.pausadoEm != null;
  const agora = useAgora(!pausado);
  return <Texto variante="bloco" numerico>{[tempoDoCardio(segundosDoAndamento(andamento, agora)), terminado ? 'Terminado, falta salvar' : pausado ? 'Pausado' : null].filter(Boolean).join(' · ')}</Texto>;
}

/** A fase de agora, com a tela cheia fechada: vibra na troca e entrega o fim, como ela. */
function TempoDaFase({ timer, cardio, aoTerminar }: { timer: TimerDoBloco; cardio: Cardio; aoTerminar: (parado: TimerDoBloco) => void }) {
  const { relogio } = useRelogioDoIntervalado({ timer, cardio, textoDoFim: 'Cardio concluído', aoTerminar });
  if (!relogio) return null;
  const volta = voltaDaFase(relogio.fase, cardio);
  return <Texto variante="bloco" numerico>{[`${nomeDaFase(relogio.fase, cardio)} ${relogio.texto}`, volta ? `Intervalo ${volta}` : null, relogio.pausado ? 'Pausado' : null].filter(Boolean).join(' · ')}</Texto>;
}
