/**
 * Simulação "o aluno paga → você recebe" do Overtraining Pay (Asaas), por forma de pagamento. Regra pura, só com inteiros
 * (centavos e milésimos de ponto percentual): nenhum valor de taxa, prazo ou percentual mora aqui, tudo vem da Central pela
 * API (`GET /financeiro/overtraining-pay/taxas`) e a ausência é "—" (nunca zero, nunca um prazo suposto).
 *
 * A retenção da plataforma repete `CalculadorDeSplitAsaas.calcular` da API (mesma fórmula, mesmo arredondamento, mesmos
 * casos de `simulacaoDeTaxasAsaas.test.ts` e de `CalculadorDeSplitAsaasTest`): o app não decide a regra, só a espelha para
 * mostrar a conta. Mudou o cálculo no Java, mude aqui e nos dois testes.
 */
import { centavosParaTela, SEM_DADO } from './formatos';

/** Uma taxa como a API devolve: fixo em centavos e percentual em milésimos de ponto (2,99% = 2990). */
export interface TaxaDoAsaas {
  codigo: string;
  descricao: string | null;
  valorFixoCentavos: number;
  percentualMilesimos: number;
  unidade: string | null;
  franquiaMensal: number | null;
  /** Dias até o dinheiro cair; nulo = o operador ainda não informou. */
  prazoDias: number | null;
}

/** Retenção da plataforma desta consultoria (direitos da Central). */
export interface SplitDaConsultoria {
  modo: string;
  percentualBps: number;
}

export type FormaDeRecebimento = 'PIX' | 'BOLETO' | 'DEBITO' | 'CREDITO_1X' | 'CREDITO_2_A_6' | 'CREDITO_7_A_12';

/** Formas em que o aluno paga, na ordem da folha; o código é o da linha da Central. */
export const FORMAS_DE_RECEBIMENTO: readonly { forma: FormaDeRecebimento; rotulo: string }[] = [
  { forma: 'PIX', rotulo: 'Pix' },
  { forma: 'BOLETO', rotulo: 'Boleto' },
  { forma: 'DEBITO', rotulo: 'Cartão de débito' },
  { forma: 'CREDITO_1X', rotulo: 'Cartão de crédito à vista' },
  { forma: 'CREDITO_2_A_6', rotulo: 'Cartão de crédito em 2 a 6 parcelas' },
  { forma: 'CREDITO_7_A_12', rotulo: 'Cartão de crédito em 7 a 12 parcelas' },
];

export interface SimulacaoDaForma {
  forma: FormaDeRecebimento;
  /** O que o aluno paga. */
  valorCobradoCentavos: number;
  /** Taxa do Asaas; nula quando a Central não trouxe a linha desta forma. */
  taxaDoAsaasCentavos: number | null;
  /** Retenção da plataforma (`TAXA_PLATAFORMA`); 0 nos outros modos. */
  retencaoCentavos: number;
  /** `ABATER_MENSALIDADE`: o desconto depende da fatura do mês e não entra na conta (a API trata como isento). */
  abatimentoNaMensalidade: boolean;
  /** O que sobra para o treinador; nulo quando falta a taxa. Nunca negativo. */
  voceRecebeCentavos: number | null;
  prazoDias: number | null;
}

/** Taxa do Asaas sobre um valor: fixo + percentual, arredondado uma vez (meio para cima), só com inteiros. */
export function taxaDoAsaasCentavos(valorCentavos: number, taxa: Pick<TaxaDoAsaas, 'valorFixoCentavos' | 'percentualMilesimos'>): number {
  return taxa.valorFixoCentavos + Math.floor((valorCentavos * taxa.percentualMilesimos + 50_000) / 100_000);
}

/** Espelho do `CalculadorDeSplitAsaas`: retenção da plataforma sobre o valor cheio (mesma expressão do Java, para o mesmo arredondamento). */
export function retencaoDaPlataformaCentavos(valorCentavos: number, split: SplitDaConsultoria | null): number {
  if (!split || valorCentavos <= 0 || split.percentualBps <= 0) return 0;
  const modo = split.modo.trim().toUpperCase();
  if (modo !== 'TAXA_PLATAFORMA' && modo !== 'TAXA_PERCENTUAL') return 0;
  const retencao = Math.min(Math.round(valorCentavos * (split.percentualBps / 10_000)), valorCentavos - 1);
  return retencao > 0 ? retencao : 0;
}

function abateDaMensalidade(split: SplitDaConsultoria | null): boolean {
  return !!split && split.percentualBps > 0 && split.modo.trim().toUpperCase() === 'ABATER_MENSALIDADE';
}

export function taxaDaForma(taxas: readonly TaxaDoAsaas[], forma: FormaDeRecebimento): TaxaDoAsaas | null {
  return taxas.find((t) => t.codigo === forma) ?? null;
}

/** Simula uma forma; valor que não é inteiro positivo em centavos não simula (nulo). */
export function simularForma(valorCentavos: number, forma: FormaDeRecebimento, taxas: readonly TaxaDoAsaas[], split: SplitDaConsultoria | null): SimulacaoDaForma | null {
  if (!Number.isSafeInteger(valorCentavos) || valorCentavos <= 0) return null;
  const taxa = taxaDaForma(taxas, forma);
  const retencaoCentavos = retencaoDaPlataformaCentavos(valorCentavos, split);
  const taxaCentavos = taxa ? taxaDoAsaasCentavos(valorCentavos, taxa) : null;
  return {
    forma,
    valorCobradoCentavos: valorCentavos,
    taxaDoAsaasCentavos: taxaCentavos,
    retencaoCentavos,
    abatimentoNaMensalidade: abateDaMensalidade(split),
    voceRecebeCentavos: taxaCentavos === null ? null : Math.max(0, valorCentavos - taxaCentavos - retencaoCentavos),
    prazoDias: taxa?.prazoDias ?? null,
  };
}

/** Todas as formas da folha, na ordem, para um valor. */
export function simularTodas(valorCentavos: number, taxas: readonly TaxaDoAsaas[], split: SplitDaConsultoria | null): SimulacaoDaForma[] {
  return FORMAS_DE_RECEBIMENTO.flatMap(({ forma }) => simularForma(valorCentavos, forma, taxas, split) ?? []);
}

/** Percentual em palavras: 2990 → "2,99%", 2995 → "2,995%", 0 → "0%". */
export function percentualParaTela(milesimos: number): string {
  const inteiro = Math.floor(milesimos / 1000);
  const frac = String(milesimos % 1000).padStart(3, '0').replace(/0+$/, '');
  return `${inteiro}${frac ? `,${frac}` : ''}%`;
}

/** "R$ 0,49 + 2,99%", "R$ 1,99", "2,99%"; taxa zerada é "Sem taxa". */
export function taxaParaTela(taxa: Pick<TaxaDoAsaas, 'valorFixoCentavos' | 'percentualMilesimos'> | null): string {
  if (!taxa) return SEM_DADO;
  const partes = [taxa.valorFixoCentavos > 0 ? centavosParaTela(taxa.valorFixoCentavos) : null, taxa.percentualMilesimos > 0 ? percentualParaTela(taxa.percentualMilesimos) : null].filter(Boolean);
  return partes.length ? partes.join(' + ') : 'Sem taxa';
}

/** Prazo em palavras; nulo é "—" (o operador ainda não informou). */
export function prazoParaTela(prazoDias: number | null | undefined): string {
  if (prazoDias === null || prazoDias === undefined || !Number.isInteger(prazoDias) || prazoDias < 0) return SEM_DADO;
  if (prazoDias === 0) return 'Na hora';
  return prazoDias === 1 ? '1 dia' : `${prazoDias} dias`;
}
