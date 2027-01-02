import { requisicao } from './cliente';

/**
 * Avisos de nota no treino (D7 e D15, regra de atenção `NOTA_NO_TREINO`): `GET /notas-de-exercicio/avisos?meus=&dias=` (`REGISTRO_LER`;
 * 503 `REGRAS_ATENCAO_INDISPONIVEIS` com a chave das regras desligada). Últimos 14 dias (ou `dias`, de 1 a 14), alunos ativos, até 50, vistos e não
 * vistos: os não vistos com dor primeiro, depois do mais novo ao mais antigo. Vem só o `trecho` (cortado no servidor), nulo sem `ALUNO_SENSIVEL_LER`: nunca o texto inteiro (D7, mantido pelo
 * Gustavo em 21/12). A nota inteira se busca ao abrir, em `notasDeExercicioDoAlunoParaTreinador` (`GET /alunos/{id}/notas-de-exercicio`). Dado do aluno: nunca em log nem em aviso.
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
  /** A nota inteira menciona dor ou lesão (o servidor lê o texto todo, também depois do trecho); nulo sem `ALUNO_SENSIVEL_LER`. */
  dor: boolean | null;
  /** Quem marcou como vista (a equipe toda vê o mesmo estado); nulo se ainda não foi vista ou se quem viu já saiu da equipe. */
  vistoPorNome: string | null;
}

export interface AvisosDeNotaNoTreino {
  avisos: AvisoDeNotaNoTreino[];
  /** Quantas notas há para ver na janela e no filtro Todos/Meus: exato, também das que o corte de 50 deixou de fora. */
  totalParaVer: number;
}

/** Marca a nota como vista para a equipe toda (`REGISTRO_REAGIR`; idempotente). Aviso de outra consultoria: 404. */
export const marcarNotaVista = (id: string) => requisicao<void>(`/notas-de-exercicio/avisos/${id}/visto`, { metodo: 'PUT' });

/** Desfaz o "visto" (o "Desfazer" do aviso rápido). */
export const desfazerNotaVista = (id: string) => requisicao<void>(`/notas-de-exercicio/avisos/${id}/visto`, { metodo: 'DELETE' });

/**
 * "Marcar todas como vistas": as notas da lista na tela (até 100 ids); devolve quantas passaram a vistas agora. O servidor nunca marca nota
 * de dor por aqui: a que vier na lista fica por ver e volta em `mantidasPorDor`.
 */
export const marcarNotasVistas = (ids: readonly string[]) =>
  requisicao<{ marcadas: number; mantidasPorDor: string[] }>('/notas-de-exercicio/avisos/vistas', { metodo: 'POST', corpo: { ids } });

/** `meus=true`: só os alunos de quem está logado (o critério de "Meus alunos"). `dias`: o filtro "Período", de 1 a 14 (o padrão). */
export const avisosDeNotaNoTreino = (meus: boolean, dias = 14) => {
  const q = [meus ? 'meus=true' : '', dias === 14 ? '' : `dias=${dias}`].filter(Boolean).join('&');
  return requisicao<AvisosDeNotaNoTreino>(`/notas-de-exercicio/avisos${q ? `?${q}` : ''}`);
};
