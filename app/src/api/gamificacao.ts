import { requisicao } from './cliente';
import type {
  ConfiguracaoDaGamificacao, Emblema, EstiloDoElo, FimDeTemporada, GamificacaoDoAluno, HistoricoDeTemporadas, NovidadesDaGamificacao, PaginaDoExtrato, PatenteNova,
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
/** 422 `ESTILO_DO_ELO_INDISPONIVEL` se a consultoria desligou o estilo. */
export const usarEstiloDoElo = (estilo: EstiloDoElo) =>
  requisicao<void>('/aluno/gamificacao/estilo-do-elo', { metodo: 'PUT', corpo: { estilo } });
export const obterRanking = (periodo: PeriodoDoRanking) => requisicao<Ranking>(`/aluno/gamificacao/ranking?periodo=${periodo}`);
export const participarDoRanking = (participa: boolean) =>
  requisicao<void>('/aluno/gamificacao/ranking/participacao', { metodo: 'PUT', corpo: { participa } });
/** A tela do aviso apareceu para o aluno (idempotente): é o único jeito de marcar como visto. */
export const marcarAvisoDoRankingVisto = () => requisicao<void>('/aluno/gamificacao/ranking/aviso/visto', { metodo: 'POST' });
export const avisarEmblemas = (avisar: boolean) => requisicao<void>('/aluno/gamificacao/avisos', { metodo: 'PUT', corpo: { avisar } });

export const obterGamificacaoDoAluno = (alunoId: string) =>
  requisicao<GamificacaoDoAluno>(`/alunos/${encodeURIComponent(alunoId)}/gamificacao`);
export const obterConfiguracaoDaGamificacao = () => requisicao<ConfiguracaoDaGamificacao>('/consultoria/gamificacao');
export const alterarConfiguracaoDaGamificacao = (corpo: ConfiguracaoDaGamificacao) =>
  requisicao<ConfiguracaoDaGamificacao>('/consultoria/gamificacao', { metodo: 'PUT', corpo });
export const obterRegrasDaGamificacao = () => requisicao<RegrasDaGamificacao>('/consultoria/gamificacao/regras');
export const obterRegrasParaOAluno = () => requisicao<RegrasDaGamificacao>('/aluno/gamificacao/regras');
