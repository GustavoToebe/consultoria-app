import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { AppState } from 'react-native';

import { conclusaoLiberada } from '../../dominio/conclusaoComSeries';
import { contagemDeSeries, DURACAO_MAXIMA_SEGUNDOS, DURACAO_MINIMA_SEGUNDOS, sugestaoDoResultado } from '../../dominio/conclusaoDoTreino';
import { CONFIGURACAO_PADRAO } from '../../dominio/metodologiaPadrao';
import { chavesDoTreino, situacaoDaPreenchida } from '../../dominio/preenchidas';
import { duracaoAteUltimaSerie, treinoEsquecido } from '../../dominio/treinoEmAndamento';
import { useAluno } from '../../offline/AlunoProvider';
import { useAviso } from '../../ui/Aviso';
import { Botao } from '../../ui/Botao';
import { PainelConfirmacao } from '../../ui/PainelConfirmacao';
import { caminhoDoSalvar } from '../salvar/rascunhoDoSalvar';
import { caminhoDaConclusao } from '../useSessaoDoDia';
import { useTreinoEmAndamentoAtual } from './TreinoEmAndamento';

/** Hora local "10:05" de um instante ISO. */
const hora = (iso: string) => {
  const d = new Date(iso);
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
};

/**
 * "Ainda treinando?" (pedido de 30/11): ao abrir o app (ou voltar a ele) com um treino em andamento há mais de 90 min sem série
 * marcada nem preenchida (`dominio/treinoEmAndamento.treinoEsquecido`). Concluir usa a última série marcada como fim (sem série marcada nem
 * preenchida a opção não aparece); com série preenchida ainda por salvar, abre o "Salvar treino", que pergunta por ela, Continuar fecha e Descartar tira só o andamento (as séries marcadas ficam). Uma pergunta por abertura: Continuar não a
 * repete até o app voltar do segundo plano. Painel na tela, nada de `alert()`.
 */
export function AindaTreinando() {
  const contexto = useTreinoEmAndamentoAtual();
  const { concluirTreino, registroDe, pacote, rascunhosDeSerie } = useAluno();
  const { avisar } = useAviso();
  const andamento = contexto?.andamento ?? null;
  // A pergunta vale para um treino e uma abertura: o instante dela muda ao voltar do segundo plano (nova conferência).
  const [abertura, setAbertura] = useState(() => Date.now());
  const [respondida, setRespondida] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);
  useEffect(() => {
    const assinatura = AppState.addEventListener('change', (estado) => { if (estado === 'active') setAbertura(Date.now()); });
    return () => assinatura.remove();
  }, []);
  const chave = andamento ? `${andamento.versaoId}|${andamento.sessao.uid}|${andamento.data}|${abertura}` : null;
  const digitadas = andamento
    ? chavesDoTreino(rascunhosDeSerie, { planoVersaoId: andamento.versaoId, sessaoUid: andamento.sessao.uid, data: andamento.data })
      .map((c) => rascunhosDeSerie[c]!).filter((r) => !['NADA', 'INVALIDA'].includes(situacaoDaPreenchida(r)))
    : [];
  const ultimaAtividade = [andamento?.ultimaSerieEm, ...digitadas.map((r) => r.em)].filter((x): x is string => !!x).sort().at(-1) ?? null;
  // Conferido a cada desenho: a tela redesenha ao abrir, ao voltar do segundo plano e quando o treino muda.
  if (!contexto || !andamento || respondida === chave || !treinoEsquecido({ inicio: andamento.inicio, ultimaSerieEm: ultimaAtividade }, new Date(abertura))) return null;

  const fechar = () => setRespondida(chave);
  const duracao = duracaoAteUltimaSerie(andamento);
  const metodologia = pacote?.pacote.treino?.conteudo.metodologia?.configuracao ?? CONFIGURACAO_PADRAO;
  // Precisa de uma série ainda marcada (D1, 21/12): a última pode ter sido desmarcada depois.
  const podeConcluir = digitadas.length > 0 || (!!andamento.ultimaSerieEm
    && conclusaoLiberada(andamento.sessao, metodologia, (uid) => !!registroDe(andamento.versaoId, uid, andamento.data)?.concluida));
  const concluir = async () => {
    if (digitadas.length) {
      fechar();
      return router.push(caminhoDoSalvar(andamento.sessao.uid, andamento.data));
    }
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
  const ultima = digitadas.length ? (digitadas.length === 1 ? 'Há 1 série preenchida sem salvar.' : `Há ${digitadas.length} séries preenchidas sem salvar.`) : andamento.ultimaSerieEm ? `A última série foi marcada às ${hora(andamento.ultimaSerieEm)}.` : 'Nenhuma série foi marcada.';
  return (
    <PainelConfirmacao visivel titulo="Ainda treinando?"
      mensagem={`O treino ${andamento.sessao.nome} ficou aberto. ${ultima}${podeConcluir && !digitadas.length ? ' Concluir usa esse horário como fim.' : ''}`}
      rotuloConfirmar={podeConcluir ? 'Concluir treino' : 'Continuar'} rotuloCancelar={podeConcluir ? 'Continuar' : 'Fechar'}
      carregando={ocupado}
      aoCancelar={fechar}
      aoConfirmar={() => (podeConcluir ? void concluir() : fechar())}>
      <Botao rotulo="Descartar treino" tipo="perigo" cheio
        aoTocar={() => { setOcupado(true); void contexto.descartar().then(() => { setOcupado(false); fechar(); }); }} />
    </PainelConfirmacao>
  );
}
