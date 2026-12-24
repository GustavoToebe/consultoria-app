import type { MedidasCorporais, OrigemDaAvaliacao, UnidadeDaMedida } from './avaliacaoFisicaTipos';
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
  /** Nulo = plano sem data de início. */
  inicioDoPlano: string | null;
  /** Um item no treino comum, um por semana no treino separado por semanas. */
  semanas: SessaoPrescrita[][];
}

export interface PausaDeAcesso {
  de: string;
  /** Nulo = segue pausado. */
  ate: string | null;
}

/** Um por dia e sessão. O servidor decide o que conta como treino; `nome` é o da versão executada. */
export interface TreinoFeito {
  data: string;
  planoVersaoId: string;
  sessaoUid: string;
  nome: string | null;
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
  /** Sem o motivo; as faixas podem se sobrepor. */
  pausas: PausaDeAcesso[] | null;
  /** Antes deste dia uma pausa pode não aparecer. */
  pausasConhecidasDesde: string;
  dias: DiaDeTreino[];
  feitos: TreinoFeito[];
  recordes: RecordeDoRelatorio[];
  /** Nulas sem `ALUNO_SENSIVEL_LER`. */
  avaliacoes: { data: string; medidas: MedidasCorporais; unidade?: UnidadeDaMedida; origem?: OrigemDaAvaliacao }[] | null;
  pesos: { data: string; pesoKg: number }[] | null;
}
