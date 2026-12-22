import type { CobrancaResponse, TotaisDasCobrancas } from '../api/financeiroTipos';
import type { FiltrosDeCobrancas, SituacaoDoFiltro } from './filtrosDoFinanceiro';
import { centavosParaTela } from './formatos';

/**
 * O segmentado do topo das cobranças (atalhos de 30/11; topo numa linha só, 21/12, `docs/planos/cobrancas-topo-21-12.md`):
 * é o filtro de situação, escolha única que só troca as situações, sem chave própria no endereço nem chip. O atalho em vigor é lido das situações (o conjunto
 * exato); qualquer outra combinação do painel deixa nenhum atalho escolhido. "A receber" vai como A_VENCER + VENCIDA, que
 * a API trata como ABERTA (o `situacao=ABERTA` de link antigo abre neste atalho, `lerCobrancasDoEndereco`). Funções puras.
 */
export type AtalhoDeCobrancas = 'A_RECEBER' | 'INADIMPLENTES' | 'PAGAS' | 'TODAS';

export const ATALHOS_DE_COBRANCAS: readonly { valor: AtalhoDeCobrancas; rotulo: string; situacoes: readonly SituacaoDoFiltro[] }[] = [
  { valor: 'A_RECEBER', rotulo: 'A receber', situacoes: ['A_VENCER', 'VENCIDA'] },
  { valor: 'INADIMPLENTES', rotulo: 'Inadimplentes', situacoes: ['VENCIDA'] },
  { valor: 'PAGAS', rotulo: 'Pagas', situacoes: ['PAGA'] },
  { valor: 'TODAS', rotulo: 'Todas', situacoes: [] },
];

/** A regra de cada segmento, no ⓘ do título (padrão "Quem recebe e por onde"); a API é quem decide, pela data de Brasília. */
export const REGRAS_DOS_SEGMENTOS = [
  'A receber: tudo o que está em aberto, o que ainda vai vencer (de hoje em diante) e o que já venceu.',
  'Inadimplentes: só o que já venceu, com vencimento antes de hoje (horário de Brasília). O que vence hoje ainda não entra. Também está em A receber.',
  'Pagas: com pagamento registrado por você ou confirmado online.',
  'Todas: inclui também canceladas, estornadas, renegociadas e contestadas, que ficam em Filtros, Situação.',
  'O número ao lado de cada uma conta cobranças, não alunos, no mês escolhido e com a busca e os filtros em vigor.',
] as const;

const mesmoConjunto = (a: readonly string[], b: readonly string[]) => {
  const sa = new Set(a);
  const sb = new Set(b);
  return sa.size === sb.size && [...sa].every((x) => sb.has(x));
};

/** O atalho cujas situações são exatamente estas; `null` quando é uma combinação do painel. */
export function atalhoDasSituacoes(situacoes: readonly SituacaoDoFiltro[]): AtalhoDeCobrancas | null {
  return ATALHOS_DE_COBRANCAS.find((a) => mesmoConjunto(a.situacoes, situacoes))?.valor ?? null;
}

export const rotuloDoAtalho = (atalho: AtalhoDeCobrancas) => ATALHOS_DE_COBRANCAS.find((a) => a.valor === atalho)?.rotulo ?? '';

/**
 * Os filtros com o segmento escolhido: troca só as situações, e o resto continua. Desde 21/12 Inadimplentes também mantém o
 * mês de vencimento: o número no segmento é o do mês à vista, e a lista tem de bater com ele.
 */
export function comOAtalho(f: FiltrosDeCobrancas, atalho: AtalhoDeCobrancas): FiltrosDeCobrancas {
  return { ...f, situacoes: [...(ATALHOS_DE_COBRANCAS.find((a) => a.valor === atalho)?.situacoes ?? [])] };
}

/**
 * A API devolve das mais antigas para as mais novas (vencimento e id crescentes) quando as situações são só A vencer e/ou
 * Vencida (ou ABERTA); o resto vem das mais novas. Com Inadimplentes, a mais antiga é a de mais dias de atraso.
 */
export const listaCrescente = (situacoes: readonly SituacaoDoFiltro[]) =>
  situacoes.length > 0 && situacoes.every((s) => s === 'A_VENCER' || s === 'VENCIDA' || s === 'ABERTA');

/** As cobranças na ordem da lista (a mesma chave da API: vencimento, depois id), para a fila do WhatsApp seguir a tela. */
export function naOrdemDaLista<T extends Pick<CobrancaResponse, 'id' | 'vencimento'>>(cobrancas: readonly T[], crescente: boolean): T[] {
  const sinal = crescente ? 1 : -1;
  return [...cobrancas].sort((a, b) => sinal * (a.vencimento.localeCompare(b.vencimento) || a.id.localeCompare(b.id)));
}

/** "3 alunos" no cartão de inadimplentes; o valor vencido somado vai no detalhe. */
export const textoDosAlunos = (n: number) => `${n} ${n === 1 ? 'aluno' : 'alunos'}`;

export interface CartaoDosTotais {
  rotulo: string;
  /** Já formatado ("R$ 1.234,00", "3 alunos"), com o "R$" colado ao número. */
  valor: string;
  tom: 'neutro' | 'sucesso' | 'atencao' | 'perigo';
  /** Zero fica sem tom: R$ 0,00 não alarma nem comemora. */
  zero: boolean;
  detalhe?: string;
  /** Leva o ícone de alerta (Vencido e Inadimplentes). */
  alerta?: boolean;
}

const reais = (centavos: number) => centavosParaTela(centavos).replace('R$ ', 'R$ ');

/**
 * Os cartões dos Totais do filtro inteiro, como o servidor calcula: Total, Pago, Em aberto (inclui as vencidas) e Vencido;
 * no atalho Inadimplentes, mais "Inadimplentes" com os alunos distintos e o valor vencido somado, só quando a API manda
 * `alunosInadimplentes` (nunca contado na página).
 */
export function cartoesDosTotais(t: TotaisDasCobrancas, atalho: AtalhoDeCobrancas | null): CartaoDosTotais[] {
  const cartoes: CartaoDosTotais[] = [
    { rotulo: 'Total', valor: reais(t.totalCentavos), tom: 'neutro', zero: t.totalCentavos === 0 },
    { rotulo: 'Pago', valor: reais(t.pagoCentavos), tom: 'sucesso', zero: t.pagoCentavos === 0 },
    { rotulo: 'Em aberto', valor: reais(t.emAbertoCentavos), tom: 'atencao', zero: t.emAbertoCentavos === 0, detalhe: 'Inclui as vencidas' },
    { rotulo: 'Vencido', valor: reais(t.vencidoCentavos), tom: 'perigo', zero: t.vencidoCentavos === 0, alerta: true },
  ];
  const alunos = t.alunosInadimplentes;
  if (atalho === 'INADIMPLENTES' && typeof alunos === 'number') {
    cartoes.push({ rotulo: 'Inadimplentes', valor: textoDosAlunos(alunos), tom: 'perigo', zero: alunos === 0, alerta: true,
      detalhe: `${reais(t.vencidoCentavos)} vencidos` });
  }
  return cartoes;
}

/** O pedaço do título do vazio do mês: "Nenhuma cobrança a receber em 10/2026". Sem atalho, nada. */
export function situacaoNoVazio(atalho: AtalhoDeCobrancas | null): string {
  switch (atalho) {
    case 'A_RECEBER': return ' a receber';
    case 'INADIMPLENTES': return ' vencida';
    case 'PAGAS': return ' paga';
    default: return '';
  }
}
