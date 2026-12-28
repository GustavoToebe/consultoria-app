import { Check, Pencil, Play } from 'lucide-react-native';
import { useState, type ComponentProps } from 'react';

import type { ExercicioPlano } from '../../api/tipos';
import { fasesDoBloco } from '../../dominio/cardio';
import { chaveDoCardio } from '../../dominio/registroDeCardio';
import { todasAsSessoes } from '../../dominio/semanasDoTreino';
import { useAluno } from '../../offline/AlunoProvider';
import { useAviso } from '../../ui/Aviso';
import { Botao } from '../../ui/Botao';
import { LinhaDeAcoes } from '../../ui/LinhaDeAcoes';
import { PainelConfirmacao } from '../../ui/PainelConfirmacao';
import { Texto } from '../../ui/Texto';
import { CartaoSerieDeCardio } from '../CartaoSerieDeCardio';
import { alvoDoBloco, alvoDoRegistro, chegouAoFim, ehDoBloco, linhaDoCardio, type AlvoDoCardio, type VinculoDoCardio } from './alvoDoCardio';
import { CronometroDoCardio } from './CronometroDoCardio';
import { FolhaDoCardio } from './FolhaDoCardio';
import { useAcoesDoCardio } from './useAcoesDoCardio';

type Props = ComponentProps<typeof CartaoSerieDeCardio> & {
  exercicio: ExercicioPlano;
  data: string;
  /** `versaoId|serieUid|data` do bloco: só o bloco do plano em uso ganha cronômetro e registro. */
  execucao: string;
};

/**
 * O bloco de cardio na tela do aluno: o cartão de sempre mais o cronômetro guardado no aparelho, "Registrar o que fiz" e o
 * que já foi registrado. Desmarcar o ✓ com registro pergunta antes, porque apaga o registro (D4). A prévia do treinador usa o
 * `CartaoSerieDeCardio` puro: ela roda fora do `AlunoProvider` e não grava nada.
 */
export function BlocoDeCardio({ exercicio, data, execucao, ...cartao }: Props) {
  const { pacote, cardios, salvarCardio } = useAluno();
  const { avisar } = useAviso();
  const acoes = useAcoesDoCardio();
  const [folha, setFolha] = useState<AlvoDoCardio | null>(null);
  const [desmarcando, setDesmarcando] = useState(false);
  const { serie, numero, feita, aoMarcar } = cartao;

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
  const parado = !!andamento && andamento.timer.pausadoEm != null;
  // Terminado e parado = o fim já foi tratado (✓ e resumo): não corre de novo ao voltar à tela.
  const terminado = !!andamento && parado && chegouAoFim(andamento, andamento.timer.pausadoEm ?? 0);
  const intervalado = !!prescrito && fasesDoBloco(prescrito).length > 0;
  const comecar = () => acoes.comecar({ data, tipo, ...vinculo, cardio: prescrito });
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
      <CartaoSerieDeCardio {...cartao} aoMarcar={marcar} emCurso={!!andamento}
        controle={intervalado && !terminado ? {
          timer: andamento?.timer ?? null,
          aoIniciar: comecar,
          aoMudar: acoes.mudarTimer,
          aoParar: acoes.pedirDescarte,
          aoChegarAoFim: acoes.finalizar,
        } : undefined}
        // Já registrado: sem novo timer (salvar de novo apagaria o que foi digitado). O que está correndo continua à vista.
        semTimer={terminado || (!andamento && !!registro)}>
        {andamento && (terminado || !intervalado) ? <CronometroDoCardio andamento={andamento} acoes={acoes} de={doBloco} /> : null}
        {andamento && intervalado && !terminado && parado ? (
          <LinhaDeAcoes><Botao rotulo="Finalizar e registrar" rotuloAcessivel={`Finalizar e registrar o cardio ${doBloco}`} Icone={Check} tipo="secundario" aoTocar={() => acoes.finalizar()} /></LinhaDeAcoes>
        ) : null}
        {!andamento && registro ? <Texto numerico accessibilityLabel={`Registrado: ${linhaDoCardio(registro)}`}>{linhaDoCardio(registro)}</Texto> : null}
        {!andamento ? (
          <LinhaDeAcoes>
            {intervalado || feita || registro ? null : <Botao rotulo="Começar" rotuloAcessivel={`Começar cardio ${doBloco}`} Icone={Play} tipo="secundario" aoTocar={comecar} />}
            {registro
              ? <Botao rotulo="Editar registro" rotuloAcessivel={`Editar registro ${doBloco}`} Icone={Pencil} tipo="fantasma" aoTocar={() => setFolha(alvoDoRegistro(registro, prescrito))} />
              : <Botao rotulo="Registrar o que fiz" rotuloAcessivel={`Registrar o que fiz no bloco ${numero}`} Icone={Pencil} tipo="fantasma" aoTocar={() => setFolha(alvoDoBloco(vinculo, data, tipo, prescrito))} />}
          </LinhaDeAcoes>
        ) : null}
      </CartaoSerieDeCardio>
      {acoes.pecas}
      {folha ? <FolhaDoCardio alvo={folha} aoFechar={() => setFolha(null)} /> : null}
      <PainelConfirmacao visivel={desmarcando} titulo="Desmarcar apaga o que você registrou"
        mensagem={registro ? `${linhaDoCardio(registro)}. O bloco volta a ficar por fazer.` : undefined}
        rotuloCancelar="Manter" rotuloConfirmar="Desmarcar e apagar" perigo
        aoCancelar={() => setDesmarcando(false)} aoConfirmar={desmarcarEApagar} />
    </>
  );
}
