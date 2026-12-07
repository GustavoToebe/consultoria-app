import { requisicao } from './cliente';

/**
 * Avisos de nota no treino (D7 e D15, regra de atenção `NOTA_NO_TREINO`): `GET /notas-de-exercicio/avisos?meus=` (`REGISTRO_LER`;
 * 503 `REGRAS_ATENCAO_INDISPONIVEIS` com a chave das regras desligada). Últimos 14 dias, alunos ativos, até 50, do mais novo ao
 * mais antigo, vistos e não vistos. O texto inteiro da nota continua só na ficha (`/alunos/{id}/notas-de-exercicio`); aqui vem
 * só o `trecho`, cortado no servidor e nulo sem `ALUNO_SENSIVEL_LER`. Dado do aluno: nunca em log nem em aviso.
 */
export interface AvisoDeNotaNoTreino {
  id: string;
  alunoId: string;
  alunoNome: string;
  /** Nulo se o exercício já não está na versão do plano em que a nota foi escrita. */
  exercicioNome: string | null;
  /** Exercício na versão do plano (o `uid` do plano, não o da biblioteca). */
  exercicioUid: string;
  /** Sessão do plano em que a nota foi escrita: com `data`, acha o treino concluído para o "Ver treino". */
  sessaoUid: string;
  /** Dia do treino, AAAA-MM-DD. */
  data: string;
  /** Instante ISO em que a nota chegou. */
  criadoEm: string;
  /** Quando o treinador abriu o treino com a nota (`PUT .../notas/visto`, D15); nulo = ainda para ver. Texto novo zera. */
  vistoEm: string | null;
  /** Começo da nota, cortado no servidor; nulo sem `ALUNO_SENSIVEL_LER`. */
  trecho: string | null;
}

export interface AvisosDeNotaNoTreino {
  avisos: AvisoDeNotaNoTreino[];
}

/** `meus=true`: só os alunos de quem está logado (o critério de "Meus alunos"). */
export const avisosDeNotaNoTreino = (meus: boolean) =>
  requisicao<AvisosDeNotaNoTreino>(`/notas-de-exercicio/avisos${meus ? '?meus=true' : ''}`);
