import type {
  ConferenciaDePagamento,
  CartoesDoPainel,
  CobrancaAutomatica,
  CobrancaDoAluno,
  CobrancaResponse,
  FormaDeRecebimento,
  MotivoDaConferencia,
  FiltroDeSituacao,
  FormaDePagamento,
  JurosDoParcelamento,
  Liquido,
  MesDoPainel,
  Painel,
  PeriodoDoPlano,
  PlanoDoAluno,
  PlanoResponse,
  ProvedorDaConferencia,
  RetornoDoPagamento,
  SituacaoDaCobranca,
  SituacaoDaContratacao,
  TipoDaCobranca,
  ValorEQuantidade,
} from '../api/financeiroTipos';
import { dataSemAnoCorrente } from './datasRelativas';
import { enfaseDaMedida, enfaseDoNumero, type EnfaseDoNumero } from './destaque';
import { centavosParaTela, dataCurta, SEM_DADO, REAIS } from './formatos';
import { ehCobradaPelaKiwify, motivoComProvedor, MOTIVOS_DA_KIWIFY } from './kiwify';
import { rotuloDoMesNumerico } from './mesDaCompetencia';
import { contagemParaTela, MARCA_PARCIAL } from './numeros';

/**
 * Regras puras do financeiro do aluno ao treinador. Dinheiro em centavos inteiros; `null` da API é "sem dado" e aparece
 * como "—" (nunca zero inventado, `docs/planos/nulo-e-cobertura.md`, 13/11). A API devolve 0 para a consulta válida e vazia
 * (recebido, a receber, recorrente, pagantes, atraso, resultado do mês) e nulo só para "sem dado" (período futuro, passado
 * total, filtro "Meus" nas avulsas): o app lê o que vem, sem converter nulo em zero.
 * `vencida` e `diasDeAtraso` vêm da API, calculados em Brasília: nada aqui decide "vencida" pela data do aparelho. O app
 * nunca calcula valor de cobrança.
 */

// ---- Textos fixos ----

/**
 * Dito ao lado de inadimplência, previsto e atrasado: o painel só enxerga cobranças que já existem. Desde a Fase 1 (D1) a
 * mensalidade nasce todo mês pela rotina diária, paga ou não: o que ainda não existe é o mês seguinte ao da próxima cobrança.
 */
export const NOTA_CONSIDERA_GERADAS = 'considera as cobranças já geradas';

/**
 * Ressalva informativa de `Painel.historicoFinanceiroParcial` (13/11): texto exato decidido pelo Gustavo. Desde 25/11 só o
 * Início a mostra; as abas do Financeiro não.
 */
export const AVISO_HISTORICO_PARCIAL =
  'Parte do histórico financeiro foi removida em uma limpeza anterior. Os valores exibidos consideram os registros preservados e podem não representar todo o movimento dos períodos afetados.';

/** O aviso quando a API marca o histórico como parcial; `null` (sem aviso) para `false`, ausente ou sem painel. */
export function avisoDoHistoricoParcial(p: { historicoFinanceiroParcial?: boolean } | null | undefined): string | null {
  return p?.historicoFinanceiroParcial === true ? AVISO_HISTORICO_PARCIAL : null;
}

/**
 * Explicação na ação de exportar (13/11, texto do Gustavo): a API acrescenta a coluna `historico_financeiro_parcial` ao CSV; a
 * frase vive na folha da exportação, nunca dentro do arquivo. O app não depende das colunas: baixa o texto como veio.
 */
export const AVISO_EXPORTACAO_PARCIAL =
  "Esta exportação inclui a coluna historico_financeiro_parcial. Quando for 'true', parte do histórico financeiro foi removida em uma limpeza anterior e os valores consideram só os registros preservados.";

/** A explicação do CSV quando a API marca o histórico como parcial; `null` para `false`, ausente ou sem painel. */
export function avisoDaExportacao(p: { historicoFinanceiroParcial?: boolean } | null | undefined): string | null {
  return p?.historicoFinanceiroParcial === true ? AVISO_EXPORTACAO_PARCIAL : null;
}

/** Rótulo fixo do resultado do mês: não é lucro, só o que foi registrado. */
export const ROTULO_RESULTADO_DO_MES = 'Resultado do mês (entradas − saídas registradas)';

export const TEXTO_LIQUIDO_INDISPONIVEL = 'indisponível';

export const AVISO_LIQUIDO =
  'O valor líquido ainda não é calculado: nenhuma taxa é descontada nem estimada. Os valores acima são os brutos.';

/**
 * "Como calculamos estes números", parte 1: o glossário dos indicadores. O termo é o título do cartão do painel, para a
 * pessoa achar a definição pelo nome que acabou de ler; a explicação é a de sempre.
 */
export const DEFINICOES_DO_PAINEL = [
  { termo: 'Recebido', explicacao: 'Soma das cobranças pagas no período, pela data do pagamento.' },
  { termo: 'A receber', explicacao: 'Cobranças em aberto com vencimento de hoje em diante.' },
  { termo: 'Vencidas', explicacao: 'Todas as cobranças em aberto com vencimento anterior a hoje (horário de Brasília), de qualquer data: não muda com o período. É o mesmo número do Início.' },
  { termo: 'Venceu neste período', explicacao: 'Das vencidas, só as que têm o vencimento dentro do período escolhido. É a base da inadimplência.' },
  { termo: 'Inadimplência', explicacao: 'Entre as cobranças que já venceram no período e não foram canceladas, a parte do valor que segue em aberto.' },
  { termo: 'Receita recorrente mensal', explicacao: 'Contratações ativas, sem parcela única, com o valor dividido pelos meses da periodicidade do plano.' },
] as const satisfies readonly { termo: string; explicacao: string }[];

export type TermoDoPainel = (typeof DEFINICOES_DO_PAINEL)[number]['termo'];

/** A definição de um termo do glossário (o ⓘ do cartão e do bloco; 14/12): o mesmo texto, nunca outro. */
export const definicaoDoPainel = (termo: TermoDoPainel): string => DEFINICOES_DO_PAINEL.find((d) => d.termo === termo)!.explicacao;

/** O termo do glossário de cada cartão do painel (pela chave, nunca pelo título); pagantes e valor médio não têm definição. */
export const TERMO_DO_CARTAO: Partial<Record<CartaoDoPainel['chave'], TermoDoPainel>> = {
  recebido: 'Recebido',
  aReceber: 'A receber',
  vencidas: 'Vencidas',
  recorrente: 'Receita recorrente mensal',
};

/** Parte 2, "Períodos e limites dos dados": o que vale para vários números ao mesmo tempo (não é definição de um só). */
export const LIMITES_DOS_DADOS = [
  'Previsto, vencidas e inadimplência consideram as cobranças já geradas. A mensalidade é gerada todo mês, paga ou não, uma de cada vez: os meses depois da próxima cobrança ainda não entram no previsto.',
  'Resultado do mês: entradas menos saídas registradas, somando o recebido das cobranças com os lançamentos avulsos. Não é um resultado contábil.',
  'Com o filtro "Meus", os lançamentos avulsos ficam de fora, porque não pertencem a um aluno.',
] as const;

// ---- Datas ----

/** "Hoje" de Brasília (UTC−3 fixo), independente do fuso do aparelho. Use em vez de `hojeIso` nas regras do financeiro. */
export function hojeEmBrasilia(agora: Date = new Date()): string {
  return new Date(agora.getTime() - 3 * 3600 * 1000).toISOString().slice(0, 10);
}

function doisDigitos(n: number): string {
  return String(n).padStart(2, '0');
}

function ultimoDiaDoMes(ano: number, mes: number): number {
  return new Date(Date.UTC(ano, mes, 0)).getUTCDate();
}

/** Dias corridos entre duas datas ISO (`b - a`). */
function diasEntre(a: string, b: string): number {
  const [ya, ma, da] = a.split('-').map(Number);
  const [yb, mb, db] = b.split('-').map(Number);
  return Math.round((Date.UTC(yb, mb - 1, db) - Date.UTC(ya, ma - 1, da)) / 86_400_000);
}

// ---- Rótulos ----

const PERIODICIDADES: Record<PeriodoDoPlano, string> = {
  MENSAL: 'Mensal',
  TRIMESTRAL: 'Trimestral',
  SEMESTRAL: 'Semestral',
  ANUAL: 'Anual',
  PARCELA_UNICA: 'Parcela única',
};

export const OPCOES_DE_PERIODICIDADE: readonly { valor: PeriodoDoPlano; rotulo: string }[] = (
  Object.keys(PERIODICIDADES) as PeriodoDoPlano[]
).map((valor) => ({ valor, rotulo: PERIODICIDADES[valor] }));

export function rotuloDaPeriodicidade(p: PeriodoDoPlano | null | undefined): string {
  return p ? (PERIODICIDADES[p] ?? SEM_DADO) : SEM_DADO;
}

const FORMAS: Record<FormaDePagamento, string> = {
  DINHEIRO: 'Dinheiro',
  PIX_DIRETO: 'Pix direto',
  TRANSFERENCIA: 'Transferência',
  OUTRO: 'Outro',
  PIX: 'Pix',
  CARTAO: 'Cartão',
  KIWIFY: 'Kiwify',
};

export function rotuloDaForma(f: FormaDePagamento | null | undefined): string {
  return f ? (FORMAS[f] ?? SEM_DADO) : SEM_DADO;
}

/** Só estas quatro podem ser escolhidas numa baixa manual; `PIX` e `CARTAO` só vêm do recebimento online. */
export const FORMAS_MANUAIS: readonly { valor: FormaDePagamento; rotulo: string }[] = (
  ['DINHEIRO', 'PIX_DIRETO', 'TRANSFERENCIA', 'OUTRO'] as const
).map((valor) => ({ valor, rotulo: FORMAS[valor] }));

export type TomDoSelo = 'sucesso' | 'atencao' | 'perigo' | 'neutro';

export interface SeloFinanceiro {
  tom: TomDoSelo;
  rotulo: string;
}

/**
 * Verde paga; âmbar a vencer e contestada; vermelho vencida (vem da API); cinza cancelada e estornada. Os tons são os da
 * exceção da cobrança (seção 4.5 do `docs/design-e-front.md`); no aluno, a que vai vencer é neutra (`seloDaCobrancaDoAluno`).
 */
export function seloDaCobranca(c: { situacao: SituacaoDaCobranca; vencida?: boolean }): SeloFinanceiro {
  switch (c.situacao) {
    case 'PAGA':
      return { tom: 'sucesso', rotulo: 'Paga' };
    case 'ABERTA':
      return c.vencida ? { tom: 'perigo', rotulo: 'Vencida' } : { tom: 'atencao', rotulo: 'A vencer' };
    case 'CANCELADA':
      return { tom: 'neutro', rotulo: 'Cancelada' };
    case 'ESTORNADA':
      return { tom: 'neutro', rotulo: 'Estornada' };
    case 'CONTESTADA':
      // Ainda espera o banco decidir: atenção, não encerrada.
      return { tom: 'atencao', rotulo: 'Contestada' };
    case 'RENEGOCIADA':
      // Entrou num acordo (D14): não se cobra mais esta; quem se cobra são as parcelas do acordo.
      return { tom: 'neutro', rotulo: 'Renegociada' };
    default:
      return { tom: 'neutro', rotulo: SEM_DADO };
  }
}

/** O selo na tela do aluno (22/12): a que vai vencer é neutra (ainda não há o que resolver); vermelho só na vencida. O treinador segue no `seloDaCobranca`. */
export function seloDaCobrancaDoAluno(c: { situacao: SituacaoDaCobranca; vencida?: boolean }): SeloFinanceiro {
  const selo = seloDaCobranca(c);
  return c.situacao === 'ABERTA' && !c.vencida ? { ...selo, tom: 'neutro' } : selo;
}

/**
 * O selo da situação na tabela de cobranças (25/11): a vencida diz há quanto tempo, dentro do selo ("Vencida há 16 dias",
 * "Vencida há 1 dia"), para a linha ter uma altura só. Sem os dias da API (nulo, ou zero: vencida hoje), o selo continua
 * "Vencida", como `seloDaCobranca`. As outras situações não mudam.
 */
export function seloDaCobrancaNaTabela(c: Pick<CobrancaResponse, 'situacao' | 'vencida' | 'diasDeAtraso'>): SeloFinanceiro {
  const selo = seloDaCobranca(c);
  const dias = c.diasDeAtraso;
  if (c.situacao !== 'ABERTA' || !c.vencida || typeof dias !== 'number' || !Number.isFinite(dias) || dias < 1) return selo;
  return { ...selo, rotulo: `${selo.rotulo} há ${dias} ${dias === 1 ? 'dia' : 'dias'}` };
}

/** A coluna Competência da tabela: só o mês "MM/AAAA"; a avulsa e a parcela de acordo, que não têm, dizem "—" (a descrição fica no detalhe). */
export function competenciaDaCobranca(c: Pick<CobrancaResponse, 'competencia' | 'tipo'>): string {
  return c.competencia && !temDescricaoPropria(c.tipo) ? rotuloDoMesNumerico(c.competencia) : SEM_DADO;
}

/** Cobrança de saída (criada ao encerrar o plano): o nome no app inteiro, aluno e treinador. Nunca "Mensalidade". */
export const ROTULO_COBRANCA_DE_SAIDA = 'Cobrança de saída';

/** Cobrança lançada pelo treinador, sem plano (Fase 1 do financeiro): o nome no app inteiro. */
export const ROTULO_COBRANCA_AVULSA = 'Cobrança avulsa';

/** Parcela de um acordo de renegociação (D14): o nome no app inteiro. A descrição dela ("Renegociação (Parcela 1/3)") é do servidor. */
export const ROTULO_PARCELA_DO_ACORDO = 'Parcela do acordo';

/** "Mensalidade", "Cobrança de saída", "Cobrança avulsa" ou "Parcela do acordo". Sem `tipo` (dado antigo do aparelho), a mensalidade. */
export function rotuloDoTipoDaCobranca(tipo: TipoDaCobranca | null | undefined): string {
  if (tipo === 'SAIDA') return ROTULO_COBRANCA_DE_SAIDA;
  if (tipo === 'RENEGOCIACAO') return ROTULO_PARCELA_DO_ACORDO;
  return tipo === 'AVULSA' ? ROTULO_COBRANCA_AVULSA : 'Mensalidade';
}

/** Avulsa e parcela do acordo não têm plano nem competência: a `descricao` diz o que são. */
export const temDescricaoPropria = (tipo: TipoDaCobranca | null | undefined): boolean => tipo === 'AVULSA' || tipo === 'RENEGOCIACAO';

/**
 * O selo que marca o TIPO da cobranca ao lado do selo da situação: a de saída ("Saída"), a avulsa ("Avulsa") e a parcela do
 * acordo ("Acordo"), neutros (a cor é da situação, não do tipo). Mensalidade não ganha selo.
 */
export function seloDoTipoDaCobranca(tipo: TipoDaCobranca | null | undefined, contratacaoId?: string | null): SeloFinanceiro | null {
  if (tipo === 'SAIDA') return { tom: 'neutro', rotulo: 'Saída' };
  // Contrato fechado: a entrada, o pagamento do saldo e a parcela são do contrato, não avulsa nem acordo (a descrição já diz o que são).
  if (contratacaoId && (tipo === 'AVULSA' || tipo === 'RENEGOCIACAO')) return null;
  if (tipo === 'RENEGOCIACAO') return { tom: 'neutro', rotulo: 'Acordo' };
  return tipo === 'AVULSA' ? { tom: 'neutro', rotulo: 'Avulsa' } : null;
}

/**
 * A coluna "Plano" da lista do treinador: o nome do plano; na avulsa e na parcela do acordo (sem plano) a descrição
 * ("Camiseta (Parcela 1/3)", "Renegociação (Parcela 1/3)"), ou o nome do tipo se ela não veio. Sem dado, "—".
 */
export function nomeNaListaDaCobranca(c: Pick<CobrancaResponse, 'tipo' | 'planoNome' | 'descricao'>): string {
  if (temDescricaoPropria(c.tipo)) return c.descricao?.trim() || rotuloDoTipoDaCobranca(c.tipo);
  return c.planoNome ?? SEM_DADO;
}

/**
 * Como a cobrança se identifica numa linha, num título ou num rótulo acessível: o mês da competência ("10/2026"); a
 * avulsa, que não tem competência, pela descrição ("Camiseta (Parcela 1/3)") ou "Cobrança avulsa". Nunca "—" só porque a
 * competência é nula.
 */
export function referenciaDaCobranca(c: { competencia: string | null; descricao?: string | null; tipo?: TipoDaCobranca | null }): string {
  if (temDescricaoPropria(c.tipo) || !c.competencia) return c.descricao?.trim() || rotuloDoTipoDaCobranca(c.tipo);
  return rotuloDoMesNumerico(c.competencia);
}

export function seloDaContratacao(situacao: SituacaoDaContratacao): SeloFinanceiro {
  switch (situacao) {
    case 'ATIVA':
      return { tom: 'sucesso', rotulo: 'Ativa' };
    case 'PAUSADA':
      return { tom: 'atencao', rotulo: 'Pausada' };
    case 'ENCERRADA':
      return { tom: 'neutro', rotulo: 'Encerrada' };
    default:
      return { tom: 'neutro', rotulo: SEM_DADO };
  }
}

/** "3 dias de atraso", "1 dia de atraso"; sem dado da API, "—". */
export function atrasoParaTela(dias: number | null | undefined): string {
  if (typeof dias !== 'number' || !Number.isFinite(dias)) return SEM_DADO;
  if (dias <= 0) return SEM_DADO;
  return dias === 1 ? '1 dia de atraso' : `${dias} dias de atraso`;
}

/**
 * Linha curta de uma cobrança nas listas do treinador (celular e ficha): valor e a data que importa para a situação.
 * Em aberto: "vence 05/11" ou "venceu 05/10 · 14 dias de atraso"; com baixa (paga, contestada, estornada): "paga em
 * 04/09 · Pix"; cancelada: "vencia 05/07". Sem o ano quando é o ano corrente. Dado ausente vira "—", nunca zero.
 */
export function resumoDaCobranca(
  c: Pick<CobrancaResponse, 'valorCentavos' | 'situacao' | 'vencida' | 'vencimento' | 'diasDeAtraso' | 'pagoEm' | 'forma'>,
  hoje: string = hojeEmBrasilia(),
): string {
  const valor = centavosParaTela(c.valorCentavos);
  const data = (iso: string | null | undefined) => dataSemAnoCorrente(iso, hoje);
  if (c.situacao === 'ABERTA') {
    if (!c.vencida) return `${valor} · vence ${data(c.vencimento)}`;
    const atraso = atrasoParaTela(c.diasDeAtraso);
    return `${valor} · venceu ${data(c.vencimento)}${atraso === SEM_DADO ? '' : ` · ${atraso}`}`;
  }
  if (temBaixaRegistrada(c)) return `${valor} · paga em ${data(c.pagoEm)}${c.forma ? ` · ${rotuloDaForma(c.forma)}` : ''}`;
  return `${valor} · vencia ${data(c.vencimento)}`;
}

// ---- Filtros da lista de cobranças ----

/**
 * As situações do filtro de cobranças: as gravadas e a derivada "Vencidas" (aberta com vencimento antes de hoje, decidida
 * pela API). A renegociada entra desde 30/11 (a API já a aceita em `situacao=`).
 */
export type SituacaoDoFiltroDeCobrancas = FiltroDeSituacao;
export const FILTROS_DE_SITUACAO: { valor: SituacaoDoFiltroDeCobrancas; rotulo: string }[] = [
  { valor: 'TODAS', rotulo: 'Todas' },
  { valor: 'ABERTA', rotulo: 'Em aberto' },
  { valor: 'VENCIDA', rotulo: 'Vencidas' },
  { valor: 'PAGA', rotulo: 'Pagas' },
  { valor: 'CANCELADA', rotulo: 'Canceladas' },
  { valor: 'ESTORNADA', rotulo: 'Estornadas' },
  { valor: 'CONTESTADA', rotulo: 'Contestadas' },
  { valor: 'RENEGOCIADA', rotulo: 'Renegociadas' },
];

// ---- O que cada botão pode fazer (a API confere de novo) ----

/** Registrar pagamento e cancelar: só cobrança em aberto (as vencidas incluídas). */
export function podeRegistrarPagamento(c: Pick<CobrancaResponse, 'situacao'>): boolean {
  return c.situacao === 'ABERTA';
}

export function podeCancelarCobranca(c: Pick<CobrancaResponse, 'situacao'>): boolean {
  return c.situacao === 'ABERTA';
}

/** Desfazer: só uma baixa manual. Pagamento de provedor não se desfaz por aqui. */
export function podeDesfazerBaixa(c: Pick<CobrancaResponse, 'situacao' | 'provedor'>): boolean {
  return c.situacao === 'PAGA' && c.provedor === 'MANUAL';
}

/**
 * Estorno e contestação só registram o que aconteceu fora do app (na InfinitePay ou no banco), qualquer que seja a forma da
 * baixa. Contestar: só paga. Estornar: paga ou contestada (contestação perdida), e não tem volta. Manter paga: só
 * contestada (contestação ganha). A API confere de novo.
 */
export function podeMarcarContestacao(c: Pick<CobrancaResponse, 'situacao'>): boolean {
  return c.situacao === 'PAGA';
}

export function podeMarcarEstorno(c: Pick<CobrancaResponse, 'situacao'>): boolean {
  return c.situacao === 'PAGA' || c.situacao === 'CONTESTADA';
}

export function podeManterPaga(c: Pick<CobrancaResponse, 'situacao'>): boolean {
  return c.situacao === 'CONTESTADA';
}

/** A baixa (data, forma, quem deu) continua guardada na contestada e na estornada: a ficha da cobrança a mostra. */
export function temBaixaRegistrada(c: Pick<CobrancaResponse, 'situacao'>): boolean {
  return c.situacao === 'PAGA' || c.situacao === 'CONTESTADA' || c.situacao === 'ESTORNADA';
}

// ---- Recebimento online (InfinitePay) ----

export const ROTULO_ONLINE = 'Online';

/** Pago pelo provedor (link de pagamento): provedor preenchido e diferente de `MANUAL`. Sem provedor não conta. */
export function ehPagamentoOnline(c: Pick<CobrancaResponse, 'provedor'>): boolean {
  return !!c.provedor && c.provedor !== 'MANUAL';
}

/**
 * Copiar o link: só de cobrança em aberto, com o recebimento online configurado e que não seja de saída (a de saída não tem
 * link: a API responde 409 `COBRANCA_SEM_LINK`).
 */
export function podeCopiarLink(c: Pick<CobrancaResponse, 'situacao'> & { tipo?: TipoDaCobranca | null }, recebimentoConfigurado: boolean): boolean {
  return c.situacao === 'ABERTA' && c.tipo !== 'SAIDA' && recebimentoConfigurado;
}

export type PlataformaDoApp = 'web' | 'ios' | 'android';

/** `Platform.OS` do React Native → a plataforma da regra. Qualquer coisa que não seja a web conta como celular (loja). */
export function plataformaDoApp(os: string): PlataformaDoApp {
  if (os === 'web') return 'web';
  return os === 'ios' ? 'ios' : 'android';
}

export const TEXTO_COMBINE_COM_O_TREINADOR = 'Seu treinador vai combinar a forma de pagamento com você e registrar quando receber.';

/** As chaves da plataforma que o `GET /eu` traz: liberam o "Pagar" no iOS e no Android. Ausente = desligada. */
export interface ChavesDePagamentoNoCelular {
  pagarNoIos?: boolean | null;
  pagarNoAndroid?: boolean | null;
}

/**
 * O "Pagar" existe nesta plataforma? A web sempre tem. No celular só se a chave da plataforma do aparelho (`pagarNoIos`
 * no iOS, `pagarNoAndroid` no Android) estiver ligada; a do outro sistema não conta. Vale para o aluno e para a Minha
 * conta do treinador.
 */
export function pagarPermitidoNaPlataforma(plataforma: PlataformaDoApp, chaves: ChavesDePagamentoNoCelular): boolean {
  if (plataforma === 'web') return true;
  return (plataforma === 'ios' ? chaves.pagarNoIos : chaves.pagarNoAndroid) === true;
}

/**
 * `automatica`: a Kiwify cobra sozinha (D18): nenhuma ação nem frase de pagamento, só "Cobrança automática pela Kiwify".
 * Só onde o "Pagar" existe (web, ou celular com a chave ligada); no celular com a chave desligada vale `informar` (D16).
 */
export type ComoPagar = 'botao' | 'informar' | 'combinar' | 'automatica';

/** Ação de pagamento que o aluno pode ter numa cobrança em aberto. A `MANUAL` não é ação: só informa. */
export type AcaoDePagamento = 'PAGAR_OVERTRAINING_PAY' | 'PAGAR_INFINITEPAY' | 'PAGAR_LINK_PROPRIO' | 'COPIAR_PIX';

export interface OpcoesDePagamentoDoAluno {
  /** `FinanceiroDoAluno.formasDePagamento`. Ausente = só o que existia antes: InfinitePay (se `pagamentoOnline`) e Manual. */
  formas?: readonly FormaDeRecebimento[];
  /** O plano da cobrança tem `linkDePagamento`. Sem ele o "Pagar" do link próprio não aparece (não há para onde abrir). */
  temLinkProprio?: boolean;
  /** `CobrancaDoAluno.cobrancaAutomatica`: com `KIWIFY` não há ação nenhuma, em plataforma nenhuma (D18); no celular com a chave desligada, nem a frase (D16). */
  cobrancaAutomatica?: CobrancaAutomatica | null;
  /** Overtraining Pay (Asaas) ativo e homologado: ação primária abre o Checkout Transparente no próprio app. */
  overtrainingPayDisponivel?: boolean;
  /** Indica se o aluno/responsável já possui CPF cadastrado para emissão do Pix/Cartão. */
  cpfPagadorCadastrado?: boolean;
}

/**
 * As ações de pagamento de uma cobrança em aberto do aluno (D7 do `docs/planos/financeiro-em-fases.md`). Saída só informa e
 * celular sem a chave da plataforma não tem NENHUMA ação (nem o Pix: ele também pede ao aluno que pague). Fora isso, uma ação por
 * forma ligada: Overtraining Pay (checkout transparente no app), InfinitePay (precisa do `pagamentoOnline`), link próprio (só
 * mensalidade, que tem plano, e só com o link) e Pix. Lista vazia = só informar ou combinar com o treinador.
 */
export function acoesDePagamentoDoAluno(
  plataforma: PlataformaDoApp,
  pagamentoOnline: boolean,
  chaves: ChavesDePagamentoNoCelular,
  tipo: TipoDaCobranca | null | undefined = 'MENSALIDADE',
  opcoes: OpcoesDePagamentoDoAluno = {},
): AcaoDePagamento[] {
  const t = tipo ?? 'MENSALIDADE';
  if (t === 'SAIDA' || opcoes.cobrancaAutomatica === 'KIWIFY' || !pagarPermitidoNaPlataforma(plataforma, chaves)) return [];
  const overtrainingPay = opcoes.overtrainingPayDisponivel === true;
  const formas = opcoes.formas ?? (pagamentoOnline && !overtrainingPay ? ['INFINITEPAY'] : []);
  const acoes: AcaoDePagamento[] = [];
  if (overtrainingPay) acoes.push('PAGAR_OVERTRAINING_PAY');
  if (pagamentoOnline && formas.includes('INFINITEPAY')) acoes.push('PAGAR_INFINITEPAY');
  if (t === 'MENSALIDADE' && opcoes.temLinkProprio === true && formas.includes('LINK_PROPRIO')) acoes.push('PAGAR_LINK_PROPRIO');
  if (formas.includes('PIX')) acoes.push('COPIAR_PIX');
  return acoes;
}

/**
 * "Pagar" (um só) ou, com mais de um "Pagar" ligado, o nome de cada um; "Copiar código Pix". `acoes` são as do cartão inteiro
 * (todas as cobranças em aberto à vista), não só as da cobrança: a mesma ação tem o mesmo nome em todas.
 */
export function rotuloDaAcaoDePagamento(acao: AcaoDePagamento, acoes: readonly AcaoDePagamento[]): string {
  if (acao === 'COPIAR_PIX') return 'Copiar código Pix';
  const acoesDePagar = acoes.filter((a) => a !== 'COPIAR_PIX');
  if (acao === 'PAGAR_OVERTRAINING_PAY') {
    return acoesDePagar.length > 1 ? 'Pagar no app' : 'Pagar agora';
  }
  if (acoesDePagar.length <= 1) return 'Pagar';
  return acao === 'PAGAR_INFINITEPAY' ? 'Pagar pela InfinitePay' : 'Pagar pelo link do treinador';
}

/**
 * Como o aluno vê uma cobrança em aberto. `informar`: celular sem a chave da plataforma ou cobrança de saída, só informação
 * (nada de botão, link, Pix nem frase mandando pagar). Com o "Pagar" permitido, `botao` quando há alguma ação de pagamento
 * (`acoesDePagamentoDoAluno`) e `combinar` quando só resta o Manual (o treinador combina a forma e registra à mão). A
 * plataforma vem do componente (`Platform.OS`). Sem `opcoes.formas`, vale o de antes: o botão é a InfinitePay.
 */
export function comoPagar(
  plataforma: PlataformaDoApp,
  pagamentoOnline: boolean,
  chaves: ChavesDePagamentoNoCelular,
  tipo: TipoDaCobranca | null | undefined = 'MENSALIDADE',
  opcoes: OpcoesDePagamentoDoAluno = {},
): ComoPagar {
  const pagarPermitido = pagarPermitidoNaPlataforma(plataforma, chaves);
  // D16 (18/11): celular com a chave desligada só informa a cobrança, sem citar Kiwify nem forma de pagamento.
  if (opcoes.cobrancaAutomatica === 'KIWIFY' && pagarPermitido) return 'automatica';
  if (tipo === 'SAIDA' || !pagarPermitido) return 'informar';
  return acoesDePagamentoDoAluno(plataforma, pagamentoOnline, chaves, tipo, opcoes).length > 0 ? 'botao' : 'combinar';
}

/** O texto da seção "Em aberto" para cada modo; `botao` e `informar` não têm texto (o botão fala por si; informar só informa). */
export function textoDeComoPagar(modo: ComoPagar): string | null {
  return modo === 'combinar' ? TEXTO_COMBINE_COM_O_TREINADOR : null;
}

/**
 * O texto da seção "Em aberto" do aluno: o do modo geral e, quando o "Pagar" existe nesta plataforma (`modo` diferente de
 * `informar`), também quando alguma aberta não tem "Pagar" (a de saída, que só informa: o aluno combina com o treinador).
 * No celular sem a chave da plataforma (`modo` `informar`) nunca há frase de pagamento: lá o app só informa.
 */
export function textoDasAbertasDoAluno(modo: ComoPagar, modosDasAbertas: readonly ComoPagar[]): string | null {
  if (modo === 'informar') return null;
  // A da Kiwify não é "combinar": ela se paga sozinha (D18) e não pede frase nenhuma; só ela em aberto, nenhuma frase.
  const outras = modosDasAbertas.filter((m) => m !== 'automatica');
  if (modosDasAbertas.length > 0 && outras.length === 0) return null;
  return outras.some((m) => m !== 'botao') ? TEXTO_COMBINE_COM_O_TREINADOR : textoDeComoPagar(modo);
}

/**
 * Linha de informação de uma cobrança no celular sem o "Pagar" (`informar`), com a vencida decidida pela API: aberta no
 * prazo = "Mensalidade de R$ 150,00, vence em 05/11" (a de saída: "Cobrança de saída de R$ 150,00, vence em 05/11"); aberta vencida = "Em aberto desde 05/10" (data do vencimento);
 * paga = "Paga em 19/10" (data da baixa). Qualquer outra situação (ou paga sem data) fica sem linha: só o selo.
 */
export function informacaoDaCobranca(
  c: Pick<CobrancaDoAluno, 'situacao' | 'vencida' | 'vencimento' | 'valorCentavos' | 'pagoEm' | 'descricao' | 'doContrato'> & { tipo?: TipoDaCobranca | null },
): string | null {
  if (c.situacao === 'PAGA') {
    const quando = c.pagoEm ? dataCurta(c.pagoEm) : '';
    return quando ? `Paga em ${quando}` : null;
  }
  if (c.situacao !== 'ABERTA') return null;
  const vence = dataCurta(c.vencimento);
  if (!vence) return null;
  const nome = c.doContrato ? (c.descricao?.trim() || rotuloDoTipoDaCobranca(c.tipo)) : rotuloDoTipoDaCobranca(c.tipo);
  return c.vencida ? `Em aberto desde ${vence}` : `${nome} de ${centavosParaTela(c.valorCentavos)}, vence em ${vence}`;
}

/** O selo do tipo no "Meu plano": a cobrança do contrato fechado não ganha "Avulsa" nem "Acordo" (a descrição já diz o que é). */
export const seloDoTipoNoMeuPlano = (c: Pick<CobrancaDoAluno, 'tipo' | 'doContrato'>) => (c.doContrato ? null : seloDoTipoDaCobranca(c.tipo));

/** Valor e periodicidade do plano no "Meu plano": no contrato fechado o valor é o total e não há periodicidade. */
export function camposDoMeuPlano(p: Pick<PlanoDoAluno, 'valorCentavos' | 'periodicidade' | 'contratoFechado'>): { rotuloDoValor: string; periodicidade: string | null } {
  return p.contratoFechado
    ? { rotuloDoValor: 'Valor do contrato', periodicidade: null }
    : { rotuloDoValor: 'Valor', periodicidade: rotuloDaPeriodicidade(p.periodicidade) };
}

export const TEXTO_RECEBIMENTO_ONLINE =
  'O aluno paga por Pix ou cartão por um link da InfinitePay e o dinheiro cai direto na sua conta InfinitePay. O app não recebe nem guarda dinheiro.';
export const TEXTO_SEM_CONFIGURAR_O_RECEBIMENTO = 'Configure o recebimento online para copiar o link de pagamento.';
/** Um caso por item (`ui/ListaComIcones`, fora do campo); a ajuda do campo da chave é a frase juntada. */
export const ITENS_DA_CHAVE_DO_RECEBIMENTO = [
  'Sem a chave: link reutilizável e sem vencimento',
  'Com a chave: um pagamento por link, vale 30 dias',
] as const;
/** Uma regra por item na folha do pagamento; a descrição do cartão "Pagamentos para conferir" é a frase juntada. */
export const ITENS_NADA_E_BAIXADO = [
  'Nada é baixado nem desfeito sozinho.',
  'Se o pagamento for válido, registre-o na cobrança.',
  'Se houve estorno, ajuste a cobrança à mão.',
] as const;
export const TEXTO_NADA_E_BAIXADO = ITENS_NADA_E_BAIXADO.join(' ');

const MOTIVOS_DA_CONFERENCIA: Record<MotivoDaConferencia, string> = {
  COBRANCA_CANCELADA: 'Cobrança já cancelada',
  COBRANCA_JA_PAGA: 'Já estava paga (pagamento em dobro?)',
  VALOR_DIFERENTE: 'Valor diferente do combinado',
  LINK_DIFERENTE: 'Link diferente do da cobrança',
  FORMA_DESCONHECIDA: 'Forma de pagamento desconhecida',
  COBRANCA_NAO_ENCONTRADA: 'Cobrança não encontrada',
  CONSULTA_FALHOU: 'Não foi possível confirmar com a InfinitePay',
  PAGO_SEM_AVISO: 'Pagamento sem o aviso automático da InfinitePay. Confira na sua conta se é desta cobrança antes de registrar.',
  ESTORNO_INFORMADO: 'A InfinitePay informou estorno deste pagamento. Confira na sua conta e, se for o caso, ajuste a cobrança à mão.',
  ...MOTIVOS_DA_KIWIFY,
};

/** O texto do motivo; o mesmo motivo pode citar o provedor (a falha de consulta da Kiwify não fala da InfinitePay). */
export function rotuloDoMotivoDaConferencia(m: MotivoDaConferencia | null | undefined, provedor?: ProvedorDaConferencia | null): string {
  return (m && (motivoComProvedor(m, provedor) ?? MOTIVOS_DA_CONFERENCIA[m])) || 'Conferir manualmente';
}

/** O motivo como a lista mostra: sem o valor pago não há o que comparar, então o texto diz que ele não veio. */
export function motivoDaConferencia(c: Pick<ConferenciaDePagamento, 'motivo' | 'provedor' | 'valorPagoCentavos'>): string {
  return c.motivo === 'VALOR_DIFERENTE' && c.valorPagoCentavos == null
    ? 'O valor pago não foi informado. Confira na sua conta.'
    : rotuloDoMotivoDaConferencia(c.motivo, c.provedor);
}

/** Limites da InfiniteTag e da API Key (a API confere de novo). */
export const TAG_MINIMO = 3;
export const TAG_MAXIMO = 40;
export const CHAVE_MINIMO = 10;
export const CHAVE_MAXIMO = 200;

/** Sem espaços nas pontas nem o cifrão do começo, em minúscula: como a API guarda e como a tela mostra. */
export function normalizarInfiniteTag(texto: string | null | undefined): string {
  let tag = (texto ?? '').trim();
  if (tag.startsWith('$')) tag = tag.slice(1).trim();
  return tag.toLowerCase();
}

export interface ErrosDoRecebimentoOnline {
  infiniteTag: string | null;
  apiKey: string | null;
}

/**
 * InfiniteTag de 3 a 40 caracteres entre letras minúsculas, números, ponto, hífen e sublinhado (depois de tirar o `$` e
 * os espaços das pontas). A chave é opcional: em branco vale "não mudar"; preenchida, de 10 a 200 caracteres sem espaço.
 * As mensagens nunca repetem o que foi digitado.
 */
export function validarRecebimentoOnline(dados: { infiniteTag: string; apiKey?: string | null }): ErrosDoRecebimentoOnline {
  const tag = normalizarInfiniteTag(dados.infiniteTag);
  let erroDaTag: string | null = null;
  if (!tag) erroDaTag = 'Informe a sua InfiniteTag.';
  else if (!/^[a-z0-9_.-]+$/.test(tag) || tag.length < TAG_MINIMO || tag.length > TAG_MAXIMO) {
    erroDaTag = `Use a InfiniteTag sem o cifrão: de ${TAG_MINIMO} a ${TAG_MAXIMO} letras, números, ponto, hífen ou sublinhado.`;
  }
  const chave = (dados.apiKey ?? '').trim();
  let erroDaChave: string | null = null;
  if (chave && (/[\s\x00-\x1f\x7f]/.test(chave) || chave.length < CHAVE_MINIMO || chave.length > CHAVE_MAXIMO)) {
    erroDaChave = `A chave precisa ter de ${CHAVE_MINIMO} a ${CHAVE_MAXIMO} caracteres, sem espaços.`;
  }
  return { infiniteTag: erroDaTag, apiKey: erroDaChave };
}

// ---- Juros do parcelamento ----

export const TITULO_JUROS_DO_PARCELAMENTO = 'Quem paga os juros do parcelamento';
/** Uma opção do "Parcelamento no cartão" por item (`ui/ListaComIcones`). */
export const TEXTO_JUROS_DO_PARCELAMENTO = [
  'Aluno: ele paga os juros quando parcela no cartão.',
  'Você: você absorve os juros do parcelamento.',
] as const;
export const MOTIVO_JUROS_SEM_CHAVE = 'Precisa da chave de API para valer.';

export const OPCOES_DE_JUROS: readonly { valor: JurosDoParcelamento; rotulo: string }[] = [
  { valor: 'ALUNO', rotulo: 'Aluno' },
  { valor: 'TREINADOR', rotulo: 'Você' },
];

/** Para quem só lê (sem permissão de alterar): a frase fala do treinador, não de "você". */
export function rotuloDosJurosParaLeitura(juros: JurosDoParcelamento | null | undefined): string {
  if (juros === 'TREINADOR') return 'O treinador absorve os juros';
  return juros === 'ALUNO' ? 'O aluno paga os juros' : SEM_DADO;
}

/**
 * Há chave de API valendo? A já configurada, ou uma digitada agora que passa na validação (assim dá para criar tag,
 * chave e "Você" no mesmo salvar). Sem chave a opção "Você" fica desabilitada e a escolha volta para Aluno.
 */
export function temChaveParaJuros(apiKeyConfigurada: boolean, chaveDigitada: string | null | undefined): boolean {
  if (apiKeyConfigurada) return true;
  const chave = (chaveDigitada ?? '').trim();
  return chave !== '' && validarRecebimentoOnline({ infiniteTag: 'valida', apiKey: chave }).apiKey === null;
}

/** A escolha que vale: "Você" só com chave; sem ela, Aluno. */
export function jurosQueValem(escolha: JurosDoParcelamento | null | undefined, temChave: boolean): JurosDoParcelamento {
  return escolha === 'TREINADOR' && temChave ? 'TREINADOR' : 'ALUNO';
}

/** A API confere de novo (422 `RECEBIMENTO_ONLINE_INVALIDO` no campo `jurosDoParcelamento`). */
export function validarJurosDoParcelamento(juros: JurosDoParcelamento, temChave: boolean): string | null {
  return juros === 'TREINADOR' && !temChave ? MOTIVO_JUROS_SEM_CHAVE : null;
}

// ---- Retorno do navegador depois do pagamento ----

/** Texto simples (UUID, NSU, slug, forma de captura): letras, números, hífen, sublinhado e ponto, de 1 a 100 caracteres. */
const TEXTO_SIMPLES = /^[A-Za-z0-9._-]{1,100}$/;

function umTexto(valor: string | string[] | undefined): string | null {
  const texto = Array.isArray(valor) ? (valor.length === 1 ? valor[0] : undefined) : valor;
  return typeof texto === 'string' && TEXTO_SIMPLES.test(texto) ? texto : null;
}

/**
 * A InfinitePay volta ao app em `/aluno/conta` com `order_nsu`, `transaction_nsu`, `slug`, `capture_method` (e
 * `receipt_url`, que não usamos) na query. `presente`: algum desses parâmetros veio (a tela limpa o endereço); `retorno`:
 * os dois NSU são válidos (só então a API é chamada). `slug` e `capture_method` inválidos são descartados; o resto da
 * query, ignorado.
 */
export function lerRetornoDoPagamento(
  params: Record<string, string | string[] | undefined>,
): { presente: boolean; retorno: RetornoDoPagamento | null } {
  const presente = ['order_nsu', 'transaction_nsu', 'slug', 'capture_method', 'receipt_url'].some((c) => params[c] !== undefined);
  const orderNsu = umTexto(params.order_nsu);
  const transactionNsu = umTexto(params.transaction_nsu);
  if (!orderNsu || !transactionNsu) return { presente, retorno: null };
  const retorno: RetornoDoPagamento = { orderNsu, transactionNsu };
  const slug = umTexto(params.slug);
  if (slug) retorno.slug = slug;
  const captureMethod = umTexto(params.capture_method);
  if (captureMethod) retorno.captureMethod = captureMethod;
  return { presente, retorno };
}

export const AVISO_RETORNO_DO_PAGAMENTO = 'Recebemos o retorno do pagamento. A confirmação pode levar alguns instantes.';
export const AVISO_RETORNO_SEM_CONFIRMAR = 'Não foi possível conferir o retorno agora. Se você pagou, a confirmação pode levar alguns instantes.';

/**
 * Aviso do painel de Pausar e de Encerrar: as cobranças abertas (as vencidas incluídas) continuam valendo. `null` quando
 * não há nenhuma (o painel não mostra linha vazia).
 */
export function textoDeAbertasQueContinuam(n: number): string | null {
  if (!Number.isFinite(n) || n <= 0) return null;
  if (n === 1) return 'Há 1 cobrança aberta; ela continua valendo. Cancele-a se precisar.';
  return `Há ${n} cobranças abertas; elas continuam valendo. Cancele uma a uma se precisar.`;
}

/** Cobranças em situação ABERTA de uma contratação (`vencida` é só um sinal de uma ABERTA, então entra). */
export function abertasDaContratacao(
  cobrancas: readonly Pick<CobrancaResponse, 'contratacaoId' | 'situacao'>[] | null | undefined,
  contratacaoId: string,
): number {
  return (cobrancas ?? []).filter((c) => c.contratacaoId === contratacaoId && c.situacao === 'ABERTA').length;
}

// ---- Período do painel ----

export type AtalhoDePeriodo = '3m' | '6m' | '12m' | 'ano';

export const ATALHOS_DE_PERIODO: { valor: AtalhoDePeriodo; rotulo: string }[] = [
  { valor: '3m', rotulo: '3 meses' },
  { valor: '6m', rotulo: '6 meses' },
  { valor: '12m', rotulo: '12 meses' },
  { valor: 'ano', rotulo: 'Este ano' },
];

/**
 * `de` = primeiro dia do mês inicial; `ate` = último dia do mês final. Os atalhos de meses terminam no mês corrente;
 * "Este ano" vai de 1º de janeiro a 31 de dezembro (os meses futuros trazem o previsto).
 */
export function periodoDoPainel(atalho: AtalhoDePeriodo, hoje: string): { de: string; ate: string } {
  const [ano, mes] = hoje.split('-').map(Number);
  if (atalho === 'ano') return { de: `${ano}-01-01`, ate: `${ano}-12-31` };
  const meses = atalho === '3m' ? 3 : atalho === '6m' ? 6 : 12;
  const inicio = new Date(Date.UTC(ano, mes - 1 - (meses - 1), 1));
  const ia = inicio.getUTCFullYear();
  const im = inicio.getUTCMonth() + 1;
  return {
    de: `${ia}-${doisDigitos(im)}-01`,
    ate: `${ano}-${doisDigitos(mes)}-${doisDigitos(ultimoDiaDoMes(ano, mes))}`,
  };
}

/** O mês de `hoje`, do dia 1 ao último dia (resultado do mês corrente). */
export function periodoDoMes(hoje: string): { de: string; ate: string } {
  const [ano, mes] = hoje.split('-').map(Number);
  return { de: `${ano}-${doisDigitos(mes)}-01`, ate: `${ano}-${doisDigitos(mes)}-${doisDigitos(ultimoDiaDoMes(ano, mes))}` };
}

// ---- Contas do painel ----

/** `12.5` → `12,5%`; nulo → "—" (nada venceu no período). */
export function percentualParaTela(p: number | null | undefined): string {
  if (typeof p !== 'number' || !Number.isFinite(p)) return SEM_DADO;
  const texto = Number.isInteger(p) ? String(p) : p.toFixed(1).replace('.', ',');
  return `${texto}%`;
}

/** Valor e quantidade: `R$ 300,00 (2 cobranças)`; sem valor (nulo), "—". */
export function valorEQuantidadeParaTela(v: ValorEQuantidade | null | undefined): string {
  if (!v || v.valorCentavos === null || v.valorCentavos === undefined) return SEM_DADO;
  const n = v.cobrancas;
  const quantidade = n === 1 ? '1 cobrança' : `${n} cobranças`;
  return `${centavosParaTela(v.valorCentavos)} (${quantidade})`;
}

export interface CartaoDoPainel {
  chave: string;
  titulo: string;
  valor: string;
  /** Linha pequena sob o valor. */
  detalhe?: string;
  /** Cor do número (D6 de `docs/planos/cores-de-destaque.md`), decidida pelo valor cru: zero e "—" sem cor (D5). */
  enfase: EnfaseDoNumero;
  /** Por que não há número (só com `enfase: 'indisponivel'`, D14). */
  motivo?: string;
}

/** Valor médio sem ninguém que pagou: a média não tem base (não é zero). */
export const MOTIVO_SEM_PAGANTES = 'Sem pagamentos no período';

/** Nota do cartão "Vencidas": ele não segue o período (o mesmo número do Início, D1 de `docs/planos/inadimplencia.md`). */
export const NOTA_VENCIDAS_DE_QUALQUER_DATA = 'de qualquer data';

/**
 * Os seis cartões, na ordem da tela. Cor só de situação (25/11, sem azul nem roxo no Financeiro): recebido verde, a receber
 * âmbar, vencidas vermelho. "Vencidas" são TODAS as vencidas, sem recorte de período (o mesmo número do Início); o recorte
 * do período ("Venceu neste período") fica com a inadimplência (`venceuNoPeriodoParaTela`). Recorrente, pagantes e valor médio ficam neutros: projeção, contagem e média não são situação (a
 * média é medida calculada: zero com base válida não é apagado, `enfaseDaMedida`).
 * Zero da API (consulta válida e vazia) aparece como R$ 0,00; nulo é sem dado e aparece "—". O valor médio, sem pagante,
 * fica indisponível.
 */
export function cartoesDoPainel(c: CartoesDoPainel): CartaoDoPainel[] {
  const recebido = c.recebidoCentavos;
  const aReceber = c.aReceberCentavos;
  const vencidas = c.vencidas?.valorCentavos;
  const recorrente = c.receitaRecorrenteMensalCentavos;
  const pagantes = c.alunosPagantes;
  return [
    { chave: 'recebido', titulo: 'Recebido no período', valor: centavosParaTela(recebido), enfase: enfaseDoNumero('verde', recebido) },
    {
      chave: 'aReceber',
      titulo: 'A receber',
      valor: centavosParaTela(aReceber),
      enfase: enfaseDoNumero('ambar', aReceber),
      detalhe: NOTA_CONSIDERA_GERADAS,
    },
    {
      chave: 'vencidas',
      titulo: 'Vencidas',
      valor: centavosParaTela(vencidas),
      enfase: enfaseDoNumero('vermelho', vencidas),
      detalhe: c.vencidas?.cobrancas
        ? `${contagemParaTela(c.vencidas.cobrancas)} ${c.vencidas.cobrancas === 1 ? 'cobrança' : 'cobranças'} · ${NOTA_VENCIDAS_DE_QUALQUER_DATA}`
        : NOTA_VENCIDAS_DE_QUALQUER_DATA,
    },
    {
      chave: 'recorrente',
      titulo: 'Receita recorrente mensal',
      valor: centavosParaTela(recorrente),
      enfase: enfaseDoNumero(null, recorrente),
    },
    { chave: 'pagantes', titulo: 'Alunos pagantes', valor: contagemParaTela(pagantes), enfase: enfaseDoNumero(null, pagantes) },
    {
      chave: 'medio',
      titulo: 'Valor médio por aluno',
      valor: centavosParaTela(c.valorMedioPorAlunoCentavos),
      enfase: enfaseDaMedida(null, c.valorMedioPorAlunoCentavos),
      motivo: MOTIVO_SEM_PAGANTES,
    },
  ];
}

/**
 * Linha de inadimplência: `12,5% · R$ 300,00 de R$ 2.400,00` ao lado do título e, na descrição, só o que a base quer
 * dizer (`Em aberto do total que já venceu · considera...`): a base aparece uma vez só (Gustavo, 03/11).
 */
export function inadimplenciaParaTela(i: Painel['inadimplencia'] | null | undefined): {
  percentual: string;
  /** N26: o percentual nunca sozinho; a base (o vencido de quanto foi cobrado) vai ao lado. Sem dado, "—". */
  comBase: string;
  detalhe: string;
} {
  if (!i) return { percentual: SEM_DADO, comBase: SEM_DADO, detalhe: NOTA_CONSIDERA_GERADAS };
  const percentual = percentualParaTela(i.percentual);
  if (i.percentual === null || i.vencidoCentavos === null || i.cobradoCentavos === null) {
    return { percentual, comBase: SEM_DADO, detalhe: `Nada venceu no período · ${NOTA_CONSIDERA_GERADAS}` };
  }
  return {
    percentual,
    comBase: `${percentual} · ${centavosParaTela(i.vencidoCentavos)} de ${centavosParaTela(i.cobradoCentavos)}`,
    detalhe: `Em aberto do total que já venceu · ${NOTA_CONSIDERA_GERADAS}`,
  };
}

/**
 * Quantas cobranças entram no vencido do período (`cartoes.venceuNoPeriodo`, as mesmas do vencido da inadimplência): `0` só
 * quando a API mandou o número e a quantidade 0; sem ele (ou sem número) é `null`, nunca zero.
 */
export function vencidasDoPeriodo(venceuNoPeriodo: Partial<ValorEQuantidade> | null | undefined): number | null {
  return typeof venceuNoPeriodo?.cobrancas === 'number' && Number.isFinite(venceuNoPeriodo.cobrancas) ? venceuNoPeriodo.cobrancas : null;
}

/** Nota sob o "Venceu neste período", uma regra por item: a diferença para o cartão "Vencidas" (D1 de `docs/planos/inadimplencia.md`). */
export const NOTA_VENCEU_NO_PERIODO = [
  'Só as vencidas com vencimento dentro do período.',
  'O cartão Vencidas soma todas, de qualquer data.',
] as const;

/**
 * Ao lado do percentual da inadimplência: "Venceu neste período: R$ 300,00 de R$ 2.400,00 · 2 cobranças" (o vencido em
 * aberto do período, do total cobrado nele, e quantas cobranças). Sem base (nada venceu no período), `null`: o percentual
 * já mostra "—".
 */
export function venceuNoPeriodoParaTela(
  i: Painel['inadimplencia'] | null | undefined,
  venceuNoPeriodo: Partial<ValorEQuantidade> | null | undefined,
): string | null {
  if (!i || i.percentual === null || i.vencidoCentavos === null || i.cobradoCentavos === null) return null;
  const n = vencidasDoPeriodo(venceuNoPeriodo);
  const quantas = n !== null && n > 0 ? ` · ${contagemParaTela(n)} ${n === 1 ? 'cobrança' : 'cobranças'}` : '';
  return `Venceu neste período: ${centavosParaTela(i.vencidoCentavos)} de ${centavosParaTela(i.cobradoCentavos)}${quantas}`;
}

/** Líquido: só o que o provedor informou, dizendo quantas cobranças ficaram de fora; nunca um desconto inventado. */
export function liquidoParaTela(l: Liquido | null | undefined): { valor: string; detalhe: string } {
  // `disponivel` é sempre falso (app antigo); o que vale é haver líquido informado.
  if (!l || l.liquidoCentavos == null) {
    const bruto = l && l.brutoCentavos !== null && l.brutoCentavos !== undefined ? ` Bruto: ${centavosParaTela(l.brutoCentavos)}.` : '';
    return {
      valor: TEXTO_LIQUIDO_INDISPONIVEL,
      detalhe: `${l?.motivo ?? AVISO_LIQUIDO}${bruto}`,
    };
  }
  const n = l.cobrancasSemLiquido;
  const fora = n > 0 ? `${contagemParaTela(n)} ${n === 1 ? 'cobrança' : 'cobranças'} sem líquido informado.` : '';
  return { valor: centavosParaTela(l.liquidoCentavos), detalhe: [fora, l.motivo].filter(Boolean).join(' ') };
}

export interface ResultadoDoMesNaTela {
  rotulo: string;
  mes: string;
  recebido: string;
  /** N5: diz que o cartão é sempre o mês de hoje e não acompanha o período escolhido na Visão geral. */
  descricao: string;
  entradas: string;
  saidas: string;
  resultado: string;
  /** Os mesmos números crus, para a cor (`enfaseDoNumero`); nulo é sem dado, zero é zero. */
  centavos: { recebido: number | null | undefined; entradas: number | null | undefined; saidas: number | null | undefined; resultado: number | null | undefined };
}

export const MOTIVO_RESULTADO_COM_MEUS = 'Os lançamentos avulsos não entram no filtro "Meus".';
export const MOTIVO_RESULTADO_SEM_DADOS = 'Entradas ou saídas do mês não estão disponíveis.';

/**
 * Por que o resultado do mês veio nulo (a API o devolve nulo quando entradas ou saídas não estão disponíveis, como no filtro
 * "Meus"; mês sem lançamento é zero, não nulo; nulo nunca é zero nem entra em soma). Só vale chamar com o resultado nulo.
 * Sem motivo conhecido (as duas parcelas vieram) devolve `null`: a tela fica no "—" padrão, sem inventar causa.
 */
export function motivoDoResultadoNulo(o: { somenteMeus?: boolean; entradas?: number | null; saidas?: number | null }): string | null {
  if (o.somenteMeus) return MOTIVO_RESULTADO_COM_MEUS;
  if (typeof o.entradas !== 'number' || typeof o.saidas !== 'number') return MOTIVO_RESULTADO_SEM_DADOS;
  return null;
}

/** Nulo da API é sem dado ("—"); zero (consulta válida e vazia) é R$ 0,00. O app não converte um no outro. */
export function resultadoDoMesParaTela(r: Painel['resultadoDoMes'] | null | undefined): ResultadoDoMesNaTela {
  const recebido = r ? r.recebidoCentavos : null;
  return {
    rotulo: ROTULO_RESULTADO_DO_MES,
    mes: rotuloDoMesNumerico(r?.mes),
    descricao: `Mês de ${rotuloDoMesNumerico(r?.mes)} · sempre o mês de hoje, não muda com o período escolhido`,
    recebido: centavosParaTela(recebido),
    entradas: centavosParaTela(r?.entradasAvulsasCentavos),
    saidas: centavosParaTela(r?.saidasAvulsasCentavos),
    resultado: centavosParaTela(r?.resultadoCentavos),
    centavos: { recebido, entradas: r?.entradasAvulsasCentavos, saidas: r?.saidasAvulsasCentavos, resultado: r?.resultadoCentavos },
  };
}

// ---- Gráfico mês a mês ----

export interface BarraDoMes {
  rotulo: string;
  realizado: number | null;
  previsto: number | null;
}

/** Série do painel em barras: realizado (recebido) e previsto. Valor ausente continua `null` (sem barra, "—" na tabela). */
export function serieDoGrafico(serie: readonly MesDoPainel[] | null | undefined): BarraDoMes[] {
  return (serie ?? []).map((m) => ({
    rotulo: m.parcial ? `${rotuloDoMesNumerico(m.mes)} (${MARCA_PARCIAL})` : rotuloDoMesNumerico(m.mes),
    realizado: typeof m.recebidoCentavos === 'number' ? m.recebidoCentavos : null,
    previsto: typeof m.previstoCentavos === 'number' ? m.previstoCentavos : null,
  }));
}

/** Maior valor da série (para a escala do gráfico); 0 quando não há nenhum dado. */
export function maiorValorDoGrafico(barras: readonly BarraDoMes[]): number {
  let max = 0;
  for (const b of barras) {
    if (b.realizado !== null && b.realizado > max) max = b.realizado;
    if (b.previsto !== null && b.previsto > max) max = b.previsto;
  }
  return max;
}

/** A série tem algum valor para desenhar? */
export function graficoTemDados(barras: readonly BarraDoMes[]): boolean {
  return barras.some((b) => b.realizado !== null || b.previsto !== null);
}

/** Uma frase por mês, para leitor de tela e para quem prefere texto. */
export function descricaoDoGrafico(barras: readonly BarraDoMes[]): string {
  if (!graficoTemDados(barras)) return 'Sem valores recebidos ou previstos no período.';
  return barras
    .map((b) => {
      const partes = [`recebido ${centavosParaTela(b.realizado)}`];
      if (b.previsto !== null) partes.push(`previsto ${centavosParaTela(b.previsto)}`);
      return `${b.rotulo}: ${partes.join(', ')}`;
    })
    .join('. ');
}

/** Rótulo curto do eixo, a partir de reais (não centavos): 500 → `R$ 500`; 1.200 → `R$ 1,2 mil`; 2.500.000 → `R$ 2,5 mi`. */
export function reaisCompactos(reais: number): string {
  const abs = Math.abs(reais);
  const sinal = reais < 0 ? '-' : '';
  const curto = (v: number) => (Math.round(v * 10) / 10).toString().replace('.', ',');
  if (abs >= 1_000_000) return `${sinal}${REAIS}${curto(abs / 1_000_000)} mi`;
  if (abs >= 1000) return `${sinal}${REAIS}${curto(abs / 1000)} mil`;
  return `${sinal}${REAIS}${curto(abs)}`;
}

/** Linhas da tabela alternativa ao gráfico (celular ou gráficos desligados). */
export function linhasDaTabelaDoGrafico(barras: readonly BarraDoMes[]): {
  rotulo: string;
  realizado: string;
  previsto: string;
}[] {
  return barras.map((b) => ({
    rotulo: b.rotulo,
    realizado: centavosParaTela(b.realizado),
    previsto: centavosParaTela(b.previsto),
  }));
}

// ---- Validações dos formulários (a API confere de novo) ----

export const LIMITES = {
  nomeDoPlano: 80,
  observacao: 300,
  motivo: 300,
  motivoDoValor: 200,
  descricaoDoLancamento: 120,
  categoria: 60,
} as const;

/** Mesmo teto da API: R$ 10 milhões em centavos. */
export const VALOR_MAXIMO_CENTAVOS = 1_000_000_000;

export function validarValor(centavos: number | null): string | null {
  if (centavos === null) return 'Informe um valor maior que zero, por exemplo 150,00.';
  if (centavos > VALOR_MAXIMO_CENTAVOS) return 'Esse valor passa do máximo permitido (R$ 10.000.000,00).';
  return null;
}

/** Baixa manual: data obrigatória e nunca no futuro (Brasília). A forma vem de uma lista fixa. */
export function validarBaixa(dados: { data: string | null | undefined; forma: string | null }, hoje: string): string | null {
  if (!dados.data) return 'Informe a data do pagamento.';
  if (dados.data > hoje) return 'A data do pagamento não pode ser no futuro.';
  if (!dados.forma || !FORMAS_MANUAIS.some((f) => f.valor === dados.forma)) return 'Escolha a forma de pagamento.';
  return null;
}

export function validarPlano(dados: { nome: string; valorCentavos: number | null }): string | null {
  const nome = dados.nome.trim();
  if (!nome) return 'Informe o nome do plano.';
  if (nome.length > LIMITES.nomeDoPlano) return `O nome pode ter até ${LIMITES.nomeDoPlano} caracteres.`;
  return validarValor(dados.valorCentavos);
}

/**
 * Valor diferente do plano exige o motivo. Valor igual (ou em branco) usa o do plano. Sem o valor do plano à mão (plano
 * arquivado, ao alterar), a API decide.
 */
export function validarContratacao(dados: {
  planoId: string | null;
  valorCentavos: number | null;
  valorDoPlanoCentavos: number | null;
  motivoValor: string;
  inicio: string | null | undefined;
  diaVencimento: number | null | undefined;
}): string | null {
  if (!dados.planoId) return 'Escolha o plano.';
  if (!dados.inicio) return 'Informe a data de início.';
  const dia = dados.diaVencimento;
  if (typeof dia !== 'number' || !Number.isInteger(dia) || dia < 1 || dia > 31) return 'O dia de vencimento vai de 1 a 31.';
  if (dados.valorCentavos !== null) {
    const erro = validarValor(dados.valorCentavos);
    if (erro) return erro;
    if (dados.valorDoPlanoCentavos !== null && dados.valorCentavos !== dados.valorDoPlanoCentavos && !dados.motivoValor.trim()) {
      return 'Explique por que o valor é diferente do plano.';
    }
  }
  if (dados.motivoValor.length > LIMITES.motivoDoValor) return `O motivo pode ter até ${LIMITES.motivoDoValor} caracteres.`;
  return null;
}

export function validarLancamento(dados: {
  data: string | null | undefined;
  descricao: string;
  valorCentavos: number | null;
  categoria: string;
}): string | null {
  if (!dados.data) return 'Informe a data do lançamento.';
  const descricao = dados.descricao.trim();
  if (!descricao) return 'Descreva o lançamento.';
  if (descricao.length > LIMITES.descricaoDoLancamento) return `A descrição pode ter até ${LIMITES.descricaoDoLancamento} caracteres.`;
  if (dados.categoria.trim().length > LIMITES.categoria) return `A categoria pode ter até ${LIMITES.categoria} caracteres.`;
  return validarValor(dados.valorCentavos);
}

// ---- Aluno ----

/** Dias de antecedência a partir dos quais uma cobrança em aberto vira pendência no Início do aluno. */
export const DIAS_DE_AVISO_DO_PAGAMENTO = 3;

/**
 * Cobrança que merece aviso ao aluno: vencida (decidido pela API) ou que vence em até 3 dias. Cobrança só vence
 * "em breve" se ainda está aberta; paga ou cancelada nunca aparece.
 */
export function pagamentoPendente(abertas: readonly CobrancaDoAluno[] | null | undefined, hoje: string): CobrancaDoAluno[] {
  // A cobrada pela Kiwify não é pendência do aluno (D18): ela se paga sozinha e ele não tem por onde pagar no app.
  return (abertas ?? []).filter(
    (c) => c.situacao === 'ABERTA' && !ehCobradaPelaKiwify(c) && (c.vencida || diasEntre(hoje, c.vencimento) <= DIAS_DE_AVISO_DO_PAGAMENTO),
  );
}

// ---- Exportação ----

/** `financeiro-2026-01-a-2026-06.csv`: o nome é montado aqui porque a requisição não expõe o cabeçalho da resposta. */
export function nomeDoCsv(de: string, ate: string): string {
  return `financeiro-${de}-a-${ate}.csv`;
}

// ---- Identificação na lista de cobranças ----

/** Os 8 últimos caracteres do id, em maiúsculas (`003F9A2C`): curto para conferir na tabela; a folha mostra o id inteiro. */
export function idCurtoDaCobranca(id: string): string {
  return id.replace(/-/g, '').slice(-8).toUpperCase();
}

/**
 * CPF na lista e na folha da cobrança: só os seis dígitos do meio (`***.456.789-**`), o bastante para diferenciar dois
 * alunos de mesmo nome sem expor o número. Sem CPF (ou sem `ALUNO_SENSIVEL_LER`, quando a API não manda) → `null`, e a
 * tela não mostra nada. Nunca vai ao endereço nem a log.
 */
export function cpfMascarado(cpf: string | null | undefined): string | null {
  const d = (cpf ?? '').replace(/\D/g, '');
  return d.length === 11 ? `***.${d.slice(3, 6)}.${d.slice(6, 9)}-**` : null;
}

/** Emissão = o dia (Brasília) em que a cobrança foi gerada, o mesmo do filtro `emissaoDe`/`emissaoAte`. Sem dado → `null`. */
export function emissaoDaCobranca(c: Pick<CobrancaResponse, 'criadoEm'>): string | null {
  if (!c.criadoEm) return null;
  const instante = new Date(c.criadoEm);
  return Number.isNaN(instante.getTime()) ? null : hojeEmBrasilia(instante);
}

/**
 * Opções do filtro "Plano" das cobranças: ativos primeiro, depois os arquivados com "(arquivado)" (uma cobrança antiga
 * pode ser de um plano já arquivado); dois planos de mesmo nome levam o valor para se distinguirem. Id repetido entra uma vez.
 */
export function opcoesDePlanoDoFiltro(
  planos: readonly Pick<PlanoResponse, 'id' | 'nome' | 'valorCentavos' | 'arquivado'>[],
): { valor: string; rotulo: string }[] {
  const unicos = [...new Map(planos.map((p) => [p.id, p])).values()].sort((a, b) => Number(a.arquivado) - Number(b.arquivado));
  const vezes = new Map<string, number>();
  for (const p of unicos) vezes.set(p.nome.trim().toLowerCase(), (vezes.get(p.nome.trim().toLowerCase()) ?? 0) + 1);
  return unicos.map((p) => ({
    valor: p.id,
    rotulo: `${p.nome}${(vezes.get(p.nome.trim().toLowerCase()) ?? 0) > 1 ? ` · ${centavosParaTela(p.valorCentavos)}` : ''}${p.arquivado ? ' (arquivado)' : ''}`,
  }));
}

// ---- Registrar pagamentos em lote (`POST /cobrancas/baixa-em-lote`) ----

/** O mesmo teto da API: até 100 cobranças por envio. Acima disso a tela bloqueia e diz quantas tirar. */
export const LIMITE_DO_LOTE = 100;

type ItemDaSelecao = Pick<CobrancaResponse, 'id' | 'situacao'>;

/** Só cobrança em aberto (vencida incluída) entra no lote: a mesma regra do "Registrar pagamento" de uma. */
export const podeEntrarNoLote = (c: Pick<CobrancaResponse, 'situacao'>): boolean => podeRegistrarPagamento(c);

/** Marca ou desmarca uma cobrança, mantendo a ordem em que foram escolhidas. Cobrança que não pode entrar não entra. */
export function alternarNoLote<T extends ItemDaSelecao>(selecao: readonly T[], cobranca: T): T[] {
  if (selecao.some((s) => s.id === cobranca.id)) return selecao.filter((s) => s.id !== cobranca.id);
  return podeEntrarNoLote(cobranca) ? [...selecao, cobranca] : [...selecao];
}

/** "Selecionar todas desta página": só as que podem entrar; desmarcar tira só as da página (as de outras páginas ficam). */
export function marcarPaginaNoLote<T extends ItemDaSelecao>(selecao: readonly T[], pagina: readonly T[], marcar: boolean): T[] {
  const daPagina = new Set(pagina.filter(podeEntrarNoLote).map((c) => c.id));
  if (!marcar) return selecao.filter((s) => !daPagina.has(s.id));
  const ja = new Set(selecao.map((s) => s.id));
  return [...selecao, ...pagina.filter((c) => daPagina.has(c.id) && !ja.has(c.id))];
}

/** Estado da caixa "todas desta página": `null` quando a página não tem nenhuma cobrança que possa entrar. */
export function estadoDaPaginaNoLote(
  selecao: readonly ItemDaSelecao[],
  pagina: readonly ItemDaSelecao[],
): 'nenhuma' | 'algumas' | 'todas' | null {
  const elegiveis = pagina.filter(podeEntrarNoLote);
  if (elegiveis.length === 0) return null;
  const ids = new Set(selecao.map((s) => s.id));
  const marcadas = elegiveis.filter((c) => ids.has(c.id)).length;
  return marcadas === 0 ? 'nenhuma' : marcadas === elegiveis.length ? 'todas' : 'algumas';
}

/** Soma dos valores mostrados (centavos inteiros). É só conferência: o valor de cada baixa é sempre o do servidor. */
export function totalDoLote(itens: readonly Pick<CobrancaResponse, 'valorCentavos'>[]): number {
  return itens.reduce((soma, c) => soma + c.valorCentavos, 0);
}

export const contagemDoLote = (n: number): string => (n === 1 ? '1 cobrança selecionada' : `${n} cobranças selecionadas`);

/** Motivo de não poder seguir com o lote (o botão fica desabilitado com ele), ou `null`. */
export function problemaDoLote(quantidade: number): string | null {
  if (quantidade <= 0) return 'Selecione ao menos uma cobrança em aberto.';
  if (quantidade > LIMITE_DO_LOTE) {
    const sobra = quantidade - LIMITE_DO_LOTE;
    return `O limite é de ${LIMITE_DO_LOTE} cobranças por vez. Tire ${sobra === 1 ? '1 cobrança' : `${sobra} cobranças`} da seleção.`;
  }
  return null;
}

/** Item sem resultado na resposta: conta como não registrado, nunca como sucesso. */
export const SEM_RESPOSTA_DO_LOTE = 'SEM_RESPOSTA';

/** A API disse ok, mas a cobrança já estava paga: nada foi gravado agora (a forma e a data são as de antes). */
export const JA_ESTAVA_PAGA = 'JA_ESTAVA_PAGA';

const MENSAGENS_DO_LOTE: Record<string, string> = {
  COBRANCA_NAO_ABERTA: 'A cobrança não está mais em aberto.',
  CONFLITO_EDICAO: 'A cobrança foi alterada por outra pessoa ou aba.',
  COBRANCA_NAO_ENCONTRADA: 'A cobrança não foi encontrada.',
  COBRANCA_INVALIDA: 'Os dados do pagamento foram recusados.',
  [SEM_RESPOSTA_DO_LOTE]: 'O servidor não respondeu por esta cobrança.',
};

/** O motivo em português de um item recusado; código desconhecido vira um texto genérico (nunca o código cru). */
export function motivoDoItemDoLote(codigo: string | null | undefined): string {
  return (codigo && MENSAGENS_DO_LOTE[codigo]) || 'Erro inesperado ao registrar.';
}

export interface ResultadoNaTela {
  cobrancaId: string;
  ok: boolean;
  /** `null` quando registrou agora; texto quando falhou ou quando já estava paga (`ok` true, nada alterado). */
  motivo: string | null;
}

export interface ResumoDoLote {
  itens: ResultadoNaTela[];
  certos: number;
  falhas: number;
  tom: 'sucesso' | 'atencao' | 'perigo';
  texto: string;
}

/**
 * Junta o que foi pedido com o que a API respondeu, na ordem do pedido. Falha parcial nunca aparece como sucesso: o tom
 * só é `sucesso` quando todos deram certo; parte = `atencao` ("2 de 3 registrados"); nenhum = `perigo`.
 */
export function resumoDoLote(
  pedidos: readonly string[],
  resultados: readonly { cobrancaId: string; ok: boolean; codigo: string | null }[],
): ResumoDoLote {
  const porId = new Map(resultados.map((r) => [r.cobrancaId, r]));
  const itens = pedidos.map((id): ResultadoNaTela => {
    const r = porId.get(id);
    if (r?.ok) return { cobrancaId: id, ok: true, motivo: r.codigo === JA_ESTAVA_PAGA ? 'Já estava paga; nada foi alterado.' : null };
    return { cobrancaId: id, ok: false, motivo: motivoDoItemDoLote(r ? r.codigo : SEM_RESPOSTA_DO_LOTE) };
  });
  const certos = itens.filter((i) => i.ok && !i.motivo).length;
  const jaPagas = itens.filter((i) => i.ok && i.motivo).length;
  const falhas = itens.filter((i) => !i.ok).length;
  const jaEstavam = jaPagas === 0 ? '' : jaPagas === 1 ? ' 1 já estava paga, sem alteração.' : ` ${jaPagas} já estavam pagas, sem alteração.`;
  const registrados = (n: number) => (n === 1 ? '1 pagamento registrado' : `${n} pagamentos registrados`);
  const naoRegistrados = falhas === 1 ? '1 não foi registrado' : `${falhas} não foram registrados`;
  const texto = falhas === 0 ? (certos === 0 ? 'Nenhum pagamento novo: todas já estavam pagas.' : `${registrados(certos)}.${jaEstavam}`)
    : certos === 0 ? (falhas === 1 ? 'O pagamento não foi registrado.' : `Nenhum dos ${falhas} pagamentos foi registrado.`)
      : `${certos} de ${itens.length} registrados.${jaEstavam} ${naoRegistrados}: veja o motivo abaixo.`;
  return { itens, certos, falhas, tom: falhas === 0 ? 'sucesso' : certos === 0 && jaPagas === 0 ? 'perigo' : 'atencao', texto };
}
