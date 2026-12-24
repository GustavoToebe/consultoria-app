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

/** Subiu desde a última comemoração: `de` é a maior já vista e `para`, a de agora. O mesmo `codigo` nas duas = só mudou a divisão. */
export interface PatenteNova { de: PatenteDoAluno; para: PatenteDoAluno; seguinte?: PatenteDoAluno | null; xp: number }

export interface NovidadesDaGamificacao {
  emblemas: Emblema[];
  xpDeHoje: LancamentoDeXp[];
  conquistasAtualizadas: boolean;
  patenteNova?: PatenteNova | null;
}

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

/** `GET .../gamificacao/regras`: as regras em vigor. Para o aluno, sem secretos e com `total`, `alunos`, `ganharam` e `participantes` nulos. */
export interface RegrasDaGamificacao {
  patentes: PatenteDasRegras[];
  xp: XpDasRegras;
  sequencia: { tetoDiasSemDiaFixo: number; semanasPorFolga: number; maximoDeFolgas: number };
  emblemas: EmblemaDasRegras[];
  ranking: { tamanho: number; xpDeEmblemaConta: boolean; participantes?: number | null };
}

export interface PatenteDasRegras {
  codigo: PatenteDoAluno['codigo'];
  nome: string;
  /** Da III à I; a Lenda tem uma só, sem número. */
  divisoes: { divisao?: number | null; xp: number }[];
  /** Zero no Ferro, onde todo aluno começa. */
  semanasEstimadas: number;
  total?: number | null;
  /** Nulo para a equipe = sem permissão de ver aluno. */
  alunos?: { id: string; nome: string; xp: number }[] | null;
}

export interface XpDasRegras {
  treinoCompleto: number;
  treinoParcial: number;
  semanaCumprida: number;
  recorde: number;
  recordesPorDia: number;
  emblema: Record<Raridade, number>;
}

export interface EmblemaDasRegras {
  codigo: string;
  nome: string;
  comoGanha: string;
  familia: FamiliaDoEmblema;
  familiaNome: string;
  nivel: number;
  raridade: Raridade;
  raridadeNome: string;
  xp: number;
  secreto: boolean;
  /** Diário (dieta e água): sem XP e sem contagem. */
  privado: boolean;
  ganharam?: number | null;
}
