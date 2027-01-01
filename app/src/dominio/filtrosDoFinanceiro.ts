import type { FiltroDeSituacao, TipoNoExtrato } from '../api/financeiroTipos';
import {
  ehId, lista, periodoDoEndereco, periodoParaEndereco, SEM_PERIODO, temPeriodo, textoDoPeriodo, um, umId, validos, type Parametro, type Periodo,
} from './filtrosComuns';
import { atalhoDasSituacoes } from './atalhosDeCobrancas';
import { periodoDoMes } from './financeiro';
import { dataParaTela, somarDias } from './formatos';
import { rotuloDoMesNumerico } from './mesDaCompetencia';
import { mesDoPeriodo, type EscolhaDeMes } from './seletorDeMes';

/**
 * Filtros do Financeiro (`docs/planos/filtros-nas-listas.md`, D7, D8 e lote 2): Cobranças (responsável, situações,
 * vencimento, aluno, plano e forma da baixa; a busca pelo aluno mora na tela) e o Extrato de Movimentações (período, conta,
 * categoria e tipo; a busca mora na tela). Tudo no endereço, junto do `?aba=`. A rota de cobranças filtra o vencimento por
 * `de`/`ate`; os "próximos 7 dias" (`?vencimento=PROXIMOS_7_DIAS`, o mini-cartão "Vencendo" do Início) são de hoje a
 * hoje + 7, a mesma janela do painel. Funções puras.
 */
export const PROXIMOS_7_DIAS = 'PROXIMOS_7_DIAS';
export const DIAS_DA_JANELA = 7;

/** As situações do filtro (sem "Todas": nada marcado = todas). */
export type SituacaoDoFiltro = Exclude<FiltroDeSituacao, 'TODAS'>;

/**
 * As situações reais, uma por chip, no plural dos outros filtros (30/11; o "Ativas" saiu: para quem usa, "ativa" era "falta
 * pagar" e mostrava a paga).
 * Sem sobreposição (Gustavo, 30/11): "A vencer" (`A_VENCER`) é a ABERTA com vencimento de hoje em diante e "Vencidas" a de
 * antes de hoje (Brasília, decidido pela API). Cancelada, estornada e renegociada aparecem na lista, mas ficam fora dos
 * Totais (contrato da API).
 */
export const SITUACOES_DO_FILTRO: readonly { valor: SituacaoDoFiltro; rotulo: string }[] = [
  { valor: 'A_VENCER', rotulo: 'A vencer' },
  { valor: 'VENCIDA', rotulo: 'Vencidas' },
  { valor: 'PAGA', rotulo: 'Pagas' },
  { valor: 'CANCELADA', rotulo: 'Canceladas' },
  { valor: 'ESTORNADA', rotulo: 'Estornadas' },
  { valor: 'RENEGOCIADA', rotulo: 'Renegociadas' },
  { valor: 'CONTESTADA', rotulo: 'Contestadas' },
];

/** As do painel: só as que o segmentado do topo não cobre (21/12). */
export const SITUACOES_DO_PAINEL = SITUACOES_DO_FILTRO.filter((s) => ['CANCELADA', 'ESTORNADA', 'RENEGOCIADA', 'CONTESTADA'].includes(s.valor));

const MES = /^\d{4}-(0[1-9]|1[0-2])$/;

/** Forma da baixa: registrada pelo treinador ou confirmada pelo provedor. */
export type FormaDoFiltro = 'MANUAL' | 'ONLINE';
export const FORMAS_DO_FILTRO: { valor: FormaDoFiltro; rotulo: string }[] = [
  { valor: 'MANUAL', rotulo: 'Pagamento registrado à mão' },
  { valor: 'ONLINE', rotulo: 'Pagamento online' },
];

export interface FiltrosDeCobrancas {
  /** Vazio = todas. A vencer e Vencidas não se sobrepõem; as duas juntas são toda a ABERTA. */
  situacoes: SituacaoDoFiltro[];
  meus: boolean;
  /** Vencimento de hoje a hoje + 7 (vale mais que o período). */
  proximos7Dias: boolean;
  /** Vencimento entre estas datas. */
  periodo: Periodo;
  /** Um aluno (vem do endereço, da ficha: `?alunoId=`). */
  alunoId: string | null;
  planoId: string | null;
  forma: FormaDoFiltro | null;
  /** Emissão: o dia (Brasília) em que a cobrança foi gerada. */
  emissao: Periodo;
  /** Pagamento: a data da baixa. */
  pagamento: Periodo;
  /**
   * Mês de vencimento `AAAA-MM` (financeiro, 19/11). Só no app: a API não tem esse filtro, então vai como vencimento do
   * dia 1 ao último dia do mês (`vencimentoDaApi`); a avulsa e a parcela de acordo, que não têm competência, entram pelo
   * mês em que vencem. Não convive com o filtro de vencimento (um ou outro): os dois mexem no mesmo `de`/`ate`.
   */
  mesVencimento: string | null;
}

export type ChaveDoFiltroDeCobrancas = 'responsavel' | 'situacao' | 'aluno' | 'plano' | 'forma' | 'emissao' | 'pagamento';

export const SEM_FILTROS_DE_COBRANCAS: FiltrosDeCobrancas = {
  situacoes: [], meus: false, proximos7Dias: false, periodo: SEM_PERIODO, alunoId: null, planoId: null, forma: null,
  emissao: SEM_PERIODO, pagamento: SEM_PERIODO, mesVencimento: null,
};

/**
 * O "Limpar filtros" das cobranças (painel, página e lista vazia): tira só o que veio do painel. Ficam o mês (ou o período)
 * e o segmento de situação, que moram no topo (21/12), e o aluno, que é o contexto de quem chegou pela ficha ("Ver no
 * Financeiro"; `docs/planos/filtros-laterais.md`, D5) e só sai por "Ver cobranças de todos os alunos". Situação que não é
 * de nenhum segmento veio do painel: volta para Todas.
 */
export const limpoDasCobrancas = (f: FiltrosDeCobrancas): FiltrosDeCobrancas => ({
  ...SEM_FILTROS_DE_COBRANCAS, alunoId: f.alunoId, mesVencimento: f.mesVencimento, proximos7Dias: f.proximos7Dias, periodo: f.periodo,
  situacoes: atalhoDasSituacoes(f.situacoes) === null ? [] : f.situacoes,
});

/**
 * As chaves das cobranças no endereço. `filtro=nenhum` não é filtro: registra que a pessoa tirou todos (filtro padrão das
 * cobranças, 19/11; `dominio/filtroPadraoDasCobrancas.ts`), para o recarregar e o voltar não trazerem o padrão de volta.
 */
export const CHAVES_DE_COBRANCAS = [
  'situacao', 'meus', 'mesVencimento', 'vencimento', 'de', 'ate', 'alunoId', 'planoId', 'forma', 'emissaoDe', 'emissaoAte', 'pagoDe', 'pagoAte', 'filtro',
] as const;

/** O período com os nomes da API e do endereço (`emissaoDe`/`emissaoAte`, `pagoDe`/`pagoAte`). */
function periodoComNomes(p: Periodo, de: string, ate: string): Record<string, string> {
  return { ...(p.de ? { [de]: p.de } : {}), ...(p.ate ? { [ate]: p.ate } : {}) };
}

export interface ParametrosDeCobrancas {
  situacao?: Parametro;
  meus?: Parametro;
  vencimento?: Parametro;
  de?: Parametro;
  ate?: Parametro;
  alunoId?: Parametro;
  planoId?: Parametro;
  forma?: Parametro;
  emissaoDe?: Parametro;
  emissaoAte?: Parametro;
  pagoDe?: Parametro;
  pagoAte?: Parametro;
  mesVencimento?: Parametro;
  filtro?: Parametro;
}

/** `situacao=ABERTA` de links antigos (e do Vencendo do Início) abre como A vencer + Vencidas: a mesma lista na API. */
const semAberta = (v: Parametro) => lista(v).flatMap((s) => (s.toUpperCase() === 'ABERTA' ? ['A_VENCER', 'VENCIDA'] : [s]));

export function lerCobrancasDoEndereco(q: ParametrosDeCobrancas): FiltrosDeCobrancas {
  const proximos7Dias = lista(q.vencimento)[0] === PROXIMOS_7_DIAS;
  const id = (v: Parametro) => lista(v).find(ehId) ?? null;
  const periodo = proximos7Dias ? SEM_PERIODO : periodoDoEndereco(q.de, q.ate);
  const mes = lista(q.mesVencimento)[0];
  return {
    situacoes: validos(semAberta(q.situacao), SITUACOES_DO_FILTRO),
    meus: lista(q.meus)[0] === 'true',
    proximos7Dias,
    periodo,
    // O vencimento do endereço vale mais que a competência (os dois viram o mesmo `de`/`ate`).
    mesVencimento: !proximos7Dias && !temPeriodo(periodo) && mes && MES.test(mes) ? mes : null,
    alunoId: id(q.alunoId),
    planoId: id(q.planoId),
    forma: um(q.forma, FORMAS_DO_FILTRO),
    emissao: periodoDoEndereco(q.emissaoDe, q.emissaoAte),
    pagamento: periodoDoEndereco(q.pagoDe, q.pagoAte),
  };
}

export function cobrancasParaEndereco(f: FiltrosDeCobrancas): Record<string, string> {
  return {
    ...(f.situacoes.length ? { situacao: f.situacoes.join(',') } : {}),
    ...(f.meus ? { meus: 'true' } : {}),
    ...(f.mesVencimento ? { mesVencimento: f.mesVencimento } : {}),
    ...(f.proximos7Dias ? { vencimento: PROXIMOS_7_DIAS } : periodoParaEndereco(f.periodo)),
    ...(f.alunoId ? { alunoId: f.alunoId } : {}),
    ...(f.planoId ? { planoId: f.planoId } : {}),
    ...(f.forma ? { forma: f.forma } : {}),
    ...periodoComNomes(f.emissao, 'emissaoDe', 'emissaoAte'),
    ...periodoComNomes(f.pagamento, 'pagoDe', 'pagoAte'),
  };
}

/** O pedido de `listarCobrancas` (sem a página nem a busca). */
export function cobrancasParaApi(f: FiltrosDeCobrancas, hoje: string) {
  return {
    situacoes: f.situacoes,
    meus: f.meus,
    ...vencimentoDaApi(f, hoje),
    ...(f.alunoId ? { alunoId: f.alunoId } : {}),
    ...(f.planoId ? { planoId: f.planoId } : {}),
    ...(f.forma ? { forma: f.forma } : {}),
    ...periodoComNomes(f.emissao, 'emissaoDe', 'emissaoAte'),
    ...periodoComNomes(f.pagamento, 'pagoDe', 'pagoAte'),
  };
}

/** O vencimento que vai à API (`de`/`ate`), com a data de hoje de Brasília. */
export function vencimentoDaApi(f: FiltrosDeCobrancas, hoje: string): { de?: string; ate?: string } {
  if (f.proximos7Dias) return { de: hoje, ate: somarDias(hoje, DIAS_DA_JANELA) };
  if (f.mesVencimento && !temPeriodo(f.periodo)) return periodoDoMes(f.mesVencimento);
  return { ...(f.periodo.de ? { de: f.periodo.de } : {}), ...(f.periodo.ate ? { ate: f.periodo.ate } : {}) };
}

export const chaveDasCobrancas = (f: FiltrosDeCobrancas, busca = '') =>
  JSON.stringify([[...f.situacoes].sort(), f.meus, f.proximos7Dias, f.periodo.de, f.periodo.ate, f.alunoId, f.planoId, f.forma,
    f.emissao.de, f.emissao.ate, f.pagamento.de, f.pagamento.ate, f.mesVencimento, busca.trim()]);

export const temVencimento = (f: FiltrosDeCobrancas) => f.proximos7Dias || temPeriodo(f.periodo);

/** "próximos 7 dias (até 26/10/2026)" ou o período. */
export function textoDoVencimento(f: FiltrosDeCobrancas, hoje: string): string {
  if (f.proximos7Dias) return `de hoje até ${dataParaTela(somarDias(hoje, DIAS_DA_JANELA))}`;
  return textoDoPeriodo(f.periodo);
}

export interface ChipDoFinanceiro<C extends string> { chave: C; texto: string }

/** Os nomes que a tela conhece (planos comerciais); sem nome, um texto neutro. */
export interface NomesDasCobrancas { plano?: (id: string) => string | null }

/**
 * Um chip por critério do painel (o contador do botão é quantos são, D6). O mês (ou período) de vencimento e o segmento de
 * situação moram à vista no topo e nunca viram chip (21/12); a situação só vira quando não é a de nenhum segmento. O aluno
 * também não: é o contexto da tela, mostrado à parte com "Ver cobranças de todos os alunos" (D5).
 */
export function chipsDasCobrancas(f: FiltrosDeCobrancas, nomes: NomesDasCobrancas = {}): ChipDoFinanceiro<ChaveDoFiltroDeCobrancas>[] {
  return [
    ...(f.meus ? [{ chave: 'responsavel' as const, texto: 'Responsável: Meus' }] : []),
    ...(atalhoDasSituacoes(f.situacoes) === null ? [{ chave: 'situacao' as const, texto: `Situação: ${textoDasSituacoes(f.situacoes)}` }] : []),
    ...(f.planoId ? [{ chave: 'plano' as const, texto: `Plano: ${nomes.plano?.(f.planoId) ?? 'escolhido'}` }] : []),
    ...(f.forma ? [{ chave: 'forma' as const, texto: `Forma: ${FORMAS_DO_FILTRO.find((o) => o.valor === f.forma)?.rotulo ?? f.forma}` }] : []),
    ...(temPeriodo(f.emissao) ? [{ chave: 'emissao' as const, texto: `Emissão: ${textoDoPeriodo(f.emissao)}` }] : []),
    ...(temPeriodo(f.pagamento) ? [{ chave: 'pagamento' as const, texto: `Pagamento: ${textoDoPeriodo(f.pagamento)}` }] : []),
  ];
}

export function semOFiltroDeCobrancas(f: FiltrosDeCobrancas, chave: ChaveDoFiltroDeCobrancas): FiltrosDeCobrancas {
  switch (chave) {
    case 'responsavel': return { ...f, meus: false };
    case 'situacao': return { ...f, situacoes: [] };
    case 'aluno': return { ...f, alunoId: null };
    case 'plano': return { ...f, planoId: null };
    case 'forma': return { ...f, forma: null };
    case 'emissao': return { ...f, emissao: SEM_PERIODO };
    case 'pagamento': return { ...f, pagamento: SEM_PERIODO };
  }
}

/** Só o vencimento muda: um mês, os próximos 7 dias, um período ou, com `null`, todos os meses. Um tira o outro. */
export function comOVencimento(f: FiltrosDeCobrancas, v: EscolhaDeMes): FiltrosDeCobrancas {
  return {
    ...f, mesVencimento: v && 'mes' in v ? v.mes : null, proximos7Dias: !!v && 'proximos7Dias' in v, periodo: v && 'periodo' in v ? v.periodo : SEM_PERIODO,
  };
}

/** "A vencer, Pagas", na ordem das opções; vazio = "Todas". O atalho em vigor já aparece marcado acima da lista. */
export function textoDasSituacoes(situacoes: readonly SituacaoDoFiltro[]): string {
  const texto = SITUACOES_DO_FILTRO.filter((o) => situacoes.includes(o.valor)).map((o) => o.rotulo).join(', ');
  return texto || 'Todas';
}

/** Texto da contagem do cartão ("A vencer, Vencidas, vencimento de hoje até 26/10/2026: 3 cobranças, por vencimento."). */
export function descricaoDasCobrancas(f: FiltrosDeCobrancas, hoje: string, total: number): string {
  const situacao = textoDasSituacoes(f.situacoes);
  const vencimento = temVencimento(f) ? `, vencimento ${textoDoVencimento(f, hoje)}`
    : f.mesVencimento ? `, mês de vencimento ${rotuloDoMesNumerico(f.mesVencimento)}` : '';
  // A API ordena do vencimento mais antigo ao mais novo quando o filtro é só de abertas (a vencer e/ou vencidas) e, no resto
  // (Pagas, Todas, misturas), ao contrário. Só vencidas: a mais antiga primeiro é a de mais dias de atraso.
  const soAbertas = f.situacoes.length > 0 && f.situacoes.every((s) => s === 'A_VENCER' || s === 'VENCIDA');
  const ordem = atalhoDasSituacoes(f.situacoes) === 'INADIMPLENTES' ? 'da mais atrasada para a menos atrasada'
    : soAbertas ? 'do vencimento mais antigo ao mais novo' : 'do vencimento mais novo ao mais antigo';
  return `${situacao}${vencimento}: ${total} ${total === 1 ? 'cobrança' : 'cobranças'}, ${ordem}. Toque na linha para abrir.`;
}

// ---- Extrato de Movimentações ----

export const TIPOS_DO_EXTRATO: { valor: TipoNoExtrato; rotulo: string }[] = [
  { valor: 'ENTRADA', rotulo: 'Entradas' },
  { valor: 'SAIDA', rotulo: 'Saídas' },
  { valor: 'TRANSFERENCIA', rotulo: 'Transferências' },
];
/** O valor de `?conta=` que pede o que ficou fora dos saldos. */
export const SEM_CONTA = 'SEM';

export interface FiltrosDoExtrato {
  /** Vazio = todos os meses (`?mes=todos`). */
  periodo: Periodo;
  /** Id da conta, `SEM` ou todas. */
  contaId: string | null;
  categoriaId: string | null;
  tipo: TipoNoExtrato | null;
  busca: string;
}
export type ChaveDoFiltroDoExtrato = 'tipo' | 'categoria';
export const CHAVES_DO_EXTRATO = ['de', 'ate', 'mes', 'conta', 'categoria', 'tipo'] as const;

/** Sem período no endereço, o mês corrente; `?mes=todos` tira o corte. */
export function lerExtratoDoEndereco(q: Partial<Record<(typeof CHAVES_DO_EXTRATO)[number], Parametro>>, hoje: string): FiltrosDoExtrato {
  const periodo = periodoDoEndereco(q.de, q.ate);
  return {
    periodo: lista(q.mes)[0] === 'todos' ? SEM_PERIODO : temPeriodo(periodo) ? periodo : periodoDoMes(hoje.slice(0, 7)),
    contaId: lista(q.conta)[0] === SEM_CONTA ? SEM_CONTA : umId(q.conta),
    categoriaId: umId(q.categoria),
    tipo: um(q.tipo, TIPOS_DO_EXTRATO),
    // Nunca vem do endereço: pode ser o nome de um aluno.
    busca: '',
  };
}

export const extratoParaEndereco = (f: FiltrosDoExtrato): Record<string, string> => ({
  ...(temPeriodo(f.periodo) ? periodoParaEndereco(f.periodo) : { mes: 'todos' }),
  ...(f.contaId ? { conta: f.contaId } : {}),
  ...(f.categoriaId ? { categoria: f.categoriaId } : {}),
  ...(f.tipo ? { tipo: f.tipo } : {}),
});

/** O recorte do uso de uma categoria: sem conta, tipo nem busca, senão o total não bate com o da linha. */
export const extratoDaCategoria = (categoriaId: string, { de, ate }: { de: string; ate: string }): FiltrosDoExtrato =>
  ({ periodo: { de, ate }, contaId: null, categoriaId, tipo: null, busca: '' });

/** O que vai para a API. */
export const extratoParaApi = (f: FiltrosDoExtrato) => ({
  de: f.periodo.de, ate: f.periodo.ate, conta: f.contaId, categoria: f.categoriaId, tipo: f.tipo, busca: f.busca || undefined,
});

/** Só o que veio do painel: mês e conta mostram e trocam o seu no topo; não viram chip nem contam aqui. */
export const temFiltroDoExtrato = (f: FiltrosDoExtrato) => !!f.tipo || !!f.categoriaId;
export const limpoDoExtrato = (f: FiltrosDoExtrato): FiltrosDoExtrato => ({ ...f, tipo: null, categoriaId: null });

export function escolhaDoExtrato({ periodo }: Pick<FiltrosDoExtrato, 'periodo'>): EscolhaDeMes {
  const mes = mesDoPeriodo(periodo);
  return mes ? { mes } : temPeriodo(periodo) ? { periodo } : null;
}

export function comOPeriodoDoExtrato(f: FiltrosDoExtrato, e: EscolhaDeMes): FiltrosDoExtrato {
  return { ...f, periodo: e && 'mes' in e ? periodoDoMes(e.mes) : e && 'periodo' in e ? e.periodo : SEM_PERIODO };
}

/** O mês do Resultado: o mesmo do Extrato, quando ele mostra um mês inteiro que já começou; senão, o corrente. */
export function mesDoResultado(f: Pick<FiltrosDoExtrato, 'periodo'>, hoje: string): string {
  const mes = mesDoPeriodo(f.periodo);
  return mes && mes <= hoje.slice(0, 7) ? mes : hoje.slice(0, 7);
}

export function chipsDoExtrato(f: FiltrosDoExtrato, nomeDaCategoria: (id: string) => string | undefined): ChipDoFinanceiro<ChaveDoFiltroDoExtrato>[] {
  return [
    ...(f.tipo ? [{ chave: 'tipo' as const, texto: `Tipo: ${TIPOS_DO_EXTRATO.find((o) => o.valor === f.tipo)?.rotulo ?? f.tipo}` }] : []),
    ...(f.categoriaId ? [{ chave: 'categoria' as const, texto: `Categoria: ${nomeDaCategoria(f.categoriaId) ?? 'escolhida'}` }] : []),
  ];
}

export const semOFiltroDoExtrato = (f: FiltrosDoExtrato, chave: ChaveDoFiltroDoExtrato): FiltrosDoExtrato =>
  (chave === 'tipo' ? { ...f, tipo: null } : { ...f, categoriaId: null });
