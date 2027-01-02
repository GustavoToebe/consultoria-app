import type { PeriodoDoPlano, PlanoResponse } from '../api/financeiroTipos';
import { centavosParaTela, SEM_DADO } from './formatos';
import { apareceNaInscricao } from './planosDaInscricao';

/**
 * Lista e modal dos planos comerciais (redesenho de 15/12, `docs/planos/planos-comerciais-redesenho-15-12.md`). Só
 * apresentação: nada aqui muda o que é salvo nem as regras do plano.
 */

/** Meses de cada periodicidade para o equivalente mensal (D1); mensal e parcela única não têm equivalente. */
export const MESES: Partial<Record<PeriodoDoPlano, number>> = { TRIMESTRAL: 3, SEMESTRAL: 6, ANUAL: 12 };

/** Valor ÷ meses da periodicidade, arredondado ao centavo; `null` no mensal, na parcela única e sem valor. */
export function equivalenteMensalCentavos(valorCentavos: number | null | undefined, periodicidade: PeriodoDoPlano): number | null {
  const meses = MESES[periodicidade];
  if (!meses || valorCentavos === null || valorCentavos === undefined || !Number.isFinite(valorCentavos)) return null;
  return Math.round(valorCentavos / meses);
}

/** "≈ R$ 249,75/mês" (trimestral, semestral, anual) ou "—" (mensal, parcela única, sem valor). */
export function textoDoEquivalenteMensal(valorCentavos: number | null | undefined, periodicidade: PeriodoDoPlano): string {
  const c = equivalenteMensalCentavos(valorCentavos, periodicidade);
  return c === null ? SEM_DADO : `≈ ${centavosParaTela(c)}/mês`;
}

const POR: Record<PeriodoDoPlano, string> = {
  MENSAL: ' / mês', TRIMESTRAL: ' / trimestre', SEMESTRAL: ' / semestre', ANUAL: ' / ano', PARCELA_UNICA: ' · parcela única',
};

/** "R$ 320,00 / mês", "R$ 2.997,00 / ano", "R$ 0,01 · parcela única". */
export const textoDoValorDoPlano = (valorCentavos: number | null | undefined, periodicidade: PeriodoDoPlano): string =>
  `${centavosParaTela(valorCentavos)}${POR[periodicidade]}`;

/** "12 meses", "1 mês" ou "Sem mínimo" (todo plano que não é mensal também: só o mensal tem mínimo). */
export function textoDoMinimoNaLista(p: Pick<PlanoResponse, 'tempoMinimoMeses'>): string {
  const n = p.tempoMinimoMeses;
  return n ? `${n} ${n === 1 ? 'mês' : 'meses'}` : 'Sem mínimo';
}

/** O que o plano inclui, como chips: "Treino" e/ou "Dieta". */
export function chipsDoQueInclui(p: Pick<PlanoResponse, 'incluiTreino' | 'incluiDieta'>): string[] {
  return [p.incluiTreino ? 'Treino' : null, p.incluiDieta ? 'Dieta' : null].filter((t): t is string => t !== null);
}

/** Valor usado para ordenar: o equivalente mensal, ou o próprio valor no mensal e na parcela única. */
const valorParaOrdenar = (p: Pick<PlanoResponse, 'valorCentavos' | 'periodicidade'>) =>
  equivalenteMensalCentavos(p.valorCentavos, p.periodicidade) ?? p.valorCentavos;

/**
 * Ordem da lista (D2): ativos antes dos arquivados; dentro deles, os que aparecem na inscrição antes dos internos; em cada
 * grupo, do menor para o maior valor mensal equivalente e, no empate, pelo nome.
 */
export function ordenarPlanos<T extends Pick<PlanoResponse, 'arquivado' | 'mostrarNaInscricao' | 'valorCentavos' | 'periodicidade' | 'nome'>>(planos: readonly T[]): T[] {
  const grupo = (p: T) => (p.arquivado ? 2 : 0) + (apareceNaInscricao(p) ? 0 : 1);
  return [...planos].sort((a, b) => grupo(a) - grupo(b)
    || valorParaOrdenar(a) - valorParaOrdenar(b)
    || a.nome.localeCompare(b.nome, 'pt-BR'));
}

// ---- Textos das explicações (4.20: o ⓘ mostra a lista com ícones; a frase corrida é a junção) ----

/** O ⓘ do cabeçalho e o estado vazio: para que servem os planos. */
export const SOBRE_OS_PLANOS = [
  'Um plano é o que o aluno contrata de você: nome, valor e periodicidade.',
  'Você contrata o plano na ficha do aluno, e as cobranças saem dele.',
  'Os planos "Na inscrição" aparecem nos links de inscrição; os internos, só para a equipe.',
  'O equivalente mensal é só para comparar: a cobrança segue a periodicidade do plano.',
  'Arquivar tira o plano das novas contratações; quem já contratou continua com as cobranças.',
  'Não é a sua assinatura do app: essa fica em Assinatura e faturas.',
] as const;

export const AJUDA_DO_VALOR = ['Valor de cada cobrança do plano.', 'Na ficha do aluno dá para combinar outro valor, com o motivo.'] as const;
export const AJUDA_DO_MINIMO = ['De 1 a 60 meses.', 'Em branco, o plano não tem mínimo.', 'Vale para as contratações feitas depois.', 'Só o plano mensal tem mínimo.'] as const;
export const AJUDA_DA_REGRA_DE_SAIDA = [
  'Lembrete do que o contrato diz sobre sair antes do mínimo.',
  'Aparece só para a equipe, ao encerrar o plano.',
  'O app não calcula multa.',
] as const;
export const AJUDA_DO_LINK_DO_PLANO = [
  'Para quem cobra por outra plataforma.',
  'O aluno abre este link no "Pagar" das mensalidades do plano, com "Link de pagamento próprio" ligado em Recebimento.',
  'Em branco, sem link.',
] as const;
export const SOBRE_A_PREVIA = [
  'É assim que o interessado vê o plano na escolha do link de inscrição.',
  'O preço só aparece nos links com "Mostrar o preço dos planos" ligado.',
  'Planos internos não aparecem na inscrição.',
] as const;

/** A frase corrida (descrição acessível do ⓘ) de uma lista de frases. */
export const fraseCorrida = (frases: readonly string[]): string => frases.join(' ');
