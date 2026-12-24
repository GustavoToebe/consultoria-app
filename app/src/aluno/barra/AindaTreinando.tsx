import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { AppState } from 'react-native';

import { conclusaoLiberada } from '../../dominio/conclusaoComSeries';
import { contagemDeSeries, DURACAO_MAXIMA_SEGUNDOS, DURACAO_MINIMA_SEGUNDOS, sugestaoDoResultado } from '../../dominio/conclusaoDoTreino';
import { CONFIGURACAO_PADRAO } from '../../dominio/metodologiaPadrao';
import { duracaoAteUltimaSerie, treinoEsquecido } from '../../dominio/treinoEmAndamento';
import { useAluno } from '../../offline/AlunoProvider';
import { useAviso } from '../../ui/Aviso';
import { Botao } from '../../ui/Botao';
import { PainelConfirmacao } from '../../ui/PainelConfirmacao';
import { caminhoDaConclusao } from '../useSessaoDoDia';
import { useTreinoEmAndamentoAtual } from './TreinoEmAndamento';

/** Hora local "10:05" de um instante ISO. */
const hora = (iso: string) => {
  const d = new Date(iso);
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
};

/**
 * "Ainda treinando?" (pedido de 30/11): ao abrir o app (ou voltar a ele) com um treino em andamento há mais de 4 h sem série
 * marcada (`dominio/treinoEmAndamento.treinoEsquecido`). Concluir usa a última série marcada como fim (sem ela não há como
 * concluir e a opção não aparece), Continuar fecha e Descartar tira só o andamento (as séries marcadas ficam). Uma pergunta por abertura: Continuar não a
 * repete até o app voltar do segundo plano. Painel na tela, nada de `alert()`.
 */
export function AindaTreinando() {
  const contexto = useTreinoEmAndamentoAtual();
  const { concluirTreino, registroDe, pacote } = useAluno();
  const { avisar } = useAviso();
  const andamento = contexto?.andamento ?? null;
  // A pergunta vale para um treino e uma abertura: a chave muda ao voltar do segundo plano (nova conferência).
  const [abertura, setAbertura] = useState(0);
  const [respondida, setRespondida] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);
  useEffect(() => {
    const assinatura = AppState.addEventListener('change', (estado) => { if (estado === 'active') setAbertura((n) => n + 1); });
    return () => assinatura.remove();
  }, []);
  const chave = andamento ? `${andamento.versaoId}|${andamento.sessao.uid}|${andamento.data}|${abertura}` : null;
  // Conferido a cada desenho: a tela redesenha ao abrir, ao voltar do segundo plano e quando o treino muda.
  if (!contexto || !andamento || respondida === chave || !treinoEsquecido(andamento, new Date())) return null;

  const fechar = () => setRespondida(chave);
  const duracao = duracaoAteUltimaSerie(andamento);
  const metodologia = pacote?.pacote.treino?.conteudo.metodologia?.configuracao ?? CONFIGURACAO_PADRAO;
  // Precisa de uma série ainda marcada (D1, 21/12): a última pode ter sido desmarcada depois.
  const podeConcluir = !!andamento.ultimaSerieEm
    && conclusaoLiberada(andamento.sessao, metodologia, (uid) => !!registroDe(andamento.versaoId, uid, andamento.data)?.concluida);
  const concluir = async () => {
    setOcupado(true);
    const { total, feitas } = contagemDeSeries(andamento.sessao, (uid) => !!registroDe(andamento.versaoId, uid, andamento.data)?.concluida, metodologia);
    const valida = duracao !== null && duracao >= DURACAO_MINIMA_SEGUNDOS && duracao <= DURACAO_MAXIMA_SEGUNDOS;
    const r = await concluirTreino({
      planoVersaoId: andamento.versaoId, sessaoUid: andamento.sessao.uid, data: andamento.data,
      resultado: sugestaoDoResultado(total, feitas), duracaoSegundos: valida ? duracao : null, comentario: null,
    }).catch(() => null);
    setOcupado(false);
    if (!r?.ok) return avisar('Não foi possível concluir o treino. Abra o treino e conclua por lá.', 'perigo');
    fechar();
    router.push(caminhoDaConclusao(andamento.sessao.uid, andamento.data));
  };
  const ultima = andamento.ultimaSerieEm ? `A última série foi marcada às ${hora(andamento.ultimaSerieEm)}.` : 'Nenhuma série foi marcada.';
  return (
    <PainelConfirmacao visivel titulo="Ainda treinando?"
      mensagem={`O treino ${andamento.sessao.nome} ficou aberto. ${ultima}${podeConcluir ? ' Concluir usa esse horário como fim.' : ''}`}
      rotuloConfirmar={podeConcluir ? 'Concluir treino' : 'Continuar'} rotuloCancelar={podeConcluir ? 'Continuar' : 'Fechar'}
      carregando={ocupado}
      aoCancelar={fechar}
      aoConfirmar={() => (podeConcluir ? void concluir() : fechar())}>
      <Botao rotulo="Descartar treino" tipo="perigo" cheio
        aoTocar={() => { setOcupado(true); void contexto.descartar().then(() => { setOcupado(false); fechar(); }); }} />
    </PainelConfirmacao>
  );
}
