/** Espelha `gamificacao/GamificacaoDtos.java` da API. */
export interface PatenteDoAluno {
  codigo: 'FERRO' | 'BRONZE' | 'PRATA' | 'OURO' | 'PLATINA' | 'DIAMANTE' | 'MESTRE' | 'LENDA';
  nome: string;
  /** 3, 2 ou 1; ausente na Lenda. */
  divisao?: number | null;
  /** XP em que esta divisão começa e em que começa a próxima (ausente na Lenda). */
  inicio: number;
  proximo?: number | null;
}

export interface SequenciaDoAluno { atual: number; maior: number; folgas: number }

export interface ResumoDaGamificacao {
  ativa: boolean;
  rankingAtivo: boolean;
  xp: number;
  patente: PatenteDoAluno;
  seguinte?: PatenteDoAluno | null;
  sequencia: SequenciaDoAluno;
  participaDoRanking: boolean;
  podeParticipar: boolean;
  avisarEmblemas: boolean;
}

export type Raridade = 'COMUM' | 'RARO' | 'EPICO' | 'LENDARIO';

export type FamiliaDoEmblema =
  | 'PRESENCA' | 'SEQUENCIA' | 'SEMANA' | 'RECORDE' | 'SERIES' | 'MOBILIDADE' | 'CICLO' | 'ACOMPANHAMENTO'
  | 'TEMPO_DE_CASA' | 'TURMA' | 'DIARIO' | 'SECRETO';

/** O que basta para desenhar um emblema. */
export interface FaceDoEmblema { tipo: string; titulo: string; familia: FamiliaDoEmblema; grau: number; raridade: Raridade }

/** `alvo` zero = secreto ainda não ganho (sem nome nem progresso). */
export interface Emblema extends FaceDoEmblema {
  descricao: string;
  xp: number;
  conquistadoEm?: string | null;
  atual: number;
  alvo: number;
}

export interface LancamentoDeXp {
  origem: 'TREINO' | 'SEMANA' | 'RECORDE' | 'EMBLEMA';
  pontos: number;
  data: string;
  emblema?: string | null;
}

export interface PaginaDoExtrato { itens: LancamentoDeXp[]; temMais: boolean }

export interface NovidadesDaGamificacao { emblemas: Emblema[]; xpDeHoje: LancamentoDeXp[]; conquistasAtualizadas: boolean }

export interface PosicaoDoMes { posicao: number; nome: string; xp: number; ehVoce: boolean }

export interface RankingDoMes {
  mes: string;
  ativo: boolean;
  participa: boolean;
  podeParticipar: boolean;
  primeiros: PosicaoDoMes[];
  voce?: PosicaoDoMes | null;
}

export interface GamificacaoDoAluno { resumo: ResumoDaGamificacao; emblemas: Emblema[] }

export interface ConfiguracaoDaGamificacao { gamificacaoAtiva: boolean; rankingAtivo: boolean }
