import { requisicao } from './cliente';

/**
 * Avisos de nota no treino (D7, regra de atenção `NOTA_NO_TREINO`): `GET /notas-de-exercicio/avisos?meus=` (`REGISTRO_LER`;
 * 503 `REGRAS_ATENCAO_INDISPONIVEIS` com a chave das regras desligada). Últimos 14 dias, alunos ativos, até 50, do mais novo ao
 * mais antigo. Nunca traz o texto da nota: ele só existe na ficha (`/alunos/{id}/notas-de-exercicio`, `ALUNO_SENSIVEL_LER`).
 */
export interface AvisoDeNotaNoTreino {
  id: string;
  alunoId: string;
  alunoNome: string;
  /** Nulo se o exercício já não está na versão do plano em que a nota foi escrita. */
  exercicioNome: string | null;
  /** Dia do treino, AAAA-MM-DD. */
  data: string;
  /** Instante ISO em que a nota chegou. */
  criadoEm: string;
  /** Sempre nulo por enquanto: o "Visto" ainda não existe na API. */
  vistoEm: string | null;
}

export interface AvisosDeNotaNoTreino {
  avisos: AvisoDeNotaNoTreino[];
}

/** `meus=true`: só os alunos de quem está logado (o critério de "Meus alunos"). */
export const avisosDeNotaNoTreino = (meus: boolean) =>
  requisicao<AvisosDeNotaNoTreino>(`/notas-de-exercicio/avisos${meus ? '?meus=true' : ''}`);
