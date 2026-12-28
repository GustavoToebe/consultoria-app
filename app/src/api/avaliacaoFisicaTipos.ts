/** Contratos da avaliação física (`AvaliacaoFisicaDtos` e `ColetaDtos` na API). Nulo = não medido, nunca zero. */

/** Os dez perímetros de sempre. */
export type CampoBasico =
  | 'bracoDireito'
  | 'bracoEsquerdo'
  | 'peitoral'
  | 'cintura'
  | 'abdomen'
  | 'quadril'
  | 'coxaDireita'
  | 'coxaEsquerda'
  | 'panturrilhaDireita'
  | 'panturrilhaEsquerda';

export type CampoDaMedida =
  | CampoBasico
  | 'pescoco'
  | 'ombro'
  | 'bracoDireitoContraido'
  | 'bracoEsquerdoContraido'
  | 'antebracoDireito'
  | 'antebracoEsquerdo'
  | 'punhoDireito'
  | 'punhoEsquerdo'
  | 'tornozeloDireito'
  | 'tornozeloEsquerdo';

export type MedidasCorporais = Record<CampoBasico, number | null> & Partial<Record<CampoDaMedida, number | null>>;

/** Unidade em que a linha foi registrada (guardada como digitada, sem conversão). */
export type UnidadeDaMedida = 'CM' | 'POL';
/** Medido pelo profissional ou informado pelo aluno: séries separadas, nunca comparadas entre si por diferença. */
export type OrigemDaAvaliacao = 'PROFISSIONAL' | 'ALUNO';

export type VistaDaFoto = 'FRENTE' | 'COSTAS' | 'LADO_DIREITO' | 'LADO_ESQUERDO' | 'FRENTE_CONTRAIDA' | 'COSTAS_CONTRAIDA';

export interface FotoDeAvaliacao {
  id: string;
  vista: VistaDaFoto;
}

export interface AvaliacaoFisica {
  id: string;
  data: string;
  medidas: MedidasCorporais;
  observacao: string | null;
  /** Peso do registro de peso da mesma data; nulo = sem peso nesse dia (o peso não é guardado na avaliação). */
  pesoKg: number | null;
  versao: number;
  criadoEm: string;
  alteradoEm: string;
  /** Ausente = centímetros / medida pelo profissional. */
  unidade?: UnidadeDaMedida;
  origem?: OrigemDaAvaliacao;
  responsavelId?: string | null;
  responsavelNome?: string | null;
  fotos?: FotoDeAvaliacao[];
}

/** Corpo do POST e do PUT; `versao` só no PUT (lock otimista). */
export interface DadosAvaliacaoFisica {
  data: string | null;
  medidas: MedidasCorporais;
  observacao: string | null;
  versao?: number;
  unidade?: UnidadeDaMedida;
  /** Só a equipe; ausente = quem está salvando. */
  responsavelId?: string | null;
}

/** O que um formulário pede: na configuração da consultoria e em cada coleta. */
export interface BlocosDoFormulario {
  medidas: CampoDaMedida[];
  vistas: VistaDaFoto[];
  unidade: UnidadeDaMedida;
  instrucoes: string | null;
  videoUrl: string | null;
}

export interface ConfiguracaoDaAvaliacao extends BlocosDoFormulario {
  /** Nulo enquanto a consultoria usa os padrões. */
  versao: number | null;
  fotosHabilitadas: boolean;
}

export interface PedidoDeColeta extends BlocosDoFormulario {
  /** Futuro = reavaliação programada: o aluno só vê a partir do dia. */
  disponivelEm: string | null;
  /** Questionário (anamnese) enviado junto; nulo = nenhum. */
  questionarioId: string | null;
}

export type SituacaoDaColeta = 'PEDIDA' | 'ENVIADA' | 'INCORPORADA' | 'RECUSADA' | 'CANCELADA';

export interface ColetaDeAvaliacao extends BlocosDoFormulario {
  id: string;
  situacao: SituacaoDaColeta;
  disponivelEm: string;
  anamneseId: string | null;
  /** O que o aluno informou (data em que mediu, valores e observação). */
  data: string | null;
  valores: MedidasCorporais;
  observacao: string | null;
  fotos: FotoDeAvaliacao[];
  conviteExpiraEm: string | null;
  criadoEm: string;
  enviadoEm: string | null;
  avaliacaoId: string | null;
  versao: number;
  fotosHabilitadas: boolean;
}

export interface EnvioDaColeta {
  data: string | null;
  medidas: MedidasCorporais;
  observacao: string | null;
}

/** Antes de confirmar a identidade: só a marca e o que confirmar. */
export interface ConviteDeColeta {
  consultoria: import('./tipos').Marca;
  confirmacao: 'DATA_DE_NASCIMENTO' | 'EMAIL';
}

export interface FormularioExternoDeColeta {
  primeiroNome: string | null;
  coleta: ColetaDeAvaliacao;
}
