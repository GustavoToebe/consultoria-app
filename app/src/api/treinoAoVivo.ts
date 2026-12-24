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

/**
 * Sem repetir (sinal atrasado não pode abrir presença). O fim não renova a sessão (no "Sair" ela está indo embora) e tem prazo
 * curto, para não segurar a saída.
 */
export const sinalDoTreino = (corpo: SinalDoTreino) => requisicao<void>('/aluno/treino-ao-vivo', {
  metodo: 'POST', corpo, semRepetir: true, semRenovar: !corpo.ativo, limiteMs: corpo.ativo ? undefined : 3000,
});

type Treino = Omit<SinalDoTreino, 'ativo' | 'sequencia'>;

let sequencia = 0;
let aberto: Treino | null = null;

/** Envio direto, fora da fila offline: sinal perdido é perdido. */
export function enviarSinal(treino: Treino, ativo: boolean): Promise<void> {
  aberto = ativo ? treino : null;
  sequencia = Math.max(Date.now(), sequencia + 1);
  return sinalDoTreino({ ...treino, ativo, sequencia }).catch(() => undefined);
}

/** Fim do sinal aberto, se houver. Nunca rejeita. */
export const encerrarSinalAberto = (): Promise<void> => (aberto ? enviarSinal(aberto, false) : Promise.resolve());

export const treinandoAgora = (meus: boolean) => requisicao<TreinandoAgora>(`/painel/treinando-agora?meus=${meus}`, { semRepetir: true });

export const treinoAoVivoDoAluno = (alunoId: string) => requisicao<{ treino: TreinoAoVivoDetalhe | null }>(`/alunos/${encodeURIComponent(alunoId)}/treino-ao-vivo`, { semRepetir: true });
