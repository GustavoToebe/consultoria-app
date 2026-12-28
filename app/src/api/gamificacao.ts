import { requisicao } from './cliente';
import type {
  ConfiguracaoDaGamificacao, Emblema, FimDeTemporada, GamificacaoDoAluno, HistoricoDeTemporadas, NovidadesDaGamificacao, PaginaDoExtrato, PatenteNova,
  PeriodoDoRanking, Ranking, RegrasDaGamificacao, ResumoDaGamificacao,
} from './gamificacaoTipos';

export const obterResumoDaGamificacao = () => requisicao<ResumoDaGamificacao>('/aluno/gamificacao');
export const listarEmblemas = () => requisicao<Emblema[]>('/aluno/gamificacao/emblemas');
export const obterExtratoDeXp = (pagina: number) => requisicao<PaginaDoExtrato>(`/aluno/gamificacao/extrato?pagina=${pagina}`);
export const obterNovidadesDaGamificacao = () => requisicao<NovidadesDaGamificacao>('/aluno/gamificacao/novidades');
export const marcarNovidadesVistas = () => requisicao<void>('/aluno/gamificacao/novidades/vistas', { metodo: 'POST' });
/** Logo antes de comemorar a subida de patente: a API devolve o que mostrar uma vez só por aluno, em qualquer aparelho; nulo, nada. */
export const pedirComemoracaoDaPatente = () => requisicao<{ patenteNova: PatenteNova | null }>('/aluno/gamificacao/patente/comemorada', { metodo: 'POST' });
export const obterTemporadas = () => requisicao<HistoricoDeTemporadas>('/aluno/gamificacao/temporadas');
/** Logo antes de mostrar o fim da temporada: como a da patente, a API devolve uma vez só por aluno. */
export const pedirFimDaTemporada = () => requisicao<{ fimDeTemporada: FimDeTemporada | null }>('/aluno/gamificacao/temporada/comemorada', { metodo: 'POST' });
export const usarMolduraDaTemporada = (usar: boolean) => requisicao<void>('/aluno/gamificacao/moldura', { metodo: 'PUT', corpo: { usar } });
/** `mes` em `AAAA-MM`; sem ele, o mês atual (Brasília). */
export const obterRanking = ({ periodo, mes }: { periodo: PeriodoDoRanking; mes?: string | null }) =>
  requisicao<Ranking>(`/aluno/gamificacao/ranking?periodo=${periodo}${mes ? `&mes=${encodeURIComponent(mes)}` : ''}`);
export const participarDoRanking = (participa: boolean) =>
  requisicao<void>('/aluno/gamificacao/ranking/participacao', { metodo: 'PUT', corpo: { participa } });
/** "Ver ranking" no aviso do Início: marca como visto (idempotente). Sair pelo `participarDoRanking` também marca. */
export const marcarAvisoDoRankingVisto = () => requisicao<void>('/aluno/gamificacao/ranking/aviso/visto', { metodo: 'POST' });
export const avisarEmblemas = (avisar: boolean) => requisicao<void>('/aluno/gamificacao/avisos', { metodo: 'PUT', corpo: { avisar } });

export const obterGamificacaoDoAluno = (alunoId: string) =>
  requisicao<GamificacaoDoAluno>(`/alunos/${encodeURIComponent(alunoId)}/gamificacao`);
export const obterConfiguracaoDaGamificacao = () => requisicao<ConfiguracaoDaGamificacao>('/consultoria/gamificacao');
export const alterarConfiguracaoDaGamificacao = (corpo: ConfiguracaoDaGamificacao) =>
  requisicao<ConfiguracaoDaGamificacao>('/consultoria/gamificacao', { metodo: 'PUT', corpo });
export const obterRegrasDaGamificacao = () => requisicao<RegrasDaGamificacao>('/consultoria/gamificacao/regras');
export const obterRegrasParaOAluno = () => requisicao<RegrasDaGamificacao>('/aluno/gamificacao/regras');
