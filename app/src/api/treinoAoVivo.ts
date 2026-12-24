import { requisicao } from './cliente';

/** Acompanhamento ao vivo (`TreinoAoVivoDtos`): o sinal do aluno e a leitura da equipe. Sem foto, nota nem observação. */
export interface SinalDoTreino {
  planoVersaoId: string;
  sessaoUid: string;
  data: string;
  exercicioUid: string | null;
  iniciadoEm: string | null;
  /** `false` = concluiu ou descartou. */
  ativo: boolean;
  /** Ordem dos sinais deste aparelho. */
  sequencia: number;
}

export interface AlunoTreinando {
  alunoId: string;
  nome: string;
  sessao: string;
  exercicio: string | null;
  seriesFeitas: number;
  seriesTotal: number;
  atualizadoHaSegundos: number;
  atrasado: boolean;
}

export interface TreinandoAgora {
  itens: AlunoTreinando[];
}

export interface SerieAoVivo {
  tipo: string;
  feita: boolean;
  carga: number | null;
  repeticoes: number | null;
}

export interface TreinoAoVivoDetalhe {
  sessao: string;
  iniciadoEm: string;
  duracaoSegundos: number;
  atualizadoHaSegundos: number;
  atrasado: boolean;
  seriesFeitas: number;
  seriesTotal: number;
  volumeKg: number | null;
  exercicios: { nome: string; atual: boolean; series: SerieAoVivo[] }[];
}

export const sinalDoTreino = (corpo: SinalDoTreino) => requisicao<void>('/aluno/treino-ao-vivo', { metodo: 'POST', corpo });

export const treinandoAgora = (meus: boolean) => requisicao<TreinandoAgora>(`/painel/treinando-agora?meus=${meus}`);

export const treinoAoVivoDoAluno = (alunoId: string) => requisicao<{ treino: TreinoAoVivoDetalhe | null }>(`/alunos/${encodeURIComponent(alunoId)}/treino-ao-vivo`);
