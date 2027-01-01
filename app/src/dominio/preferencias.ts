import { ABAS_DO_FINANCEIRO, type AbaDoFinanceiro } from './abasDoFinanceiro';
import { GRUPOS_DO_MENU, type GrupoDoMenu } from './gruposDoMenu';
import { PERIODOS_DA_LISTA, type PeriodoDaLista } from './listaDeCompras';
import {
  BLOCOS_DO_PAINEL, DIAS_PADRAO_DO_ANIVERSARIO, ehBlocoDoPainel, ehDiasDoAniversario, ehTamanhoDoBloco, PAINEL_DO_INICIO_PADRAO, type PainelDoInicioPreferido,
} from './painelBlocos';
import { BORDA_BLOCO, BORDA_ITEM, CODIGOS_DA_COR_DE_ACAO, contraste, misturar, type CorDeAcao, type Cores } from '../tema/tokens';
import { normalizarPassoDoTutorial } from './tutorial';
import { UNIDADES_DE_CARGA, type UnidadeDeCarga } from './unidadeDeCarga';
import { lerAcademiaNaConta, type AcademiaNaConta } from './academiaSincronizada';
import { normalizarAcademia, normalizarTiposDosExercicios, type Academia, type TipoDeEquipamento } from './cargasPossiveis';
import {
  AVISOS_DO_DESCANSO, INTENSIDADES_DA_VIBRACAO, PREFERENCIAS_DO_TREINO_FORA_PADRAO as TREINO_FORA, type AvisoDoDescanso, type IntensidadeDaVibracao,
} from './treinoForaDoApp';

/**
 * Preferências visuais de cada pessoa, só neste aparelho e para a conta dela (não vão para a API nem para log). A
 * cor da marca não entra aqui: é do treinador e vale para todos os alunos dele.
 */
export type TemaEscolhido =
  | 'CONSULTORIA'
  | 'SISTEMA'
  | 'ESCURO'
  | 'MEIA_NOITE'
  | 'OCEANO'
  | 'AMEIXA'
  | 'CLARO'
  | 'AREIA'
  | 'CEU'
  | 'LAVANDA'
  | 'ROSA';
export type Contraste = 'PADRAO' | 'ALTO';
/** `PEQUENO` (29/11) é 90%: abaixo disso as legendas de 12 px ficariam com ~10 px. */
export type TamanhoTexto = 'PEQUENO' | 'PADRAO' | 'MEDIO' | 'GRANDE' | 'EXTRA';
export type LarguraConteudo = 'AUTOMATICA' | 'LIMITADA';
/** Onde as folhas de detalhe (`Folha detalhe`) abrem no PC: na lateral direita (padrão) ou numa janela no centro. */
export type DetalhesAbrem = 'LATERAL' | 'CENTRO';
export type Movimento = 'SISTEMA' | 'REDUZIDO';
/** Cor das séries do treino (montar e executar): a de cada tipo (padrão) ou a de ação da pessoa em todas (25/11). */
export type CorDasSeries = 'TIPO' | 'ACAO';
/** Prévia do aluno ao lado da série aberta no editor de treino (28/11): pela largura da série, sempre aberta ou sempre minimizada. */
export type PreviaNoEditor = 'AUTOMATICA' | 'SEMPRE_ABERTA' | 'SEMPRE_MINIMIZADA';
/** Forma de ver o editor de treino: `SIMPLES` mostra uma linha por exercício, `AVANCADO` a tabela de séries. Nada disso é guardado no treino. */
export type ModoDoEditor = 'SIMPLES' | 'AVANCADO';
export type ModoPdfDieta = 'SIMPLES' | 'DETALHADO';

/** Última escolha da folha "PDF da dieta". Fica no aparelho, como as outras preferências. */
export interface PdfDietaPreferida {
  /** `null`: a pessoa ainda não escolheu, e a folha abre na forma padrão da consultoria (Documentos em PDF). */
  modo: ModoPdfDieta | null;
  periodo: PeriodoDaLista;
  /** Só mostra as colunas. A conta da lista usa os fatores mesmo com isto desligado. */
  fatores: boolean;
}

/** Horas inteiras de Brasília, `inicio` < `fim` (0 a 24): 6 e 22 = das 06:00 às 22:00. */
export interface HorarioDeTrabalho { inicio: number; fim: number }

export interface Preferencias {
  tema: TemaEscolhido;
  /**
   * Cor de ação (visual-ponytail, 17/11): botões de construção, aba ativa e item em edição. Índigo por padrão; a pessoa
   * troca em Ajustes (também pela cor da marca). O `TemaProvider` ajusta o tom para passar 4,5:1 (`coresDaAcao`).
   */
  corDeAcao: CorDeAcao;
  /**
   * Cor de ação personalizada (09/12, "Personalizada" em Aparência e preferências): hex `#RRGGBB` ou `null`. Preenchida, vence o
   * `corDeAcao` (que guarda a última pronta) e passa pelo mesmo ajuste de contraste; escolher uma pronta a limpa.
   */
  corDeAcaoPersonalizada: string | null;
  contraste: Contraste;
  tamanhoTexto: TamanhoTexto;
  /** Em telas largas: Automática aproveita a largura disponível; Limitada segura no teto de 1800 px. */
  larguraConteudo: LarguraConteudo;
  /** Só no PC (no celular a folha de baixo não muda): folhas de detalhe na lateral ou no centro, com `LARGURA_FOLHA_LARGA`. */
  detalhesAbrem: DetalhesAbrem;
  /**
   * Treinador e aluno: séries do editor de treino e da tela do exercício na cor do tipo (Aquecimento, FS, WS...) ou todas
   * na cor de ação. Nos dois modos o nome do tipo continua no selo; no de ação o selo fica neutro.
   */
  corDasSeries: CorDasSeries;
  /**
   * Modo daltônico (21/12, `docs/planos/cores-e-acessibilidade-21-12.md`): os tipos de série passam a usar a paleta distinguível
   * (`dominio/coresDeSerie.PALETA_DALTONICA`) e ganham o marcador que não é cor (`marcadorDoTipoDeSerie`). Só neste aparelho; padrão desligado.
   */
  modoDaltonico: boolean;
  /**
   * Só treinador: a prévia do aluno na série aberta do editor de séries (`dominio/lugarDaPrevia`). Automática abre ao lado
   * na série larga e minimiza na estreita; o Minimizar e o Prévia do editor gravam as duas fixas.
   */
  previaNoEditor: PreviaNoEditor;
  /**
   * Só treinador: cópia local da preferência da conta (`PUT /eu/modo-do-editor`, sincronizada por
   * `offline/modoDoEditorDaConta`); `null` = segue o padrão da consultoria. A regra de abertura é `modoDoEditorEfetivo`.
   */
  modoDoEditor: ModoDoEditor | null;
  /** Só aluno: "Anotar aquecimento e feeder"; `null` = nunca mexeu, segue o padrão da consultoria (`anotaAquecimento`). */
  anotarAquecimento: boolean | null;
  /** Só aluno: a dica "Digitou, salvou" da primeira vez já foi fechada neste aparelho. */
  dicaDoRegistroVista: boolean;
  movimento: Movimento;
  /** Só aparece no celular: um padrão por intensidade, dentro do app e no canal do aviso do fim do descanso (`dominio/treinoForaDoApp`). */
  vibracao: IntensidadeDaVibracao;
  /** Só aluno, só no celular (Android): treino em andamento fora do app. Cada uma vale na hora (`dominio/treinoForaDoApp`). */
  notificacaoDoTreino: boolean;
  cargaNoBloqueio: boolean;
  botaoConcluirSerie: boolean;
  avisoDoDescanso: AvisoDoDescanso;
  somDoAviso: boolean;
  /** Só aluno: a barra "Treino em andamento" dentro do app. */
  barraNoApp: boolean;
  /** Gráficos de progresso por exercício e de peso; desligado, só as listas. */
  graficos: boolean;
  /** Bordas mais escuras e blocos com borda de 3 px, para quem quer separar melhor as partes da tela (30/10). */
  bordasReforcadas: boolean;
  /** Só na web: barras de rolagem (e demais controles do navegador) no escuro quando o tema em uso é escuro. */
  barrasEscuras: boolean;
  /** Só treinador: "Sem registro há N dias" no Início. Informação, nunca inativa ninguém. */
  diasSemRegistro: number;
  /** Folha do PDF da dieta: Simples ou Detalhado, período e colunas de fator. */
  pdfDieta: PdfDietaPreferida;
  /** Folha "Criar imagem": incluir a logo da consultoria. Sem logo, a caixinha fica desligada. */
  logoNaComparacao: boolean;
  /** Folha "Criar imagem": a dica da primeira vez (arraste, aproxime, alinhe) já foi vista. */
  dicaDoEnquadramentoVista: boolean;
  /** Gráfico de peso do treinador: faixas das fases atrás da linha. Ligado por padrão. */
  mostrarFasesDoCiclo: boolean;
  /** Só aluno, só no celular: notificações locais 1 dia e 2 horas antes de cada compromisso. Desligado por padrão. */
  lembretesCompromisso: boolean;
  /** Só aluno, só no celular: push do Expo quando um compromisso é marcado, remarcado ou cancelado. Desligado por padrão. */
  avisoNoCelular: boolean;
  /**
   * Só treinador: agendas da Agenda escondidas neste aparelho (D2). Cada item é a chave de uma agenda fixa
   * (`compromissos`, `atualizacoes`, `retornos`) ou o id de uma agenda pessoal; nenhuma oculta é o padrão. O id de uma agenda que não
   * existe mais fica guardado (a leitura da lista pode ter falhado): quem usa filtra com `agendasOcultasValidas`.
   */
  agendasOcultas: string[];
  /** Agendas extras ligadas na Agenda (`dominio/agendaExtras`); nenhuma por padrão. */
  agendasExtras: string[];
  /** Agenda da equipe: cor por responsável. */
  corPorResponsavel: boolean;
  /**
   * Só treinador: as horas à vista na grade do Dia e da Semana (22/12). Fora delas a grade fica recolhida, e abre quando há
   * algo marcado (`dominio/agendaPorDia.horasDaGrade`).
   */
  horarioDeTrabalho: HorarioDeTrabalho;
  /** Só treinador: no Mês da Agenda, muitas atualizações no mesmo dia viram uma linha ("11 atualizações"; 22/12). */
  agruparAtualizacoes: boolean;
  /**
   * Só treinador, só no menu lateral aberto: grupos recolhidos neste aparelho (D2). Nenhum é o padrão (tudo aberto). Fica
   * depois do "Sair" (a chave `preferencias` inteira sobrevive); quem usa filtra com `gruposRecolhidos` (todo grupo recolhe,
   * o da tela aberta também: D9, 19/11).
   */
  gruposRecolhidos: GrupoDoMenu[];
  /**
   * Só treinador, só na tela larga: painéis dos editores recolhidos neste aparelho (10/12; `treinador/plano/PainelRecolhivel`).
   * Cada item é a chave de um painel (`editor:lista-de-exercicios`); nenhum é o padrão (tudo expandido).
   */
  paineisRecolhidos: string[];
  /** Só treinador: a última aba do Financeiro aberta neste aparelho (31/12, `dominio/abasDoFinanceiro`); nula = a Visão geral. */
  ultimaAbaDoFinanceiro: AbaDoFinanceiro | null;
  /**
   * Só treinador: painel do Início (D7). `ordem` traz sempre todos os blocos (os que a pessoa não pode ver guardam o
   * lugar), `escondidos` os que ela desligou no "Editar", `meus` o Todos/Meus escolhido em cada bloco e `tamanhos` o
   * Pequeno/Médio/Grande de cada um (o "Restaurar padrão" do Editar limpa os quatro). Os Primeiros passos não entram.
   */
  painelDoInicio: PainelDoInicioPreferido;
  /**
   * Aluno e treinador (cada um a sua, neste aparelho), só com `unidadeDeCargaHabilitada` na plataforma: em que unidade vê e digita a carga. A carga é guardada
   * sempre em kg; isto só muda a tela (`dominio/unidadeDeCarga`). Padrão kg; "Restaurar o padrão" também volta a kg.
   */
  unidadeDeCarga: UnidadeDeCarga;
  /**
   * Treinador e aluno: onde parou o Tutorial passo a passo da Ajuda (11/12, `dominio/tutorial`), só o índice do passo na lista
   * completa; `null` = sem progresso (nunca abriu, concluiu ou pulou). Fechar no ✕ ou no Esc guarda; a Ajuda oferece continuar.
   */
  passoDoTutorial: number | null;
  /**
   * Só aluno (`dominio/cargasPossiveis`): o que a academia dele tem (anilhas, pesos soltos, halteres), tudo em kg. Vai para a conta. `null`
   * = sem inventário: a sugestão de carga é a de sempre. Uma academia só, sem limite de quantidade de anilhas.
   */
  academia: Academia | null;
  /** Só aluno: o tipo de equipamento escolhido por exercício da biblioteca (vale mais que a sugestão do campo Equipamento). */
  tipoDeEquipamentoPorExercicio: Record<string, TipoDeEquipamento>;
  /** Só aluno: a academia como o servidor a tinha na última vez; o que difere dela está por enviar (`academiaSincronizada`). */
  academiaNaConta: AcademiaNaConta | null;
}

/** Teto de itens e de tamanho de cada um em `agendasOcultas` (20 agendas pessoais + 3 fixas cabem com folga). */
export const AGENDAS_OCULTAS_MAXIMO = 64;
export const AGENDA_OCULTA_TAMANHO_MAXIMO = 64;

/** Valores que o cartão "Sem registro" oferece; a API aceita de 1 a 90. */
/** Chave local por usuário. Fica no aparelho depois de sair da conta (ver `SOBREVIVEM_AO_SAIR` no repositório local). */
export const chaveDasPreferencias = (usuarioId: string) => `treinos:${usuarioId}:preferencias`;

export const OPCOES_DIAS_SEM_REGISTRO: readonly number[] = [3, 7, 14, 30];

export const PREFERENCIAS_PADRAO: Preferencias = {
  tema: 'CONSULTORIA',
  corDeAcao: 'INDIGO',
  corDeAcaoPersonalizada: null,
  contraste: 'PADRAO',
  tamanhoTexto: 'PADRAO',
  larguraConteudo: 'AUTOMATICA',
  detalhesAbrem: 'LATERAL',
  corDasSeries: 'TIPO',
  modoDaltonico: false,
  previaNoEditor: 'AUTOMATICA',
  modoDoEditor: null,
  anotarAquecimento: null,
  dicaDoRegistroVista: false,
  movimento: 'SISTEMA',
  vibracao: TREINO_FORA.vibracao,
  notificacaoDoTreino: TREINO_FORA.notificacaoDoTreino,
  cargaNoBloqueio: TREINO_FORA.cargaNoBloqueio,
  botaoConcluirSerie: TREINO_FORA.botaoConcluirSerie,
  avisoDoDescanso: TREINO_FORA.avisoDoDescanso,
  somDoAviso: TREINO_FORA.somDoAviso,
  barraNoApp: TREINO_FORA.barraNoApp,
  graficos: true,
  bordasReforcadas: false,
  barrasEscuras: true,
  diasSemRegistro: 7,
  pdfDieta: { modo: null, periodo: 'semana', fatores: true },
  logoNaComparacao: true,
  dicaDoEnquadramentoVista: false,
  mostrarFasesDoCiclo: true,
  lembretesCompromisso: false,
  avisoNoCelular: false,
  agendasOcultas: [],
  agendasExtras: [],
  corPorResponsavel: false,
  horarioDeTrabalho: { inicio: 6, fim: 22 },
  agruparAtualizacoes: true,
  gruposRecolhidos: [],
  paineisRecolhidos: [],
  ultimaAbaDoFinanceiro: null,
  painelDoInicio: PAINEL_DO_INICIO_PADRAO,
  unidadeDeCarga: 'kg',
  passoDoTutorial: null,
  academia: null,
  tipoDeEquipamentoPorExercicio: {},
  academiaNaConta: null,
};

const TEMAS: readonly TemaEscolhido[] = [
  'CONSULTORIA',
  'SISTEMA',
  'ESCURO',
  'MEIA_NOITE',
  'OCEANO',
  'AMEIXA',
  'CLARO',
  'AREIA',
  'CEU',
  'LAVANDA',
  'ROSA',
];
const CONTRASTES: readonly Contraste[] = ['PADRAO', 'ALTO'];
const TAMANHOS: readonly TamanhoTexto[] = ['PEQUENO', 'PADRAO', 'MEDIO', 'GRANDE', 'EXTRA'];
const LARGURAS_CONTEUDO: readonly LarguraConteudo[] = ['AUTOMATICA', 'LIMITADA'];
const DETALHES_ABREM: readonly DetalhesAbrem[] = ['LATERAL', 'CENTRO'];
const MOVIMENTOS: readonly Movimento[] = ['SISTEMA', 'REDUZIDO'];
const CORES_DAS_SERIES: readonly CorDasSeries[] = ['TIPO', 'ACAO'];
const PREVIAS_NO_EDITOR: readonly PreviaNoEditor[] = ['AUTOMATICA', 'SEMPRE_ABERTA', 'SEMPRE_MINIMIZADA'];

const MODOS_DO_EDITOR: readonly string[] = ['SIMPLES', 'AVANCADO'];

export function ehModoDoEditor(valor: unknown): valor is ModoDoEditor {
  return typeof valor === 'string' && MODOS_DO_EDITOR.includes(valor);
}

/** O aluno vê os campos do aquecimento e do feeder? A escolha dele, se já mexeu; senão, o padrão da consultoria. */
export const anotaAquecimento = (escolhaDoAluno: boolean | null | undefined, padraoDaConsultoria: boolean): boolean => escolhaDoAluno ?? padraoDaConsultoria;

/**
 * Modo em que o editor de treino abre (`docs/planos/modo-simples-padrao-e-conta.md`): `?modo=simples|avancado` no endereço,
 * depois a preferência da conta (nula = segue o padrão da consultoria), depois o padrão da consultoria, depois o Avançado
 * (API sem o padrão). Valor inválido num nível passa ao seguinte. Sem `url`, é o que o "Novo treino" pré-marca (P2).
 */
export function modoDoEditorEfetivo({ url, conta, consultoria }: { url?: string | null; conta?: string | null; consultoria?: string | null }): ModoDoEditor {
  if (url === 'simples') return 'SIMPLES';
  if (url === 'avancado') return 'AVANCADO';
  if (ehModoDoEditor(conta)) return conta;
  return ehModoDoEditor(consultoria) ? consultoria : 'AVANCADO';
}

function entre<T extends string>(valor: unknown, validos: readonly T[], padrao: T): T {
  return typeof valor === 'string' && (validos as readonly string[]).includes(valor) ? (valor as T) : padrao;
}

/** Aceita o texto salvo ou o objeto; valor desconhecido ou faltando volta ao padrão, sem derrubar o app. */
export function normalizarPreferencias(qualquer: unknown): Preferencias {
  let bruto: unknown = qualquer;
  if (typeof bruto === 'string') {
    try {
      bruto = JSON.parse(bruto);
    } catch {
      return normalizarPreferencias({});
    }
  }
  const o = bruto && typeof bruto === 'object' ? (bruto as Record<string, unknown>) : {};
  return {
    tema: entre(o.tema, TEMAS, PREFERENCIAS_PADRAO.tema),
    corDeAcao: entre(o.corDeAcao, CODIGOS_DA_COR_DE_ACAO, PREFERENCIAS_PADRAO.corDeAcao),
    corDeAcaoPersonalizada: typeof o.corDeAcaoPersonalizada === 'string' && /^#[0-9a-f]{6}$/i.test(o.corDeAcaoPersonalizada) ? o.corDeAcaoPersonalizada.toUpperCase() : null,
    contraste: entre(o.contraste, CONTRASTES, PREFERENCIAS_PADRAO.contraste),
    tamanhoTexto: entre(o.tamanhoTexto, TAMANHOS, PREFERENCIAS_PADRAO.tamanhoTexto),
    larguraConteudo: entre(o.larguraConteudo, LARGURAS_CONTEUDO, PREFERENCIAS_PADRAO.larguraConteudo),
    detalhesAbrem: entre(o.detalhesAbrem, DETALHES_ABREM, PREFERENCIAS_PADRAO.detalhesAbrem),
    corDasSeries: entre(o.corDasSeries, CORES_DAS_SERIES, PREFERENCIAS_PADRAO.corDasSeries),
    modoDaltonico: typeof o.modoDaltonico === 'boolean' ? o.modoDaltonico : PREFERENCIAS_PADRAO.modoDaltonico,
    previaNoEditor: entre(o.previaNoEditor, PREVIAS_NO_EDITOR, PREFERENCIAS_PADRAO.previaNoEditor),
    modoDoEditor: ehModoDoEditor(o.modoDoEditor) ? o.modoDoEditor : null,
    anotarAquecimento: typeof o.anotarAquecimento === 'boolean' ? o.anotarAquecimento : null,
    dicaDoRegistroVista: o.dicaDoRegistroVista === true,
    movimento: entre(o.movimento, MOVIMENTOS, PREFERENCIAS_PADRAO.movimento),
    // `false` do formato de antes (liga/desliga) vira "sem vibração"; qualquer outro valor desconhecido volta ao padrão.
    vibracao: o.vibracao === false ? 'SEM' : entre(o.vibracao, INTENSIDADES_DA_VIBRACAO, PREFERENCIAS_PADRAO.vibracao),
    notificacaoDoTreino: typeof o.notificacaoDoTreino === 'boolean' ? o.notificacaoDoTreino : PREFERENCIAS_PADRAO.notificacaoDoTreino,
    cargaNoBloqueio: typeof o.cargaNoBloqueio === 'boolean' ? o.cargaNoBloqueio : PREFERENCIAS_PADRAO.cargaNoBloqueio,
    botaoConcluirSerie: typeof o.botaoConcluirSerie === 'boolean' ? o.botaoConcluirSerie : PREFERENCIAS_PADRAO.botaoConcluirSerie,
    avisoDoDescanso: entre(o.avisoDoDescanso, AVISOS_DO_DESCANSO, PREFERENCIAS_PADRAO.avisoDoDescanso),
    somDoAviso: typeof o.somDoAviso === 'boolean' ? o.somDoAviso : PREFERENCIAS_PADRAO.somDoAviso,
    barraNoApp: typeof o.barraNoApp === 'boolean' ? o.barraNoApp : PREFERENCIAS_PADRAO.barraNoApp,
    graficos: typeof o.graficos === 'boolean' ? o.graficos : PREFERENCIAS_PADRAO.graficos,
    bordasReforcadas: typeof o.bordasReforcadas === 'boolean' ? o.bordasReforcadas : PREFERENCIAS_PADRAO.bordasReforcadas,
    barrasEscuras: typeof o.barrasEscuras === 'boolean' ? o.barrasEscuras : PREFERENCIAS_PADRAO.barrasEscuras,
    diasSemRegistro: typeof o.diasSemRegistro === 'number' && OPCOES_DIAS_SEM_REGISTRO.includes(o.diasSemRegistro) ? o.diasSemRegistro : PREFERENCIAS_PADRAO.diasSemRegistro,
    pdfDieta: pdfDietaDe(o.pdfDieta),
    logoNaComparacao: typeof o.logoNaComparacao === 'boolean' ? o.logoNaComparacao : PREFERENCIAS_PADRAO.logoNaComparacao,
    dicaDoEnquadramentoVista: o.dicaDoEnquadramentoVista === true,
    mostrarFasesDoCiclo: typeof o.mostrarFasesDoCiclo === 'boolean' ? o.mostrarFasesDoCiclo : PREFERENCIAS_PADRAO.mostrarFasesDoCiclo,
    lembretesCompromisso: typeof o.lembretesCompromisso === 'boolean' ? o.lembretesCompromisso : PREFERENCIAS_PADRAO.lembretesCompromisso,
    avisoNoCelular: typeof o.avisoNoCelular === 'boolean' ? o.avisoNoCelular : PREFERENCIAS_PADRAO.avisoNoCelular,
    agendasOcultas: agendasOcultasDe(o.agendasOcultas),
    agendasExtras: agendasOcultasDe(o.agendasExtras),
    corPorResponsavel: o.corPorResponsavel === true,
    horarioDeTrabalho: horarioDeTrabalhoDe(o.horarioDeTrabalho),
    agruparAtualizacoes: typeof o.agruparAtualizacoes === 'boolean' ? o.agruparAtualizacoes : PREFERENCIAS_PADRAO.agruparAtualizacoes,
    gruposRecolhidos: gruposRecolhidosDe(o.gruposRecolhidos),
    paineisRecolhidos: paineisRecolhidosDe(o.paineisRecolhidos),
    ultimaAbaDoFinanceiro: ABAS_DO_FINANCEIRO.find((a) => a === o.ultimaAbaDoFinanceiro) ?? null,
    painelDoInicio: painelDoInicioDe(o.painelDoInicio, o.diasAniversario),
    unidadeDeCarga: entre(o.unidadeDeCarga, UNIDADES_DE_CARGA, PREFERENCIAS_PADRAO.unidadeDeCarga),
    passoDoTutorial: normalizarPassoDoTutorial(o.passoDoTutorial),
    academia: normalizarAcademia(o.academia),
    tipoDeEquipamentoPorExercicio: normalizarTiposDosExercicios(o.tipoDeEquipamentoPorExercicio),
    academiaNaConta: lerAcademiaNaConta(o.academiaNaConta),
  };
}

/** Horas inteiras de 0 a 24, com o fim depois do início; o resto volta ao padrão. */
function horarioDeTrabalhoDe(valor: unknown): HorarioDeTrabalho {
  const { inicio, fim } = (valor && typeof valor === 'object' ? valor : {}) as Record<string, unknown>;
  const hora = (v: unknown): v is number => typeof v === 'number' && Number.isInteger(v) && v >= 0 && v <= 24;
  return hora(inicio) && hora(fim) && inicio < fim ? { inicio, fim } : { ...PREFERENCIAS_PADRAO.horarioDeTrabalho };
}

/**
 * Ordem salva: ids conhecidos, sem repetir, na ordem salva; os que faltam (bloco novo numa versão futura) entram no fim, na
 * ordem padrão. Escondidos: só ids conhecidos, sem repetir. Meus: só ids conhecidos com valor booleano. Tamanhos: só ids
 * conhecidos com 1, 2 ou 3. Opções: a dos aniversários sai sempre gravada; sem ela, vale o `diasAniversario` antigo (migração,
 * lido do bruto, para continuar valendo quando o campo sair de `Preferencias`); com ela, valor fora do conjunto volta a 7.
 * Qualquer outra coisa volta ao padrão.
 */
function painelDoInicioDe(valor: unknown, diasLegado?: unknown): PainelDoInicioPreferido {
  const o = valor && typeof valor === 'object' ? (valor as Record<string, unknown>) : {};
  const conhecidos = (v: unknown) => (Array.isArray(v) ? [...new Set(v.filter(ehBlocoDoPainel))] : []);
  const salva = conhecidos(o.ordem);
  const meus: PainelDoInicioPreferido['meus'] = {};
  if (o.meus && typeof o.meus === 'object' && !Array.isArray(o.meus)) {
    for (const [id, v] of Object.entries(o.meus)) if (ehBlocoDoPainel(id) && typeof v === 'boolean') meus[id] = v;
  }
  // Tamanhos: só ids conhecidos com 1, 2 ou 3; ausente (preferência de antes dos tamanhos) = os de fábrica.
  const tamanhos: NonNullable<PainelDoInicioPreferido['tamanhos']> = {};
  if (o.tamanhos && typeof o.tamanhos === 'object' && !Array.isArray(o.tamanhos)) {
    for (const [id, v] of Object.entries(o.tamanhos)) if (ehBlocoDoPainel(id) && ehTamanhoDoBloco(v)) tamanhos[id] = v;
  }
  const opcoes = o.opcoes && typeof o.opcoes === 'object' ? (o.opcoes as Record<string, unknown>) : {};
  const salvas = opcoes.aniversarios && typeof opcoes.aniversarios === 'object' ? (opcoes.aniversarios as Record<string, unknown>) : null;
  const dias = salvas ? salvas.dias : diasLegado;
  return {
    ordem: [...salva, ...BLOCOS_DO_PAINEL.filter((id) => !salva.includes(id))],
    escondidos: conhecidos(o.escondidos),
    meus,
    tamanhos,
    opcoes: { aniversarios: { dias: ehDiasDoAniversario(dias) ? dias : DIAS_PADRAO_DO_ANIVERSARIO } },
  };
}

/** Lista de textos sem repetir, sem vazio nem texto enorme, até o teto; qualquer outra coisa vira lista vazia (chaves de agenda). */
function agendasOcultasDe(valor: unknown): string[] {
  if (!Array.isArray(valor)) return [];
  const itens = valor.filter((v): v is string => typeof v === 'string' && v.length > 0 && v.length <= AGENDA_OCULTA_TAMANHO_MAXIMO);
  return [...new Set(itens)].slice(0, AGENDAS_OCULTAS_MAXIMO);
}

/** Teto de painéis recolhidos guardados e do tamanho da chave de cada um. */
export const PAINEIS_RECOLHIDOS_MAXIMO = 32;
const CHAVE_DE_PAINEL_MAXIMO = 64;

/** Chaves de painel (texto curto, sem repetir, até o teto); qualquer outra coisa vira "tudo expandido". */
function paineisRecolhidosDe(valor: unknown): string[] {
  if (!Array.isArray(valor)) return [];
  const itens = valor.filter((v): v is string => typeof v === 'string' && v.length > 0 && v.length <= CHAVE_DE_PAINEL_MAXIMO);
  return [...new Set(itens)].slice(0, PAINEIS_RECOLHIDOS_MAXIMO);
}

/** Recolhe ou expande o painel `chave`: a lista nova, sem repetir; recolher além do teto tira o mais antigo. */
export function alternarPainel(recolhidos: readonly string[], chave: string, recolher: boolean): string[] {
  const sem = recolhidos.filter((c) => c !== chave);
  return recolher ? [...sem, chave].slice(-PAINEIS_RECOLHIDOS_MAXIMO) : sem;
}

/** Só nomes de grupos que existem, sem repetir, na ordem do menu; qualquer outra coisa vira "tudo aberto". */
function gruposRecolhidosDe(valor: unknown): GrupoDoMenu[] {
  return Array.isArray(valor) ? GRUPOS_DO_MENU.filter((g) => valor.includes(g)) : [];
}

const MODOS_PDF: readonly ModoPdfDieta[] = ['SIMPLES', 'DETALHADO'];

function pdfDietaDe(valor: unknown): PdfDietaPreferida {
  const o = valor && typeof valor === 'object' ? (valor as Record<string, unknown>) : {};
  return {
    modo: MODOS_PDF.find((m) => m === o.modo) ?? null,
    periodo: entre(o.periodo, PERIODOS_DA_LISTA, PREFERENCIAS_PADRAO.pdfDieta.periodo),
    fatores: typeof o.fatores === 'boolean' ? o.fatores : PREFERENCIAS_PADRAO.pdfDieta.fatores,
  };
}

/** Aplica as escolhas na ordem em que foram feitas sobre uma base (a última de cada campo vence). */
export function aplicarEscolhas(base: Preferencias, escolhas: readonly Partial<Preferencias>[]): Preferencias {
  return escolhas.reduce<Preferencias>((atual, parcial) => ({ ...atual, ...parcial }), base);
}

const FATORES: Record<TamanhoTexto, number> = { PEQUENO: 0.9, PADRAO: 1, MEDIO: 1.12, GRANDE: 1.25, EXTRA: 1.4 };

export function fatorDoTexto(tamanho: TamanhoTexto): number {
  return FATORES[tamanho];
}

/** Tamanho de fonte (ou altura de linha) com o fator aplicado, em número inteiro. */
export function escalar(valor: number, fator: number): number {
  return Math.round(valor * fator);
}

/**
 * Fator dos rótulos dos eixos dos gráficos (e das margens que os abrigam): não encolhe com o texto Pequeno. O rótulo de
 * 11 px a 0,9 daria 10 px; com o piso do Padrão ele fica em 11 e a margem continua a que cabe esse texto.
 */
export function fatorDoGrafico(fator: number): number {
  return Math.max(fator, 1);
}

/**
 * Contraste alto: `borda` (contorno de linha, item e controle) passa a `bordaCampo`, `divisor` (divisórias internas,
 * linha da faixa do título, linhas de lista e tabela) sobe só até a `borda` original, para não pesar, e o texto
 * secundário fica mais forte (≥ 7:1 sobre todas as superfícies). O contorno do `Cartao` não segue o `divisor`: ver
 * `contornoDoCartao`.
 */
export function coresComContraste(cores: Cores, contraste: Contraste, escuro: boolean): Cores {
  if (contraste === 'PADRAO') return cores;
  return {
    ...cores,
    borda: cores.bordaCampo,
    divisor: cores.borda,
    textoSuave: escuro ? '#C4C4CC' : textoSuaveClaroDeContrasteAlto(cores),
  };
}

const TEXTO_SUAVE_CLARO_ALTO = '#3F3F46';

/** `#3F3F46`, ou o mínimo mais escuro que ainda chega a 7:1 sobre a superfície mais escura (a Areia de 14/11 pede). */
function textoSuaveClaroDeContrasteAlto(c: Cores): string {
  const superficies = [c.fundo, c.painel, c.superficie, c.superficie2, c.superficie3, c.sobre, c.sobreNaFaixa, c.faixaForte];
  let cor = TEXTO_SUAVE_CLARO_ALTO;
  for (let t = 0.04; t <= 0.8 && superficies.some((s) => contraste(cor, s) < 7.05); t += 0.04) cor = misturar(TEXTO_SUAVE_CLARO_ALTO, '#000000', t);
  return cor;
}

/**
 * Contorno do `Cartao`: `divisor` (discreto, 1 px), e no contraste alto `bordaCampo`, ≥ 3:1 contra a página e o próprio
 * cartão. O fundo do cartão quase não se separa da página (cerca de 1,1:1), então o contorno é o que marca a seção; com o
 * `divisor` reforçado ficava entre 1,75 e 2,33:1 (medido em 13/11, `e2e/cartao-contraste-alto.spec.ts`).
 */
export function contornoDoCartao(cores: Cores, contraste: Contraste): string {
  return contraste === 'ALTO' ? cores.bordaCampo : cores.divisor;
}

/**
 * "Bordas reforçadas" (Perfil › Preferências): a borda dos blocos passa a usar `bordaCampo` (a mais escura do tema) e
 * o divisor, a `borda`; o contorno de bloco e de item sobe de 1 para 2 px (`espessurasDasBordas`). Texto e status não mudam.
 */
export function coresComBordasReforcadas(cores: Cores, reforcadas: boolean): Cores {
  if (!reforcadas) return cores;
  return { ...cores, borda: cores.bordaCampo, divisor: cores.borda };
}

/** Espessura da borda do bloco (cartão, sessão, exercício, tabela) e do item com cabeçalho próprio (grupo de séries). */
export function espessurasDasBordas(reforcadas: boolean): { bloco: number; item: number } {
  return reforcadas ? { bloco: BORDA_BLOCO + 1, item: BORDA_ITEM + 1 } : { bloco: BORDA_BLOCO, item: BORDA_ITEM };
}
