import { requisicao } from './cliente';

/**
 * Avisos de nota no treino (D7 e D15, regra de atenção `NOTA_NO_TREINO`): `GET /notas-de-exercicio/avisos?meus=` (`REGISTRO_LER`;
 * 503 `REGRAS_ATENCAO_INDISPONIVEIS` com a chave das regras desligada). Últimos 14 dias, alunos ativos, até 50, do mais novo ao
 * mais antigo, vistos e não vistos. Vem o `trecho` (cortado no servidor) e o `texto` inteiro, os dois nulos sem `ALUNO_SENSIVEL_LER` (o texto inteiro desde o
 * bloco 14, 21/12: o modal mostra a nota toda e a busca de dor lê tudo). Dado do aluno: nunca em log nem em aviso.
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
  /** A nota inteira (o modal mostra tudo e a busca de dor lê tudo); nulo sem `ALUNO_SENSIVEL_LER`. Dado de saúde: nunca em log. */
  texto: string | null;
  /** Quem marcou como vista (a equipe toda vê o mesmo estado); nulo se ainda não foi vista ou se quem viu já saiu da equipe. */
  vistoPorNome: string | null;
}

export interface AvisosDeNotaNoTreino {
  avisos: AvisoDeNotaNoTreino[];
}

/** Marca a nota como vista para a equipe toda (`REGISTRO_REAGIR`; idempotente). Aviso de outra consultoria: 404. */
export const marcarNotaVista = (id: string) => requisicao<void>(`/notas-de-exercicio/avisos/${id}/visto`, { metodo: 'PUT' });

/** Desfaz o "visto" (o "Desfazer" do aviso rápido). */
export const desfazerNotaVista = (id: string) => requisicao<void>(`/notas-de-exercicio/avisos/${id}/visto`, { metodo: 'DELETE' });

/** "Marcar todas como vistas": as notas da lista na tela (até 100 ids); devolve quantas passaram a vistas agora. */
export const marcarNotasVistas = (ids: readonly string[]) =>
  requisicao<{ marcadas: number }>('/notas-de-exercicio/avisos/vistas', { metodo: 'POST', corpo: { ids } });

/** `meus=true`: só os alunos de quem está logado (o critério de "Meus alunos"). */
export const avisosDeNotaNoTreino = (meus: boolean) =>
  requisicao<AvisosDeNotaNoTreino>(`/notas-de-exercicio/avisos${meus ? '?meus=true' : ''}`);
