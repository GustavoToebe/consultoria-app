import { normalizarTreino } from '../../dominio/editorTreino';
import { diaDaSemana, hojeIso } from '../../dominio/formatos';
import { estadoDoHoje } from '../../dominio/inicioDoAluno';
import { daSemana, quantasSemanas, semanaSugerida } from '../../dominio/semanasDoTreino';
import { useAluno } from '../../offline/AlunoProvider';
import { caminhoDaSessao } from '../useSessaoDoDia';

/** O caminho do treino de hoje, com a mesma conta do cartão "Hoje"; `null` sem treino hoje ou com ele já concluído. */
export function useTreinoDeHoje() {
  const { pacote, sessaoConcluidaDe } = useAluno();
  const treino = pacote?.pacote.treino ?? null;
  if (!treino) return null;
  const hoje = hojeIso();
  const completo = normalizarTreino(treino.conteudo);
  const conteudo = daSemana(completo, semanaSugerida(quantasSemanas(completo), treino.inicio, hoje));
  const estado = estadoDoHoje({ conteudo, dia: diaDaSemana(), carregando: false, erro: false, recusado: false });
  if (estado.tipo !== 'treino' || sessaoConcluidaDe(treino.versaoId, estado.sessao.uid, hoje)?.concluida) return null;
  return caminhoDaSessao(estado.sessao.uid, hoje);
}
