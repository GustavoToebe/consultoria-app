import type { Sessao, TreinoAtual } from '../../api/tipos';
import { normalizarTreino } from '../../dominio/editorTreino';
import { diaDaSemana } from '../../dominio/formatos';
import { estadoDoHoje } from '../../dominio/inicioDoAluno';
import { daSemana, quantasSemanas, semanaSugerida } from '../../dominio/semanasDoTreino';
import { useAluno } from '../../offline/AlunoProvider';
import { useHojeIso } from '../useDiaDeHoje';
import { caminhoDaSessao } from '../useSessaoDoDia';

/** A sessão de hoje no plano em uso, com a mesma conta do cartão "Hoje"; `null` sem treino hoje. */
export function sessaoDeHoje(treino: TreinoAtual | null | undefined, hoje: string): Sessao | null {
  if (!treino) return null;
  const completo = normalizarTreino(treino.conteudo);
  const conteudo = daSemana(completo, semanaSugerida(quantasSemanas(completo), treino.inicio, hoje));
  const estado = estadoDoHoje({ conteudo, dia: diaDaSemana(new Date(`${hoje}T12:00:00`)), carregando: false, erro: false, recusado: false });
  return estado.tipo === 'treino' ? estado.sessao : null;
}

/** O caminho do treino de hoje; `null` sem treino hoje ou com ele já concluído. */
export function useTreinoDeHoje() {
  const hoje = useHojeIso();
  const { pacote, sessaoConcluidaDe } = useAluno();
  const treino = pacote?.pacote.treino ?? null;
  const sessao = sessaoDeHoje(treino, hoje);
  if (!treino || !sessao || sessaoConcluidaDe(treino.versaoId, sessao.uid, hoje)?.concluida) return null;
  return caminhoDaSessao(sessao.uid, hoje);
}
