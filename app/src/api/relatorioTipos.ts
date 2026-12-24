import type { MedidasCorporais } from './avaliacaoFisicaTipos';
import type { DiaDeTreino } from './tipos';

/** Contrato do relatório da ficha (`relatorio/RelatorioDtos.java`: mudou um, mude o outro). */

export interface SessaoPrescrita {
  uid: string;
  nome: string | null;
  tipo: string | null;
  /** 1 = segunda ... 7 = domingo; nulo = sem dia fixo. */
  diaSemana: number | null;
  /** Vezes por semana da sessão sem dia fixo. */
  frequenciaSemanal: number | null;
}

/** Dias seguidos com a mesma versão publicada valendo. `planoVersaoId` nulo = plano excluído sem a data guardada (não dá base). */
export interface TrechoDoPlano {
  de: string;
  ate: string;
  planoVersaoId: string | null;
  titulo: string | null;
  numero: number | null;
  inicioDoPlano: string | null;
  /** Um item no treino comum, um por semana no treino separado por semanas. */
  semanas: SessaoPrescrita[][];
}

export interface PausaDeAcesso {
  de: string;
  /** Nulo = segue pausado. */
  ate: string | null;
}

export interface ConclusaoDoRelatorio {
  data: string;
  planoVersaoId: string;
  sessaoUid: string;
  soGuia: boolean;
}

export interface RecordeDoRelatorio {
  data: string;
  exercicioId: string;
  exercicio: string;
  recordes: { tipo: 'MAIOR_CARGA' | 'MAIS_REPETICOES' | 'MAIOR_VOLUME'; carga: number; repeticoes: number; valor: number }[];
}

export interface RelatorioDoAluno {
  de: string;
  ate: string;
  geradoEm: string;
  /** Nulas sem `TREINO_LER`. */
  programacao: TrechoDoPlano[] | null;
  pausas: PausaDeAcesso[] | null;
  pausasConhecidasDesde: string;
  dias: DiaDeTreino[];
  conclusoes: ConclusaoDoRelatorio[];
  recordes: RecordeDoRelatorio[];
  /** Nulas sem `ALUNO_SENSIVEL_LER`. */
  avaliacoes: { data: string; medidas: MedidasCorporais }[] | null;
  pesos: { data: string; pesoKg: number }[] | null;
}
