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

/** Patente e divisão, sem XP: o que basta para o histórico e para os colegas. */
export type Rank = Pick<PatenteDoAluno, 'codigo' | 'nome' | 'divisao'>;

/** Em `PERMANENTE` vale a regra de antes das temporadas. Quem decide é a API: o app nunca calcula temporada nem olha a data. */
export type ModoDaGamificacao = 'PERMANENTE' | 'TEMPORADA';

/** A temporada em andamento; `diasRestantes` 0 = termina hoje. */
export interface Temporada { codigo: number; nome: string; inicio: string; fim: string; diasRestantes: number }

/** Uma linha do histórico. `inicio` nulo na Pré-temporada; `encerrada` falso enquanto o resultado ainda pode mudar. */
export interface TemporadaDoHistorico {
  codigo: number;
  nome: string;
  inicio?: string | null;
  fim: string;
  rank: Rank;
  xp: number;
  semanasCumpridas: number;
  treinos: number;
  recordes: number;
  encerrada: boolean;
}

/** `itens` sem a atual, da mais nova para a mais antiga; `melhor` considera também a atual. */
export interface HistoricoDeTemporadas { melhor?: TemporadaDoHistorico | null; itens: TemporadaDoHistorico[] }

export interface FimDeTemporada { encerrada: TemporadaDoHistorico; nova: Temporada }

/** O rank final da temporada anterior como moldura da foto. */
export interface MolduraDaTemporada { temporada: string; rank: Rank; emUso: boolean }

export interface SequenciaDoAluno { atual: number; maior: number; folgas: number }

/** O desenho do elo (nomes em `dominio/estilosDoElo`); elo, divisão e XP não mudam. */
export type EstiloDoElo = 'LAPIDADO' | 'ANILHAS' | 'HALTER' | 'KETTLEBELL' | 'CINTURAO';

/** Por que o aluno não pode entrar no ranking; a API manda pronto, o app não deduz. */
export type ImpedimentoDoRanking = 'SEM_DATA' | 'MENOR' | 'RESERVADO';

export interface ResumoDaGamificacao {
  ativa: boolean;
  rankingAtivo: boolean;
  xp: number;
  patente: PatenteDoAluno;
  seguinte?: PatenteDoAluno | null;
  sequencia: SequenciaDoAluno;
  /** Nasce ligada (todo elegível entra e pode sair). */
  participaDoRanking: boolean;
  podeParticipar: boolean;
  impedimentoDoRanking?: ImpedimentoDoRanking | null;
  /** Elegível, participando, ranking ligado e aviso ainda não visto. */
  avisoDoRanking?: boolean;
  avisarEmblemas: boolean;
  modo: ModoDaGamificacao;
  /** Nula em `PERMANENTE`. */
  temporada?: Temporada | null;
  /** Nula sem temporada anterior encerrada. */
  molduraDaTemporada?: MolduraDaTemporada | null;
  /** O que desenhar: a escolha do aluno, ou `LAPIDADO` se a consultoria a desligou. A API sempre manda. */
  estiloDoElo?: EstiloDoElo;
  /** Os que o aluno pode escolher, na ordem do catálogo. A API sempre manda. */
  estilosDoElo?: EstiloDoElo[];
}

export type Raridade = 'COMUM' | 'RARO' | 'EPICO' | 'LENDARIO';

export type FamiliaDoEmblema =
  | 'PRESENCA' | 'SEQUENCIA' | 'SEMANA' | 'RECORDE' | 'SERIES' | 'MOBILIDADE' | 'CARDIO' | 'CICLO' | 'ACOMPANHAMENTO'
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
  fimDeTemporada?: FimDeTemporada | null;
}

export interface PosicaoNoRanking {
  posicao: number;
  nome: string;
  xp: number;
  ehVoce: boolean;
  /** Id do usuário: abre o perfil do colega. A API sempre manda. */
  autorId?: string;
  /** O elo de hoje, o mesmo nas duas listas. A API sempre manda. */
  patente?: Rank;
  /** O desenho do elo deste aluno. A API sempre manda. */
  estiloDoElo?: EstiloDoElo;
}

export type PeriodoDoRanking = 'TEMPORADA' | 'MES';

export interface Ranking {
  periodo: PeriodoDoRanking;
  /** O `TEMPORADA` em vigor é o da Pré-temporada. */
  preTemporada?: boolean;
  /** `AAAA-MM`; nulo no da temporada. */
  mes?: string | null;
  ativo: boolean;
  participa: boolean;
  podeParticipar: boolean;
  impedimentoDoRanking?: ImpedimentoDoRanking | null;
  primeiros: PosicaoNoRanking[];
  voce?: PosicaoNoRanking | null;
}

export interface GamificacaoDoAluno { resumo: ResumoDaGamificacao; emblemas: Emblema[]; temporadas: HistoricoDeTemporadas }

/** `estilosDoElo`: os liberados (o Lapidado sempre). A API sempre manda; no PUT sem o campo, ficam como estão. */
export interface ConfiguracaoDaGamificacao { gamificacaoAtiva: boolean; rankingAtivo: boolean; estilosDoElo?: EstiloDoElo[] }

/** `GET .../gamificacao/regras`: as regras em vigor. Para o aluno, sem secretos e com `alunos`, `ganharam`, `participantes` e `semDataDeNascimento` nulos. */
export interface RegrasDaGamificacao {
  patentes: PatenteDasRegras[];
  xp: XpDasRegras;
  sequencia: { tetoDiasSemDiaFixo: number; semanasPorFolga: number; maximoDeFolgas: number };
  emblemas: EmblemaDasRegras[];
  ranking: { tamanho: number; xpDeEmblemaConta: boolean; participantes?: number | null };
  modo: ModoDaGamificacao;
  temporada?: Temporada | null;
  /** Alunos ativos sem data de nascimento (mesmo escopo da lista de alunos); só a equipe recebe. */
  semDataDeNascimento?: number | null;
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

interface XpComum { semanaCumprida: number; recorde: number; emblema: Record<Raridade, number> }

/** Cada modo manda os próprios campos: os do outro vêm ausentes. */
export type XpDasRegras =
  | XpComum & { treinoCompleto: number; treinoParcial: number; recordesPorDia: number; treinosNaSemana?: undefined }
  | XpComum & { treinosNaSemana: number; recordesPorSemana: number; maximoNaSemana: number };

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
