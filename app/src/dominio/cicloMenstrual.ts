import { hojeEmBrasilia } from './financeiro';
import { erroDaData } from './datasValidas';
import { dataCurta, dataDaTela, dataParaTela, somarDias } from './formatos';

/** Estimativa só no app. A API guarda datas e nunca calcula fase. Sem dado, a tela mostra "—". */
export type FaseDoCiclo = 'MENSTRUAL' | 'FOLICULAR' | 'OVULATORIA' | 'LUTEA';

export interface RegistroDeCiclo {
  id?: string;
  inicio: string;
  fim: string | null;
}

export type TipoDeMomento =
  | 'CICLO_NATURAL' | 'ANTICONCEPCIONAL_HORMONAL' | 'GESTANTE' | 'POS_PARTO' | 'MENOPAUSA' | 'SEM_MENSTRUAR' | 'PREFIRO_NAO_DIZER';

export interface MomentoDoCiclo {
  id?: string;
  tipo: TipoDeMomento;
  /** O fim é a véspera do início do seguinte. */
  inicio: string;
}

export interface ConfigDoCiclo {
  /** Os informados, em qualquer ordem. Vazio, ou antes do primeiro: conta como Ciclo natural (quem já usava e não revisou). */
  momentos: readonly MomentoDoCiclo[];
  duracaoHabitual: number | null;
  mostrarFases: boolean;
  /** Data de hoje em Brasília, ISO. A menstruação em andamento vai até este dia. */
  hoje: string;
}

export interface LeituraDaFase {
  fase: FaseDoCiclo | null;
  diaDoCiclo: number | null;
  estimada: boolean;
  /** Dia da janela em que a próxima menstruação é esperada: não tem fase. */
  previsao?: true;
}

export interface FaixaDeFase {
  de: string;
  ate: string;
  fase: FaseDoCiclo;
  estimada: boolean;
}

export interface DiaDeSintomas {
  data: string;
  fluxo?: string | null;
  colica?: string | null;
  sintomas?: string[];
}

export interface ContagemDeSintoma {
  rotulo: string;
  dias: number;
}

export const VERSAO_CONSENTIMENTO = 2;

/** O texto que ela aceita. Mudou o sentido: sobe `VERSAO_CONSENTIMENTO` aqui e em `CicloMenstrual` na API. */
export const TEXTO_DO_CONSENTIMENTO = [
  'É opcional. Só você liga, registra e apaga.',
  'Guardamos o seu momento, as datas, o fluxo, os sintomas, como você se sentiu e as suas observações.',
  'Você escolhe o que o seu treinador e a equipe com acesso a dados sensíveis veem. Pode trocar quando quiser.',
  'Serve para acompanhar o seu treino e a sua dieta. O app não faz diagnóstico e não muda o seu plano sozinho.',
  'Fase e previsão são estimativas. Não servem para evitar nem para planejar gravidez.',
  'Você pode desligar e apagar tudo quando quiser.',
] as const;

export const ROTULO_DO_MOMENTO: Record<TipoDeMomento, string> = {
  CICLO_NATURAL: 'Ciclo natural',
  ANTICONCEPCIONAL_HORMONAL: 'Anticoncepcional hormonal',
  GESTANTE: 'Gestante',
  POS_PARTO: 'Pós-parto',
  MENOPAUSA: 'Menopausa',
  SEM_MENSTRUAR: 'Sem menstruar',
  PREFIRO_NAO_DIZER: 'Prefiro não dizer',
};

export type CompartilhamentoDoCiclo = 'NADA' | 'MOMENTO_E_FASE' | 'TUDO';

/** "O que meu treinador vê": o que cada nível inclui. O corte é da API; aqui só o texto. */
export const NIVEIS_DO_CICLO: readonly { valor: CompartilhamentoDoCiclo; titulo: string; descricao: string }[] = [
  { valor: 'NADA', titulo: 'Nada', descricao: 'Para ele, fica igual a quem não usa.' },
  {
    valor: 'MOMENTO_E_FASE', titulo: 'Só o momento e a fase',
    descricao: 'O momento, as datas da menstruação, o dia, a fase e a previsão. Sem fluxo, sintomas e observações.',
  },
  { valor: 'TUDO', titulo: 'Tudo', descricao: 'Inclui fluxo, sintomas, como você se sentiu, observações, o resumo dos ciclos e o histórico de momentos.' },
];

export const AJUDA_MOSTRAR_FASES =
  'Se você usa anticoncepcional hormonal ou tem ciclo irregular, as fases estimadas podem não valer para você.';

export const ROTULO_DA_FASE: Record<FaseDoCiclo, string> = {
  MENSTRUAL: 'Menstrual',
  FOLICULAR: 'Folicular',
  OVULATORIA: 'Ovulatória',
  LUTEA: 'Lútea',
};

export const ROTULO_DO_SINTOMA: Record<string, string> = {
  INCHACO: 'Inchaço',
  DOR_DE_CABECA: 'Dor de cabeça',
  SENSIBILIDADE_NAS_MAMAS: 'Sensibilidade nas mamas',
  ACNE: 'Acne',
  ALTERACAO_DE_HUMOR: 'Alteração de humor',
  CANSACO: 'Cansaço',
  ALTERACAO_DO_SONO: 'Alteração do sono',
  MAIS_FOME: 'Mais fome',
  NAUSEA: 'Náusea',
  DOR_LOMBAR: 'Dor lombar',
  ONDAS_DE_CALOR: 'Ondas de calor',
  SUOR_NOTURNO: 'Suor noturno',
};

export const ROTULO_DO_FLUXO: Record<string, string> = {
  SANGRAMENTO_LEVE: 'Escape',
  LEVE: 'Fluxo leve',
  MEDIO: 'Fluxo médio',
  INTENSO: 'Fluxo intenso',
};

export const ROTULO_DA_COLICA: Record<string, string> = {
  NENHUMA: 'Sem cólica',
  LEVE: 'Cólica leve',
  MEDIA: 'Cólica média',
  FORTE: 'Cólica forte',
};

/**
 * Os da escolha. Cansaço, alteração do sono e de humor viraram energia, sono e humor: saem daqui, mas o rótulo fica, porque os dias
 * antigos continuam legíveis e regravar um deles os mantém.
 */
const SINTOMAS_APOSENTADOS = ['CANSACO', 'ALTERACAO_DO_SONO', 'ALTERACAO_DE_HUMOR'];
export const SINTOMAS = Object.keys(ROTULO_DO_SINTOMA).filter((s) => !SINTOMAS_APOSENTADOS.includes(s));

export type EnergiaDoDia = 'BAIXA' | 'MEDIA' | 'ALTA';
export type SonoDoDia = 'RUIM' | 'REGULAR' | 'BOM';
export type HumorDoDia = 'BEM' | 'ESTAVEL' | 'PARA_BAIXO' | 'IRRITADA' | 'ANSIOSA';

export const ROTULO_DA_ENERGIA: Record<EnergiaDoDia, string> = { BAIXA: 'Baixa', MEDIA: 'Média', ALTA: 'Alta' };
export const ROTULO_DO_SONO: Record<SonoDoDia, string> = { RUIM: 'Ruim', REGULAR: 'Regular', BOM: 'Bom' };
export const ROTULO_DO_HUMOR: Record<HumorDoDia, string> = {
  BEM: 'Bem', ESTAVEL: 'Estável', PARA_BAIXO: 'Para baixo', IRRITADA: 'Irritada', ANSIOSA: 'Ansiosa',
};

/** Igual à regra da API: o fim da menstruação vai até o início mais 15 dias. */
export const DIAS_MAXIMOS_DA_MENSTRUACAO = 15;

const DIA = 86_400_000;

function ms(iso: string): number {
  const [a, m, d] = iso.split('-').map(Number);
  return Date.UTC(a, m - 1, d);
}

export function diferencaEmDias(de: string, ate: string): number {
  return Math.round((ms(ate) - ms(de)) / DIA);
}

function ordenados(registros: readonly RegistroDeCiclo[]): RegistroDeCiclo[] {
  return [...registros].sort((a, b) => (a.inicio < b.inicio ? -1 : a.inicio > b.inicio ? 1 : 0));
}

function momentosOrdenados(momentos: readonly MomentoDoCiclo[]): MomentoDoCiclo[] {
  return [...momentos].sort((a, b) => (a.inicio < b.inicio ? -1 : a.inicio > b.inicio ? 1 : 0));
}

/** O momento que vale na data; nulo antes do primeiro informado. */
export function momentoNaData(momentos: readonly MomentoDoCiclo[], data: string): MomentoDoCiclo | null {
  return momentosOrdenados(momentos).filter((m) => m.inicio <= data).at(-1) ?? null;
}

/** Só no Ciclo natural existem dia do ciclo, fase e previsão. */
export function ehCicloNatural(momentos: readonly MomentoDoCiclo[], data: string): boolean {
  return (momentoNaData(momentos, data)?.tipo ?? 'CICLO_NATURAL') === 'CICLO_NATURAL';
}

/** Os registros do período de Ciclo natural que contém a data, e se ele já acabou. Nulo = a data está em outro momento. */
export function cicloNaturalNaData(registros: readonly RegistroDeCiclo[], momentos: readonly MomentoDoCiclo[], data: string) {
  if (!ehCicloNatural(momentos, data)) return null;
  const outros = momentosOrdenados(momentos).filter((m) => m.tipo !== 'CICLO_NATURAL');
  const anterior = outros.filter((m) => m.inicio <= data).at(-1);
  // Depois de outro momento, o período começa no primeiro Ciclo natural seguinte (os seguidos contam como um só).
  const de = anterior ? momentosOrdenados(momentos).find((m) => m.inicio > anterior.inicio)!.inicio : '';
  const seguinte = outros.find((m) => m.inicio > data)?.inicio;
  return {
    registros: ordenados(registros).filter((r) => r.inicio >= de && (!seguinte || r.inicio < seguinte)),
    encerrado: seguinte !== undefined,
  };
}

/** Critérios de exibição da previsão, não clínicos (`docs/ciclo-menstrual.md`). */
const CICLO_QUE_CONTA = { minimo: 15, maximo: 90 };
const CICLOS_CONSIDERADOS = 6;
const CICLOS_PARA_PREVER_PELOS_REGISTROS = 3;
const FOLGA_DA_DURACAO_INFORMADA = 3;
/** Fase só com ciclos nesta faixa; fora dela, só a menstruação. */
const CICLO_COM_FASE = { minimo: 21, maximo: 45 };
/** Acima disto entre o mais curto e o mais longo, sem fase. */
const VARIACAO_COM_FASE = 7;
/** Acima disto, sem previsão. */
const VARIACAO_COM_PREVISAO = 14;
const DIAS_DE_REGISTRO_RECENTE = 60;

export interface IntervaloDoCiclo {
  menor: number;
  maior: number;
  origem: 'REGISTROS' | 'INFORMADA';
}

/** Os ciclos que contam (os seis últimos), do mais antigo ao mais novo: o registro que abriu cada um e os dias até o seguinte. */
export function ciclosQueContam(registros: readonly RegistroDeCiclo[]): { registro: RegistroDeCiclo; dias: number }[] {
  const lista = ordenados(registros);
  return lista.slice(1)
    .map((r, i) => ({ registro: lista[i], dias: diferencaEmDias(lista[i].inicio, r.inicio) }))
    .filter(({ dias }) => dias >= CICLO_QUE_CONTA.minimo && dias <= CICLO_QUE_CONTA.maximo)
    .slice(-CICLOS_CONSIDERADOS);
}

/** Em dias, os ciclos que contam. */
export const duracoesDosCiclos = (registros: readonly RegistroDeCiclo[]): number[] => ciclosQueContam(registros).map((c) => c.dias);

/** O ciclo mais curto e o mais longo esperados. Nunca iguais: a previsão não sai em data única. */
export function intervaloDoCiclo(registros: readonly RegistroDeCiclo[], habitual: number | null): IntervaloDoCiclo | null {
  const ciclos = duracoesDosCiclos(registros);
  if (ciclos.length >= CICLOS_PARA_PREVER_PELOS_REGISTROS) {
    const menor = Math.min(...ciclos);
    const maior = Math.max(...ciclos);
    if (maior - menor >= 2) return { menor, maior, origem: 'REGISTROS' };
    const media = Math.round(ciclos.reduce((a, b) => a + b, 0) / ciclos.length);
    return { menor: media - 1, maior: media + 1, origem: 'REGISTROS' };
  }
  if (habitual == null || habitual < CICLO_COM_FASE.minimo || habitual > CICLO_COM_FASE.maximo) return null;
  return { menor: habitual - FOLGA_DA_DURACAO_INFORMADA, maior: habitual + FOLGA_DA_DURACAO_INFORMADA, origem: 'INFORMADA' };
}

export function mediaDaMenstruacao(registros: readonly RegistroDeCiclo[]): number | null {
  const dias = registros.filter((r) => r.fim).map((r) => diferencaEmDias(r.inicio, r.fim!) + 1);
  if (dias.length === 0) return null;
  return Math.round(dias.reduce((a, b) => a + b, 0) / dias.length);
}

/** Passados 60 dias do último início, ou o ciclo mais longo mais 15 se for mais: a previsão e o dia somem. */
export function semRegistroRecente(registros: readonly RegistroDeCiclo[], hoje: string, habitual: number | null = null): boolean {
  const ultimo = ordenados(registros).at(-1);
  if (!ultimo) return true;
  const maior = intervaloDoCiclo(registros, habitual)?.maior ?? 0;
  return diferencaEmDias(ultimo.inicio, hoje) > Math.max(DIAS_DE_REGISTRO_RECENTE, maior + DIAS_MAXIMOS_DA_MENSTRUACAO);
}

export type Previsao =
  | { tipo: 'OUTRO_MOMENTO' }
  | { tipo: 'SEM_REGISTRO_RECENTE' }
  | { tipo: 'POUCOS_CICLOS' }
  | ({ tipo: 'VARIA_DEMAIS' } & IntervaloDoCiclo)
  /** `de`..`ate`: a janela em que a próxima menstruação é esperada. `PASSOU`: hoje já é depois dela. */
  | ({ tipo: 'PREVISTA' | 'PASSOU'; de: string; ate: string } & IntervaloDoCiclo);

export function previsaoDoCiclo(todos: readonly RegistroDeCiclo[], config: ConfigDoCiclo): Previsao {
  const natural = cicloNaturalNaData(todos, config.momentos, config.hoje);
  if (!natural) return { tipo: 'OUTRO_MOMENTO' };
  const { registros } = natural;
  if (semRegistroRecente(registros, config.hoje, config.duracaoHabitual)) return { tipo: 'SEM_REGISTRO_RECENTE' };
  const intervalo = intervaloDoCiclo(registros, config.duracaoHabitual);
  if (!intervalo) return { tipo: 'POUCOS_CICLOS' };
  if (intervalo.maior - intervalo.menor > VARIACAO_COM_PREVISAO) return { tipo: 'VARIA_DEMAIS', ...intervalo };
  const ultimo = ordenados(registros).at(-1)!.inicio;
  const de = somarDias(ultimo, intervalo.menor);
  const ate = somarDias(ultimo, intervalo.maior);
  return { tipo: config.hoje > ate ? 'PASSOU' : 'PREVISTA', de, ate, ...intervalo };
}

/**
 * Janelas de previsão da menstruação. O ciclo `n` à frente usa `n × menor` e `n × maior` e só aparece enquanto essa soma
 * variar até 7 dias. Passada a primeira janela, não se projeta o ciclo seguinte.
 */
export function janelasPrevistas(registros: readonly RegistroDeCiclo[], config: ConfigDoCiclo): { de: string; ate: string }[] {
  const previsao = previsaoDoCiclo(registros, config);
  if (previsao.tipo !== 'PREVISTA' && previsao.tipo !== 'PASSOU') return [];
  const janelas = [{ de: previsao.de, ate: previsao.ate }];
  if (previsao.tipo === 'PASSOU') return janelas;
  const ultimo = ordenados(registros).at(-1)!.inicio;
  for (let n = 2; n * (previsao.maior - previsao.menor) <= VARIACAO_COM_FASE; n++) {
    janelas.push({ de: somarDias(ultimo, n * previsao.menor), ate: somarDias(ultimo, n * previsao.maior) });
  }
  return janelas;
}

export function faseNaData(todos: readonly RegistroDeCiclo[], config: ConfigDoCiclo, data: string): LeituraDaFase {
  const natural = cicloNaturalNaData(todos, config.momentos, data);
  if (!natural) return { fase: null, diaDoCiclo: null, estimada: false };
  const { registros } = natural;
  const lista = registros;
  const anteriores = lista.filter((r) => r.inicio <= data);
  const atual = anteriores[anteriores.length - 1];
  if (!atual) return { fase: null, diaDoCiclo: null, estimada: false };
  const seguinte = lista[anteriores.length];
  // O último ciclo, sem próximo início registrado e já além da janela de registro recente, não tem como dizer em que dia está.
  let diaDoCiclo: number | null = !seguinte && semRegistroRecente(registros, data, config.duracaoHabitual)
    ? null : diferencaEmDias(atual.inicio, data) + 1;
  const fimMenstrual = atual.fim ?? fimDaMenstruacaoEmAndamento(atual.inicio, config.hoje);
  if (fimMenstrual != null && data <= fimMenstrual) return { fase: 'MENSTRUAL', diaDoCiclo, estimada: false };

  if (seguinte) {
    // Ciclo fechado por um início real: as fases saem pela data real.
    const comprimento = diferencaEmDias(atual.inicio, seguinte.inicio);
    if (!config.mostrarFases || comprimento < CICLO_COM_FASE.minimo || comprimento > CICLO_COM_FASE.maximo) {
      return { fase: null, diaDoCiclo, estimada: false };
    }
    return { fase: faseEstimada(data, somarDias(seguinte.inicio, -15), somarDias(seguinte.inicio, -13)), diaDoCiclo, estimada: true };
  }

  // Ela mudou de momento antes do próximo início: aquele ciclo não se projeta.
  if (natural.encerrado) return { fase: null, diaDoCiclo, estimada: false };
  const previsao = previsaoDoCiclo(registros, config);
  // Depois da primeira janela o que aparece é projeção: não há "Dia N" de um ciclo que ela ainda não registrou.
  if (previsao.tipo === 'PREVISTA' && data > previsao.ate) diaDoCiclo = null;
  const semFase: LeituraDaFase = { fase: null, diaDoCiclo, estimada: false };
  const janelas = janelasPrevistas(registros, config);
  if (janelas.some((j) => data >= j.de && data <= j.ate)) return { ...semFase, previsao: true };
  if (!config.mostrarFases || previsao.tipo !== 'PREVISTA') return semFase;
  const { menor, maior } = previsao;
  if (maior - menor > VARIACAO_COM_FASE || menor < CICLO_COM_FASE.minimo || maior > CICLO_COM_FASE.maximo) return semFase;
  // `n` = o ciclo que contém a data (1 = o atual): o da primeira janela que ainda vem depois dela.
  const n = janelas.findIndex((j) => data < j.de) + 1;
  if (n === 0) return semFase;
  if (n > 1) {
    // A menstruação projetada não vira fase: ficam sem fase os dias até a média dela depois da janela.
    const media = mediaDaMenstruacao(registros);
    if (media == null || data <= somarDias(janelas[n - 2].ate, media - 1)) return semFase;
  }
  const fase = faseEstimada(data, somarDias(atual.inicio, n * menor - 14), somarDias(atual.inicio, n * maior - 14));
  return { fase, diaDoCiclo, estimada: true };
}

/** Depois da menstruação: folicular até a véspera da ovulatória, e lútea depois dela. */
function faseEstimada(data: string, ovulatoriaDe: string, ovulatoriaAte: string): FaseDoCiclo {
  if (data < ovulatoriaDe) return 'FOLICULAR';
  return data <= ovulatoriaAte ? 'OVULATORIA' : 'LUTEA';
}

export function fasesNoPeriodo(registros: readonly RegistroDeCiclo[], config: ConfigDoCiclo, de: string, ate: string): FaixaDeFase[] {
  const faixas: FaixaDeFase[] = [];
  for (let dia = de; dia <= ate; dia = somarDias(dia, 1)) {
    const leitura = faseNaData(registros, config, dia);
    if (!leitura.fase) continue;
    const ultima = faixas[faixas.length - 1];
    if (ultima && ultima.fase === leitura.fase && ultima.estimada === leitura.estimada && somarDias(ultima.ate, 1) === dia) {
      ultima.ate = dia;
    } else {
      faixas.push({ de: dia, ate: dia, fase: leitura.fase, estimada: leitura.estimada });
    }
  }
  return faixas;
}

export function contarSintomas(dias: readonly DiaDeSintomas[], de: string, ate: string): ContagemDeSintoma[] {
  const contas = new Map<string, number>();
  const somar = (rotulo: string | undefined) => {
    if (!rotulo) return;
    contas.set(rotulo, (contas.get(rotulo) ?? 0) + 1);
  };
  for (const dia of dias) {
    if (dia.data < de || dia.data > ate) continue;
    somar(dia.fluxo ? ROTULO_DO_FLUXO[dia.fluxo] : undefined);
    somar(colicaConta(dia.colica) ? ROTULO_DA_COLICA[dia.colica] : undefined);
    for (const sintoma of dia.sintomas ?? []) somar(ROTULO_DO_SINTOMA[sintoma]);
  }
  return [...contas.entries()]
    .map(([rotulo, n]) => ({ rotulo, dias: n }))
    .sort((a, b) => b.dias - a.dias || a.rotulo.localeCompare(b.rotulo, 'pt'));
}

export function textoDaContagem(contagens: readonly ContagemDeSintoma[]): string {
  if (contagens.length === 0) return 'Nenhum sintoma registrado';
  return contagens.map((c) => `${c.rotulo}: ${c.dias} ${c.dias === 1 ? 'dia' : 'dias'}`).join(' · ');
}

/** Há início nos últimos 35 dias? O atalho da atualização só aparece quando não há. */
export function temInicioRecente(registros: readonly RegistroDeCiclo[], hoje: string): boolean {
  return ordenados(registros).some((r) => diferencaEmDias(r.inicio, hoje) <= 35 && r.inicio <= hoje);
}

export function registroEmAndamento(registros: readonly RegistroDeCiclo[]): RegistroDeCiclo | null {
  return ordenados(registros).find((r) => r.fim == null) ?? null;
}

export const PREVISAO_DA_MENSTRUACAO = 'Previsão da menstruação';

export const AVISO_DA_ESTIMATIVA = 'Estimativa pelos seus registros. Não serve para evitar nem para planejar gravidez.';

/** "Dia 9 do ciclo · Folicular (estimativa)". Sem dia, "—". */
export function textoDaLeitura(leitura: LeituraDaFase, curto = false): string {
  if (leitura.diaDoCiclo == null) return '—';
  const dia = curto ? `Dia ${leitura.diaDoCiclo}` : `Dia ${leitura.diaDoCiclo} do ciclo`;
  if (leitura.previsao) return `${dia} · ${PREVISAO_DA_MENSTRUACAO}`;
  if (!leitura.fase) return dia;
  const nome = ROTULO_DA_FASE[leitura.fase];
  return `${dia} · ${nome}${leitura.estimada ? ' (estimativa)' : ''}`;
}

/** "entre 23 e 25/01"; na virada do mês, "entre 30/12 e 02/01". */
function entreDatas(de: string, ate: string): string {
  return `entre ${de.slice(0, 7) === ate.slice(0, 7) ? de.slice(8) : dataCurta(de)} e ${dataCurta(ate)}`;
}

/** A previsão em texto, na voz de quem lê: a aluna (as telas dela) ou o treinador. Sem culpa, motivo ou "atraso". */
export function textoDaPrevisao(registros: readonly RegistroDeCiclo[], config: ConfigDoCiclo, quem: 'ALUNA' | 'TREINADOR'): string {
  const previsao = previsaoDoCiclo(registros, config);
  const aluna = quem === 'ALUNA';
  if (previsao.tipo === 'OUTRO_MOMENTO') return 'Sem previsão neste momento';
  if (previsao.tipo === 'SEM_REGISTRO_RECENTE') return 'Sem registro recente';
  if (previsao.tipo === 'POUCOS_CICLOS') return aluna ? 'Registre mais ciclos para ver a previsão' : 'Ainda sem ciclos suficientes para prever';
  if (previsao.tipo === 'VARIA_DEMAIS') {
    return `${aluna ? 'Seus últimos ciclos' : 'Os últimos ciclos dela'} variaram de ${previsao.menor} a ${previsao.maior} dias. Ainda não dá para prever.`;
  }
  const entre = entreDatas(previsao.de, previsao.ate);
  if (previsao.tipo === 'PASSOU') return `A previsão era ${entre}`;
  const base = aluna ? `Próxima menstruação ${entre}` : `Menstruação prevista ${entre} (estimativa)`;
  const origem = previsao.origem === 'INFORMADA' ? `, pela duração que ${aluna ? 'você' : 'ela'} informou` : '';
  const varia = config.mostrarFases && previsao.maior - previsao.menor > VARIACAO_COM_FASE
    ? `. ${aluna ? 'Seus ciclos variam. Por isso não mostramos a fase.' : 'Os ciclos dela variam. Por isso a fase não aparece.'}` : '';
  return `${base}${origem}${varia}`;
}

/**
 * A mesma previsão de `textoDaPrevisao`, em partes para o cartão da aluna: o que é, o destaque e o porquê. Cada frase aparece uma vez
 * (o `motivo` do anel repete a previsão em alguns casos).
 */
export function previsaoDaAluna(registros: readonly RegistroDeCiclo[], config: ConfigDoCiclo, motivo: string | null): {
  rotulo: string | null; destaque: string; detalhe: string | null;
} {
  const previsao = previsaoDoCiclo(registros, config);
  if (previsao.tipo === 'PREVISTA' || previsao.tipo === 'PASSOU') {
    const porque = [
      previsao.origem === 'INFORMADA' ? 'Pela duração que você informou.' : null,
      previsao.tipo === 'PREVISTA' && motivo && motivo !== PREVISAO_DA_MENSTRUACAO ? motivo : null,
    ].filter(Boolean).join(' ');
    return {
      rotulo: previsao.tipo === 'PREVISTA' ? 'Próxima menstruação' : 'A previsão era', destaque: entreDatas(previsao.de, previsao.ate), detalhe: porque || null,
    };
  }
  if (previsao.tipo === 'VARIA_DEMAIS') {
    return { rotulo: null, destaque: 'Ainda não dá para prever', detalhe: `Seus últimos ciclos variaram de ${previsao.menor} a ${previsao.maior} dias.` };
  }
  return { rotulo: null, destaque: textoDaPrevisao(registros, config, 'ALUNA'), detalhe: null };
}

/** No lugar do dia e da fase, na voz da aluna: "Gestante · desde 10/10/2026". */
export function textoDoMomento(momento: MomentoDoCiclo): string {
  return `${ROTULO_DO_MOMENTO[momento.tipo]} · desde ${dataParaTela(momento.inicio)}`;
}

/** Na voz do treinador. Quem ainda não informou e quem preferiu não dizer saem iguais. */
export function textoDoMomentoInformado(momento: MomentoDoCiclo | null | undefined): string {
  return !momento || momento.tipo === 'PREFIRO_NAO_DIZER' ? 'Momento não informado' : `Momento informado: ${ROTULO_DO_MOMENTO[momento.tipo]}`;
}

/** A linha de resumo da aluna: o momento, ou a leitura do dia no Ciclo natural. */
export function textoDeHoje(registros: readonly RegistroDeCiclo[], config: ConfigDoCiclo): string {
  const momento = momentoNaData(config.momentos, config.hoje);
  return momento && momento.tipo !== 'CICLO_NATURAL' ? textoDoMomento(momento) : textoDaLeitura(faseNaData(registros, config, config.hoje));
}

/** O que falta para gravar o momento, em uma frase para o botão; nulo = pode gravar. As datas vêm como na tela (dd/mm/aaaa). */
export function faltaNoMomento(
  form: { tipo: TipoDeMomento | null; desde: string; fimDaAberta: string }, aberta: RegistroDeCiclo | null, hoje: string,
): string | null {
  if (!form.tipo) return 'Escolha o seu momento.';
  if (!dataDaTela(form.desde)) return 'Informe desde quando.';
  if (erroDaData(form.desde, 'Desde quando', 'REGISTRO', hoje)) return 'Confira desde quando.';
  if (!pedeOFimDaAberta(form.tipo, aberta)) return null;
  const fim = dataDaTela(form.fimDaAberta);
  if (!fim) return 'Informe quando a sua menstruação terminou.';
  return fim < aberta!.inicio || fim > fimDaMenstruacaoEmAndamento(aberta!.inicio, hoje)! ? 'Confira quando a sua menstruação terminou.' : null;
}

/** Fora do Ciclo natural não fica menstruação em andamento: o fim é pedido antes da troca. */
export function pedeOFimDaAberta(tipo: TipoDeMomento | null, aberta: RegistroDeCiclo | null): boolean {
  return !!tipo && tipo !== 'CICLO_NATURAL' && aberta != null;
}

/**
 * Como gravar o "Mudar momento": outro momento a partir de uma data nova entra no histórico; o mesmo momento, ou uma data até o
 * início do atual, é correção do atual.
 */
export function comoMudarMomento(
  momentos: readonly MomentoDoCiclo[], tipo: TipoDeMomento, inicio: string,
): { acao: 'NOVO' } | { acao: 'CORRIGIR'; id: string } | { acao: 'RECUSAR'; motivo: string } {
  const lista = momentosOrdenados(momentos);
  const atual = lista.at(-1);
  if (!atual?.id || (tipo !== atual.tipo && inicio > atual.inicio)) return { acao: 'NOVO' };
  const anterior = lista.at(-2);
  if (anterior && inicio <= anterior.inicio) {
    return { acao: 'RECUSAR', motivo: `Use uma data depois de ${dataParaTela(anterior.inicio)}, quando começou o momento anterior.` };
  }
  return { acao: 'CORRIGIR', id: atual.id };
}

export interface FaixaDoGrafico {
  de: string;
  ate: string;
  rotulo: string;
  tom: string;
}

/** Índices dos pontos cuja data cai na faixa, para o gráfico desenhar atrás da linha. Sem data no ponto, nada. */
export function faixasSobrePontos(
  pontos: readonly { data?: string }[],
  faixas: readonly FaixaDoGrafico[],
): { de: number; ate: number; rotulo: string; tom: string }[] {
  if (pontos.length === 0 || pontos.some((p) => !p.data)) return [];
  const saida: { de: number; ate: number; rotulo: string; tom: string }[] = [];
  for (const faixa of faixas) {
    let de = -1;
    let ate = -1;
    pontos.forEach((p, i) => {
      if (p.data! >= faixa.de && p.data! <= faixa.ate) {
        if (de < 0) de = i;
        ate = i;
      }
    });
    if (de >= 0) saida.push({ de, ate, rotulo: faixa.rotulo, tom: faixa.tom });
  }
  return saida;
}

/** Os dados da API (da aluna ou do treinador, em qualquer nível) como a regra os lê. */
export function configDoCiclo(dados: {
  duracaoHabitual?: number | null; mostrarFases?: boolean | null;
  momentos?: readonly MomentoDoCiclo[] | null; momento?: MomentoDoCiclo | null;
}): ConfigDoCiclo {
  return {
    momentos: dados.momentos ?? (dados.momento ? [dados.momento] : []),
    duracaoHabitual: dados.duracaoHabitual ?? null,
    mostrarFases: dados.mostrarFases !== false,
    hoje: hojeDoCiclo(),
  };
}

/** "Hoje" das telas do ciclo: data de Brasília (UTC−3), nunca a do fuso do aparelho. A API também confere por ela. */
export function hojeDoCiclo(agora: Date = new Date()): string {
  return hojeEmBrasilia(agora);
}

/** A cólica "nenhuma" é uma resposta registrada, não um sintoma. */
const COLICA_NENHUMA = 'NENHUMA';

function colicaConta(colica: string | null | undefined): colica is string {
  return !!colica && colica !== COLICA_NENHUMA;
}

/** O ponto no calendário: fluxo, cólica, energia, sono, humor, observação ou sintoma. "Sem cólica" não conta. */
export function diaTemMarca(dia: {
  fluxo?: string | null; colica?: string | null; energia?: string | null; sono?: string | null; humor?: string | null;
  observacao?: string | null; sintomas?: readonly string[] | null;
} | undefined): boolean {
  return !!dia && !!(dia.fluxo || colicaConta(dia.colica) || dia.energia || dia.sono || dia.humor || dia.observacao
    || (dia.sintomas && dia.sintomas.length > 0));
}

/** Fim da menstruação em andamento: hoje, no máximo `DIAS_MAXIMOS_DA_MENSTRUACAO` depois do início. Nulo se começa depois de hoje. */
export function fimDaMenstruacaoEmAndamento(inicio: string, hoje: string): string | null {
  if (inicio > hoje) return null;
  const limite = somarDias(inicio, DIAS_MAXIMOS_DA_MENSTRUACAO);
  return hoje < limite ? hoje : limite;
}

/** Dias de menstruação registrada. Em andamento vai até hoje, no máximo 15 dias depois do início. */
export function diasDeMenstruacaoRegistrada(registros: readonly RegistroDeCiclo[], hoje: string): Set<string> {
  const dias = new Set<string>();
  for (const r of registros) {
    const fim = r.fim ?? fimDaMenstruacaoEmAndamento(r.inicio, hoje) ?? r.inicio;
    for (let dia = r.inicio; dia <= fim; dia = somarDias(dia, 1)) dias.add(dia);
  }
  return dias;
}

/** "Terminou hoje" só vale se a API aceita o fim de hoje: até o início mais 15 dias (e nunca antes do início). */
export function podeTerminarHoje(registro: RegistroDeCiclo, hoje: string): boolean {
  return registro.fim == null && hoje >= registro.inicio && hoje <= somarDias(registro.inicio, DIAS_MAXIMOS_DA_MENSTRUACAO);
}

/** Sem nenhum início registrado neste momento: no lugar do anel, a pergunta com a data. */
export const PERGUNTA_DO_PRIMEIRO_INICIO = 'Quando começou sua última menstruação?';

export interface AnelDoCiclo {
  /** A leitura de hoje: o dia do centro e a fase. */
  leitura: LeituraDaFase;
  /** Do último início ao fim da janela da previsão. Vazio = sem previsão: só o trilho. */
  arcos: SegmentoDaFaixa[];
  /** Por que hoje não há fase, em uma frase. Nulo quando há. */
  motivo: string | null;
}

/** Nulo fora do Ciclo natural: no lugar do anel vai o momento (`textoDoMomento`). */
export function anelDoCiclo(registros: readonly RegistroDeCiclo[], config: ConfigDoCiclo): AnelDoCiclo | null {
  const natural = cicloNaturalNaData(registros, config.momentos, config.hoje);
  if (!natural) return null;
  const leitura = faseNaData(registros, config, config.hoje);
  const ultimo = natural.registros.filter((r) => r.inicio <= config.hoje).at(-1);
  if (!ultimo) return { leitura, arcos: [], motivo: PERGUNTA_DO_PRIMEIRO_INICIO };
  const previsao = previsaoDoCiclo(registros, config);
  const arcos = previsao.tipo === 'PREVISTA' || previsao.tipo === 'PASSOU'
    ? segmentosDoPeriodo(fasesNoPeriodo(registros, config, ultimo.inicio, previsao.ate), ultimo.inicio, previsao.ate,
      janelasPrevistas(registros, config))
    : [];
  if (leitura.fase) return { leitura, arcos, motivo: null };
  let motivo: string;
  if (previsao.tipo !== 'PREVISTA') motivo = textoDaPrevisao(registros, config, 'ALUNA');
  else if (leitura.previsao) motivo = PREVISAO_DA_MENSTRUACAO;
  else if (!config.mostrarFases) motivo = 'As fases estimadas estão desligadas.';
  else if (previsao.maior - previsao.menor > VARIACAO_COM_FASE) motivo = 'Seus ciclos variam. Por isso não mostramos a fase.';
  // A janela (com a folga) pode sair da faixa mesmo quando a duração informada está dentro dela.
  else motivo = `A estimativa sai da faixa de ${CICLO_COM_FASE.minimo} a ${CICLO_COM_FASE.maximo} dias. Por isso não mostramos a fase.`;
  return { leitura, arcos, motivo };
}

export interface TrechoDoAnel { de: number; ate: number; fase: FaseDoCiclo | null; previsao: boolean }

/** Cada arco em fração da volta (0 = o alto, no sentido do relógio), e o meio do dia de hoje; nulo se hoje está fora dos arcos. */
export function trechosDoAnel(arcos: readonly SegmentoDaFaixa[], diaDoCiclo: number | null): { trechos: TrechoDoAnel[]; hoje: number | null } {
  const total = arcos.reduce((soma, a) => soma + a.dias, 0);
  let antes = 0;
  const trechos = arcos.map((a) => {
    const de = antes / total;
    antes += a.dias;
    return { de, ate: antes / total, fase: a.fase, previsao: !!a.previsao };
  });
  return { trechos, hoje: diaDoCiclo !== null && diaDoCiclo <= total ? (diaDoCiclo - 0.5) / total : null };
}

export interface SegmentoDaFaixa {
  de: string;
  ate: string;
  /** Nulo = trecho sem fase (espaçador). */
  fase: FaseDoCiclo | null;
  estimada: boolean;
  dias: number;
  previsao?: true;
}

/**
 * Segmentos do período `de`..`ate` na ordem das datas: cada fase, cada janela de previsão e, entre elas, os dias sem fase
 * (espaçadores), para que a faixa desenhe cada trecho na data certa. As faixas vêm de `fasesNoPeriodo` (ordenadas e dentro
 * do período); as janelas vêm de `janelasPrevistas` e são recortadas aqui.
 */
export function segmentosDoPeriodo(
  faixas: readonly FaixaDeFase[], de: string, ate: string, janelas: readonly { de: string; ate: string }[] = [],
): SegmentoDaFaixa[] {
  const segmentos: SegmentoDaFaixa[] = [];
  const vazio = (inicio: string, fim: string) => {
    if (inicio <= fim) segmentos.push({ de: inicio, ate: fim, fase: null, estimada: false, dias: diferencaEmDias(inicio, fim) + 1 });
  };
  const trechos: Omit<SegmentoDaFaixa, 'dias'>[] = [...faixas, ...janelas
    .map((j) => ({ de: j.de > de ? j.de : de, ate: j.ate < ate ? j.ate : ate, fase: null, estimada: true, previsao: true as const }))
    .filter((j) => j.de <= j.ate)].sort((a, b) => (a.de < b.de ? -1 : 1));
  let cursor = de;
  for (const trecho of trechos) {
    vazio(cursor, somarDias(trecho.de, -1));
    segmentos.push({ ...trecho, dias: diferencaEmDias(trecho.de, trecho.ate) + 1 });
    cursor = somarDias(trecho.ate, 1);
  }
  vazio(cursor, ate);
  return segmentos;
}
