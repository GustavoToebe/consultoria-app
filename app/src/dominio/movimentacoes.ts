import type {
  Categoria,
  ContaFinanceira,
  Contas,
  ContasAPagar,
  FormaDePagamento,
  FormaDoLancamento,
  GrupoDeCategoria,
  ItemDoExtrato,
  LancamentoRequest,
  LancamentoResponse,
  OrigemDoRecebimento,
  ResultadoDoFinanceiro,
  Repeticao,
  SituacaoDeLancamento,
  TipoDeConta,
  TipoDeLancamento,
} from '../api/financeiroTipos';
import type { UsoDasCategorias } from '../api/tipos';
import { nomeDoMes } from './agendaCalendario';
import { dataSemAnoCorrente } from './datasRelativas';
import type { RegraDoAnexo } from './exames';
import { LIMITES, rotuloDaForma, validarValor } from './financeiro';
import { centavosDaTela, centavosParaTela, inteiroComMilhar, plural, SEM_DADO, somarDias } from './formatos';
import { somarMeses } from './saidaDoPlano';
import { mesVizinho } from './seletorDeMes';

/** Regras puras das contas e categorias de Movimentações; o servidor confere tudo de novo. */

export const ROTULO_DA_ORIGEM: Record<OrigemDoRecebimento, string> = {
  OVERTRAINING_PAY: 'Overtraining Pay',
  INFINITEPAY: 'InfinitePay',
  KIWIFY: 'Kiwify',
  PIX_DIRETO: 'Pix copia e cola',
  DINHEIRO: 'Registrado à mão, em dinheiro',
  TRANSFERENCIA: 'Registrado à mão, por transferência',
  OUTRO: 'Registrado à mão, outra forma',
};

export const ROTULO_DO_TIPO_DE_CONTA: Record<TipoDeConta, string> = {
  BANCO: 'Conta do banco',
  DINHEIRO: 'Em mãos',
  RECEBIMENTO: 'Conta de recebimento',
};

/** As que dá para escolher; a arquivada só aparece se já é a do registro. */
export function contasParaEscolher(contas: readonly ContaFinanceira[], atual?: string | null): ContaFinanceira[] {
  return contas.filter((c) => !c.arquivada || c.id === atual);
}

/** "Entrou na conta" já preenchido na baixa manual: a padrão da forma, se houver e não estiver arquivada. */
export function contaDaBaixa(forma: FormaDePagamento, dados: Contas | null | undefined): string | null {
  const id = dados?.padroes.find((p) => p.origem === forma)?.contaId;
  return dados?.contas.some((c) => c.id === id && !c.arquivada) ? (id as string) : null;
}

/** Entrada usa receita; saída, despesa ou retirada. A arquivada só aparece se já é a do lançamento. */
export function categoriasDoTipo(tipo: TipoDeLancamento, categorias: readonly Categoria[], atual?: string | null): Categoria[] {
  return categorias.filter((c) => (c.grupo === 'RECEITA') === (tipo === 'ENTRADA') && (!c.arquivada || c.id === atual));
}

/** As abas da janela Categorias, na ordem. A retirada é uma saída: também desconta do resultado do mês. */
export const GRUPOS_DE_CATEGORIA: { valor: GrupoDeCategoria; rotulo: string; frase: string }[] = [
  { valor: 'DESPESA', rotulo: 'Despesas', frase: 'O que a consultoria paga.' },
  { valor: 'RECEITA', rotulo: 'Receitas', frase: 'O que entra.' },
  { valor: 'RETIRADA', rotulo: 'Retiradas', frase: 'O que você tira para você.' },
];

const usoDa = (id: string, uso: UsoDasCategorias) => uso.categorias.find((u) => u.categoriaId === id);

/** Renomear muda também o que já foi registrado: a cobrança conta no uso, mas não marca `usada`. */
export const categoriaJaUsada = (c: Pick<Categoria, 'id' | 'usada'>, uso: UsoDasCategorias | undefined): boolean => c.usada || !!(uso && usoDa(c.id, uso));

/** O uso do mês na linha da categoria. */
export function textoDoUso(c: Pick<Categoria, 'id' | 'usada'>, uso: UsoDasCategorias): string {
  if (!categoriaJaUsada(c, uso)) return 'Ainda não usada';
  const { quantidade, valorCentavos } = usoDa(c.id, uso) ?? { quantidade: 0, valorCentavos: 0 };
  return `${plural(quantidade, 'lançamento', 'lançamentos')} · ${centavosParaTela(valorCentavos)} este mês`;
}

export const FORMAS_DO_LANCAMENTO: { valor: FormaDoLancamento; rotulo: string }[] = [
  { valor: 'PIX', rotulo: 'Pix' },
  { valor: 'DINHEIRO', rotulo: 'Dinheiro' },
  { valor: 'BOLETO', rotulo: 'Boleto' },
  { valor: 'CARTAO', rotulo: 'Cartão' },
  { valor: 'TRANSFERENCIA', rotulo: 'Transferência' },
  { valor: 'OUTRO', rotulo: 'Outra' },
];

/** O teto da API (`ComprovanteService`): 5 MB decimais. */
export const ANEXO_DO_COMPROVANTE: RegraDoAnexo = { bytes: 5_000_000, documento: 'comprovante', arquivo: 'comprovante' };
export const PARA_QUEM_MAXIMO = 120;
export const PARCELAS_MINIMO = 2;
export const PARCELAS_MAXIMO = 24;

export interface FormularioDoLancamento {
  tipo: TipoDeLancamento;
  situacao: SituacaoDeLancamento;
  data: string | null;
  descricao: string;
  valorCentavos: number | null;
  categoriaId: string | null;
  /** Texto livre: categoria nova ou a de um lançamento antigo, sem cadastro. */
  categoria: string | null;
  contaId: string | null;
  repeticao: Repeticao | null;
  parcelas: number | null;
  paraQuem: string;
  forma: FormaDoLancamento | null;
  observacao: string;
}

export type ErrosDoFormulario = Partial<Record<'data' | 'descricao' | 'valorCentavos' | 'parcelas', string>>;

export function errosDoLancamento(f: FormularioDoLancamento, hoje: string): ErrosDoFormulario {
  const erros: ErrosDoFormulario = {};
  if (!f.descricao.trim()) erros.descricao = 'Descreva o lançamento.';
  const valor = validarValor(f.valorCentavos);
  if (valor) erros.valorCentavos = valor;
  if (!f.data) erros.data = f.situacao === 'A_PAGAR' ? 'Informe a data do vencimento.' : 'Informe a data do lançamento.';
  else if (f.situacao === 'PAGO' && f.data > hoje) {
    erros.data = f.tipo === 'SAIDA' ? 'O que já foi pago não pode ter data no futuro. Use “A pagar” ou outra data.' : 'O que já foi recebido não pode ter data no futuro.';
  }
  if (f.repeticao === 'PARCELADO' && !(f.parcelas !== null && Number.isInteger(f.parcelas) && f.parcelas >= PARCELAS_MINIMO && f.parcelas <= PARCELAS_MAXIMO)) {
    erros.parcelas = `Escolha de ${PARCELAS_MINIMO} a ${PARCELAS_MAXIMO} parcelas.`;
  }
  return erros;
}

/** Ao trocar a situação: pago nunca fica no futuro, e marcar como pago o que estava a pagar traz hoje. */
export function dataAoTrocarSituacao(para: SituacaoDeLancamento, atual: string | null, hoje: string, original: Pick<LancamentoResponse, 'situacao' | 'data'> | null): string | null {
  const eraAPagar = original?.situacao === 'A_PAGAR';
  if (para === 'A_PAGAR') return eraAPagar ? original.data : atual;
  return eraAPagar || (atual !== null && atual > hoje) ? hoje : atual;
}

/** Entrada só nasce recebida; a antiga que veio a receber pode continuar assim. */
export const podeFicarAPagar = (tipo: TipoDeLancamento, original: Pick<LancamentoResponse, 'tipo' | 'situacao'> | null): boolean =>
  tipo === 'SAIDA' || (original?.tipo === 'ENTRADA' && original.situacao === 'A_PAGAR');

/**
 * Quantos lançamentos a API cria ao salvar uma repetição nova e quantos já nascem atrasados; nulo sem atraso. Espelha o
 * `SeriesDeLancamento.garantirProxima`: a seguinte nasce quando a última ficou antes de hoje ou já está paga.
 */
export function criadosComAtraso(f: Pick<FormularioDoLancamento, 'repeticao' | 'parcelas' | 'situacao'> & { data: string }, hoje: string): { total: number; atrasados: number } | null {
  if (!f.repeticao) return null;
  const passo = f.repeticao === 'ANUAL' ? 12 : 1;
  const teto = f.repeticao === 'PARCELADO' ? f.parcelas ?? 1 : Infinity;
  const paga = f.situacao === 'PAGO';
  let ultima = f.data;
  let total = 1;
  let atrasados = !paga && ultima < hoje ? 1 : 0;
  while (total < teto && (ultima < hoje || (total === 1 && paga))) {
    ultima = somarMeses(f.data, total * passo);
    total += 1;
    if (ultima < hoje) atrasados += 1;
  }
  return atrasados ? { total, atrasados } : null;
}

const texto = (t: string) => t.trim() || null;

/** O PUT substitui: todo campo vai, inclusive a situação. A repetição só existe ao criar uma saída. */
export function corpoDoLancamento(f: FormularioDoLancamento & { data: string; valorCentavos: number }, original: Pick<LancamentoResponse, 'versao'> | null): LancamentoRequest {
  const repeticao = original || f.tipo !== 'SAIDA' ? null : f.repeticao;
  return {
    data: f.data, descricao: f.descricao.trim(), valorCentavos: f.valorCentavos, tipo: f.tipo, situacao: f.situacao,
    categoriaId: f.categoriaId, categoria: f.categoriaId ? null : texto(f.categoria ?? ''), contaId: f.contaId,
    paraQuem: texto(f.paraQuem), forma: f.forma, observacao: texto(f.observacao),
    ...(original ? { versao: original.versao } : { repeticao, parcelas: repeticao === 'PARCELADO' ? f.parcelas : null }),
  };
}

/** Se a edição mexe em algo que as próximas também têm; só marcar como pago, ou a data em que pagou, é desta. */
export function mexeNasProximas(corpo: LancamentoRequest, original: LancamentoResponse): boolean {
  if (!original.repeticao) return false;
  return corpo.descricao !== original.descricao || corpo.valorCentavos !== original.valorCentavos
    || (corpo.categoriaId ? corpo.categoriaId !== original.categoriaId : (corpo.categoria ?? null) !== original.categoria)
    || corpo.contaId !== original.contaId || corpo.paraQuem !== original.paraQuem || corpo.forma !== original.forma || corpo.observacao !== original.observacao
    || (corpo.situacao === 'A_PAGAR' && original.situacao === 'A_PAGAR' && corpo.data !== original.data);
}

/** Reenvio do mesmo conteúdo leva o mesmo id (a API não grava duas vezes); mudou algo, é outro pedido. */
export interface Pedido { id: string; conteudo: string }
export function pedidoDoEnvio(anterior: Pedido | null, corpo: object, novoId: () => string): Pedido {
  const conteudo = JSON.stringify(corpo);
  return anterior?.conteudo === conteudo ? anterior : { id: novoId(), conteudo };
}

export function situacaoParaTela(l: Pick<LancamentoResponse, 'tipo' | 'situacao' | 'data'>, hoje: string): { texto: string; tipo: 'sucesso' | 'atencao' | 'perigo' } {
  const saida = l.tipo === 'SAIDA';
  if (l.situacao === 'PAGO') return { texto: saida ? 'Pago' : 'Recebido', tipo: 'sucesso' };
  return l.data < hoje ? { texto: 'Vencido', tipo: 'perigo' } : { texto: saida ? 'A pagar' : 'A receber', tipo: 'atencao' };
}

export function repeticaoParaTela(l: Pick<LancamentoResponse, 'repeticao' | 'parcela' | 'parcelas'>): string | null {
  if (l.repeticao === 'MENSAL') return 'Repete todo mês';
  if (l.repeticao === 'ANUAL') return 'Repete todo ano';
  return l.repeticao === 'PARCELADO' ? `Parcela ${l.parcela ?? '—'} de ${l.parcelas ?? '—'}` : null;
}

const quantos = (n: number, um: string, varios: string) => `${n} ${n === 1 ? um : varios}`;
/** "3 pagamentos e 1 lançamento"; nada quando não há nenhum. */
export function contagemParaTela({ pagamentos, lancamentos }: { pagamentos: number; lancamentos: number }): string | null {
  const partes = [pagamentos ? quantos(pagamentos, 'pagamento', 'pagamentos') : null, lancamentos ? quantos(lancamentos, 'lançamento', 'lançamentos') : null].filter(Boolean);
  return partes.length ? partes.join(' e ') : null;
}

/** As formas que esta consultoria usa: a online só com o módulo ligado, ou se já tem conta escolhida. */
export function origensParaEscolher(padroes: Contas['padroes'], ligados: Partial<Record<OrigemDoRecebimento, boolean>>): OrigemDoRecebimento[] {
  return (Object.keys(ROTULO_DA_ORIGEM) as OrigemDoRecebimento[]).filter((o) => ligados[o] !== false || padroes.some((p) => p.origem === o && p.contaId));
}

export interface FormularioDaConta { nome: string; saldo: string; negativo: boolean; dataInicial: string | null }
export type ErrosDaConta = Partial<Record<'nome' | 'saldoInicialCentavos' | 'dataInicial', string>>;

/** Vazio é zero: `centavosDaTela` só lê valor positivo, e o sinal vem da caixa "no vermelho". */
export function saldoInicial(f: Pick<FormularioDaConta, 'saldo' | 'negativo'>): number {
  const valor = centavosDaTela(f.saldo) ?? 0;
  return f.negativo && valor > 0 ? -valor : valor;
}

export function errosDaConta(f: FormularioDaConta, hoje: string): ErrosDaConta {
  const erros: ErrosDaConta = {};
  if (!f.nome.trim()) erros.nome = 'Dê um nome à conta.';
  const valor = centavosDaTela(f.saldo);
  if (valor !== null && validarValor(valor)) erros.saldoInicialCentavos = validarValor(valor) as string;
  if (!f.dataInicial) erros.dataInicial = 'Informe a partir de que dia contar.';
  else if (f.dataInicial > hoje) erros.dataInicial = 'A data não pode ser no futuro.';
  return erros;
}

export interface FormularioDaTransferencia { origemId: string | null; destinoId: string | null; valorCentavos: number | null; data: string | null }
export type ErrosDaTransferencia = Partial<Record<'origemId' | 'destinoId' | 'valorCentavos' | 'data', string>>;

export function errosDaTransferencia(f: FormularioDaTransferencia, hoje: string): ErrosDaTransferencia {
  const erros: ErrosDaTransferencia = {};
  if (!f.origemId) erros.origemId = 'Escolha de onde sai.';
  if (!f.destinoId) erros.destinoId = 'Escolha para onde vai.';
  else if (f.destinoId === f.origemId) erros.destinoId = 'Escolha uma conta diferente da de origem.';
  const valor = validarValor(f.valorCentavos);
  if (valor) erros.valorCentavos = valor;
  if (!f.data) erros.data = 'Informe a data da transferência.';
  else if (f.data > hoje) erros.data = 'A data não pode ser no futuro.';
  return erros;
}

// ---- Extrato e a pagar ----

/** A linha em duas frases: o que é e de quem ou de onde. */
export function textoDoItem(i: ItemDoExtrato): { titulo: string; detalhe: string } {
  const junto = (...partes: (string | null | undefined | false)[]) => partes.filter(Boolean).join(' · ');
  if (i.origem === 'TRANSFERENCIA') return { titulo: 'Transferência', detalhe: i.descricao || 'Entre as suas contas' };
  if (i.origem === 'TAXA') return { titulo: i.descricao ?? 'Taxa do recebimento', detalhe: junto(i.alunoNome, 'automática') };
  if (i.origem === 'COBRANCA') return { titulo: i.descricao ?? 'Cobrança', detalhe: junto(i.alunoNome, i.cobranca?.forma ? rotuloDaForma(i.cobranca.forma) : null) };
  const l = i.lancamento;
  return { titulo: i.descricao ?? '—', detalhe: junto(l?.paraQuem, l?.temComprovante && 'com comprovante', l && repeticaoParaTela(l)) };
}

/** "Nubank", "Sem conta" ou "Pay → Nubank". */
export function contaDoItem(i: Pick<ItemDoExtrato, 'origem' | 'contaId' | 'destinoId'>, contas: readonly Pick<ContaFinanceira, 'id' | 'nome'>[] | undefined): string {
  const nome = (id: string | null) => (id ? contas?.find((c) => c.id === id)?.nome ?? '—' : 'Sem conta');
  return i.origem === 'TRANSFERENCIA' ? `${nome(i.contaId)} → ${nome(i.destinoId)}` : nome(i.contaId);
}

/** O sinal diz a direção junto da cor; a transferência sem conta escolhida não tem direção. */
export function valorDoItem(i: Pick<ItemDoExtrato, 'tipo' | 'valorCentavos'>): string {
  return `${i.tipo === 'ENTRADA' ? '+' : i.tipo === 'SAIDA' ? '−' : ''}${centavosParaTela(i.valorCentavos)}`;
}

export type GrupoDeVencimento = 'atrasadas' | 'hoje' | 'proximos7' | 'depois';
export const TITULO_DO_GRUPO: Record<GrupoDeVencimento, string> = { atrasadas: 'Atrasadas', hoje: 'Hoje', proximos7: 'Próximos 7 dias', depois: 'Depois' };

export const grupoDoVencimento = (data: string, hoje: string): GrupoDeVencimento =>
  (data < hoje ? 'atrasadas' : data === hoje ? 'hoje' : data <= somarDias(hoje, 7) ? 'proximos7' : 'depois');

export function quandoVence(data: string, hoje: string): { texto: string; grupo: GrupoDeVencimento } {
  const grupo = grupoDoVencimento(data, hoje);
  const curta = dataSemAnoCorrente(data, hoje);
  return { grupo, texto: grupo === 'atrasadas' ? `Venceu ${curta}` : grupo === 'hoje' ? 'Vence hoje' : `Vence ${curta}` };
}

/** Só os grupos com conta, na ordem da urgência; os itens já vêm ordenados da API. */
export function gruposAPagar(itens: readonly LancamentoResponse[], hoje: string) {
  return (Object.keys(TITULO_DO_GRUPO) as GrupoDeVencimento[])
    .map((grupo) => ({ grupo, titulo: TITULO_DO_GRUPO[grupo], itens: itens.filter((l) => grupoDoVencimento(l.data, hoje) === grupo) }))
    .filter((g) => g.itens.length > 0);
}

/** O cartão do Início: atrasadas mais as de hoje; nulo sem nenhuma. */
export function urgentesAPagar(dados: Pick<ContasAPagar, 'atrasadas' | 'hoje'> | null | undefined) {
  if (!dados?.atrasadas || !dados.hoje) return null;
  const quantidade = dados.atrasadas.quantidade + dados.hoje.quantidade;
  return quantidade ? { quantidade, atrasadas: dados.atrasadas, hoje: dados.hoje } : null;
}

export const quantasContas = (n: number) => `${n} ${n === 1 ? 'conta' : 'contas'}`;

/** O que pode ser desfeito: saída paga que tinha vencimento (quem nasceu paga não tem para onde voltar). */
export const podeDesfazerPagamento = (l: Pick<LancamentoResponse, 'situacao' | 'vencimento'> | null): boolean => l?.situacao === 'PAGO' && !!l.vencimento;

/** Categoria nova pelo texto da busca; nula se já existe uma com o mesmo nome (sem diferença de acento ou caixa). */
export function categoriaNova(digitado: string, categorias: readonly Pick<Categoria, 'nome'>[]): string | null {
  const nome = digitado.trim().replace(/\s+/g, ' ');
  const igual = (t: string) => t.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
  return !nome || nome.length > LIMITES.categoria || categorias.some((c) => igual(c.nome) === igual(nome)) ? null : nome;
}

// ---- Resultado do mês ----

export const SEM_CATEGORIA = 'Sem categoria';

export interface Comparacao {
  /** Nulo = mês sem dado. */
  valorCentavos: number | null;
  anteriorCentavos: number | null;
  /** Nula sem dado de um dos dois meses. */
  diferencaCentavos: number | null;
  /** Com uma casa e sinal. Só com base positiva: sobre zero, prejuízo ou sem dado não há percentual. */
  percentual: number | null;
}

export function comparacao(valorCentavos: number | null, anteriorCentavos: number | null): Comparacao {
  const diferencaCentavos = valorCentavos === null || anteriorCentavos === null ? null : valorCentavos - anteriorCentavos;
  const percentual = diferencaCentavos === null || anteriorCentavos === null || anteriorCentavos <= 0
    ? null
    : Math.round((diferencaCentavos * 1000) / anteriorCentavos) / 10;
  return { valorCentavos, anteriorCentavos, diferencaCentavos, percentual };
}

export interface LinhaDoResultado extends Comparacao {
  tipo: 'grupo' | 'categoria' | 'sobrou' | 'retirada' | 'ficou';
  /** Nas linhas de grupo e de categoria: dá a cor. */
  grupo?: 'RECEITA' | 'DESPESA';
  rotulo: string;
  /** Só na linha de categoria cadastrada. */
  categoriaId: string | null;
  /** Só na linha de categoria: quanto do total do grupo ela é (0 a 1), o comprimento da barra. */
  parte?: number;
}

/**
 * As linhas na ordem da conta, na tela e no PDF: receitas e despesas por categoria, o que sobrou, a retirada do dono e o que ficou
 * na consultoria. Grupo sem categoria não aparece; sem categoria nenhuma, nada.
 */
export function linhasDoResultado(r: ResultadoDoFinanceiro): LinhaDoResultado[] {
  if (r.categorias.length === 0) return [];
  const [atual, antes] = [r.totais, r.totaisAnteriores];
  const doGrupo = (grupo: 'RECEITA' | 'DESPESA'): LinhaDoResultado[] => {
    const campo = grupo === 'RECEITA' ? 'receitasCentavos' : 'despesasCentavos';
    const total = atual?.[campo] ?? null;
    const categorias = r.categorias.filter((c) => c.grupo === grupo);
    if (categorias.length === 0) return [];
    return [
      { tipo: 'grupo', grupo, rotulo: grupo === 'RECEITA' ? 'Receitas' : 'Despesas', categoriaId: null, ...comparacao(total, antes?.[campo] ?? null) },
      ...categorias.map((c) => ({
        tipo: 'categoria' as const, grupo, rotulo: c.categoria ?? SEM_CATEGORIA, categoriaId: c.categoriaId,
        parte: total && total > 0 ? Math.min(1, c.valorCentavos / total) : 0, ...comparacao(c.valorCentavos, c.anteriorCentavos),
      })),
    ];
  };
  const ficou = (t: typeof atual) => (t ? t.resultadoCentavos - t.retiradasCentavos : null);
  return [
    ...doGrupo('RECEITA'),
    ...doGrupo('DESPESA'),
    { tipo: 'sobrou', rotulo: 'Sobrou', categoriaId: null, ...comparacao(atual?.resultadoCentavos ?? null, antes?.resultadoCentavos ?? null) },
    { tipo: 'retirada', rotulo: 'Retirada do dono', categoriaId: null, ...comparacao(atual?.retiradasCentavos ?? null, antes?.retiradasCentavos ?? null) },
    { tipo: 'ficou', rotulo: 'Ficou na consultoria', categoriaId: null, ...comparacao(ficou(atual), ficou(antes)) },
  ];
}

/** "9,7%", "124.900,5%". */
const percentualComMilhar = (p: number): string => {
  const [inteiro, casa] = String(Math.abs(p)).split('.');
  return `${inteiroComMilhar(Number(inteiro))}${casa ? `,${casa}` : ''}%`;
};

/** A frase do cartão: "9,7% a mais que novembro". Sem base de comparação, "—" (nunca 0% nem 100%). */
export function comparadoCom({ diferencaCentavos: d, percentual: p }: Comparacao, mes: string): string {
  if (d === 0) return `Igual a ${mes}`;
  if (d === null || p === null) return SEM_DADO;
  return `${p === 0 ? 'Menos de 0,1%' : percentualComMilhar(p)} a ${d > 0 ? 'mais' : 'menos'} que ${mes}`;
}

/** "+R$ 500,00 (+50%)", "Igual" sem diferença e "—" sem dado de um dos meses; sem percentual, só o valor. */
export function diferencaParaTela({ diferencaCentavos: d, percentual: p }: Comparacao): string {
  if (d === null) return SEM_DADO;
  if (d === 0) return 'Igual';
  const sinal = d > 0 ? '+' : '';
  return `${sinal}${centavosParaTela(d)}${p === null ? '' : ` (${d > 0 ? '+' : '-'}${percentualComMilhar(p)})`}`;
}

/** "setembro", do `AAAA-MM` (ou da data). */
export const nomeDoMesDoResultado = (mes: string): string => nomeDoMes(Number(mes.slice(5, 7)));

/** "setembro de 2026". */
export const mesDoResultadoPorExtenso = (mes: string): string => `${nomeDoMesDoResultado(mes)} de ${mes.slice(0, 4)}`;

/** Como a frase chama o mês da comparação: com o ano quando ele é de outro ano e não é o mês anterior. */
export function nomeDoMesComparado(mes: string, comparado: string): string {
  const nome = nomeDoMesDoResultado(comparado);
  const dispensaAno = comparado.slice(0, 4) === mes.slice(0, 4) || comparado.slice(0, 7) === mesVizinho(mes.slice(0, 7), -1);
  return dispensaAno ? nome : `${nome} de ${comparado.slice(0, 4)}`;
}

/** As opções de "Comparar com": os 12 meses antes do escolhido; o valor é quantos meses atrás. */
export const opcoesDeComparacao = (mes: string): { valor: number; rotulo: string }[] =>
  Array.from({ length: 12 }, (_, i) => ({ valor: i + 1, rotulo: `Comparar com ${nomeDoMesComparado(mes, mesVizinho(mes, -(i + 1)))}` }));

/** Com o que o mês se compara; no corrente, avisa que ele ainda não acabou e que o anterior é o mês inteiro. */
export function textoDaComparacao(r: ResultadoDoFinanceiro): string {
  const anterior = nomeDoMesComparado(r.mes, r.periodoAnterior.de);
  const semAnterior = r.totaisAnteriores === null;
  const base = semAnterior ? `Sem dado de ${anterior} para comparar.` : r.parcial ? `A comparação é com ${anterior} inteiro.` : `Comparado com ${anterior}.`;
  if (!r.parcial) return base;
  const [, mes, dia] = r.periodo.ate.split('-');
  return `Mês em andamento, até ${dia}/${mes}. ${base}`;
}

/** `resultado-2026-12.csv`: o nome é montado aqui porque a requisição não expõe o cabeçalho da resposta. */
export const nomeDoCsvDoResultado = (mes: string): string => `resultado-${mes}.csv`;
