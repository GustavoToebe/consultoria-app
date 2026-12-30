import type { PeriodoDoPlano, SituacaoDaCobranca, SituacaoDaContratacao } from '../api/financeiroTipos';
import { dataParaTela } from './formatos';

/**
 * Regras da aba Ficha do aluno › Dados (23/11, `docs/planos/ficha-do-aluno-dados.md`): último login, vigência e valor do
 * plano contratado, e as últimas cobranças (os cuidados de saúde estão em `cuidados.ts`). Sem React e sem relógio escondido:
 * o "hoje" vem por argumento (padrão, Brasília) ou da própria API (`diasRestantesVigencia`).
 */

// ---- Acesso ao app ----

// ---- Plano contratado ----

const POR_PERIODO: Record<PeriodoDoPlano, string> = {
  MENSAL: 'por mês', TRIMESTRAL: 'por trimestre', SEMESTRAL: 'por semestre', ANUAL: 'por ano', PARCELA_UNICA: 'em parcela única',
};

/** O que acompanha o valor em destaque ("R$ 997,00 por trimestre"). Parcela única não é "por" nada. */
export const valorPorPeriodo = (p: PeriodoDoPlano | null | undefined): string | null => (p ? POR_PERIODO[p] ?? null : null);

/** "Periodicidade: Trimestral" some quando o nome do plano já é a periodicidade ("Trimestral"), sem diferença de caixa. */
export function repeteAPeriodicidade(planoNome: string | null | undefined, rotuloDaPeriodicidade: string): boolean {
  const normal = (t: string) => t.trim().toLocaleLowerCase('pt-BR');
  return !!planoNome && normal(planoNome) === normal(rotuloDaPeriodicidade);
}

/** A partir de quantos dias restantes a vigência passa a âmbar (pedido de 23/11). A renovação pelo WhatsApp segue a janela da API. */
export const DIAS_PARA_AVISAR_VIGENCIA = 15;

export type TomDaVigencia = 'neutro' | 'atencao';

export interface VigenciaNaTela {
  inicio: string;
  termino: string;
  /** De 0 a 1: quanto do período já passou (a barra, decorativa). */
  fracao: number;
  /** "92 dias restantes", "1 dia restante", "Termina hoje", "Encerrado em 19/10/2026". */
  restantes: string;
  tom: TomDaVigencia;
  /** O texto equivalente da barra, para o leitor de tela. */
  falado: string;
}

const diasEntre = (de: string, ate: string) => Math.round((Date.parse(ate.slice(0, 10)) - Date.parse(de.slice(0, 10))) / 86_400_000);
const dias = (n: number) => `${n} ${n === 1 ? 'dia' : 'dias'}`;

/**
 * Quem mostra a vigência (Gustavo, 23/11): só a contratação ATIVA de período maior que um mês. O mensal não (o ciclo é o
 * próprio mês e o "Vence todo dia N" já diz tudo); pausada e encerrada também não, porque o término que a API devolve para
 * elas sai da âncora antiga e não significa nada para o aluno.
 */
export const mostraVigencia = (periodicidade: PeriodoDoPlano | null | undefined, situacao: SituacaoDaContratacao): boolean =>
  situacao === 'ATIVA' && !!periodicidade && periodicidade !== 'MENSAL';

/**
 * Vigência da contratação: datas, dias restantes e o tom. Os dias restantes são os da API (`diasRestantesVigencia`, que
 * também decide se acabou); a tela não recalcula o "hoje". Faltando 15 dias ou menos, âmbar; neutro no resto. Só a parcela
 * única passa do término (o ciclo dela não se renova): vira "Encerrado em dd/mm/aaaa", em âmbar (23/11: o estado de plano
 * encerrado não some, e não é alarme). Fora do `mostraVigencia`, sem término ou sem os dias, não há vigência (o bloco some).
 */
export function vigenciaDaContratacao(c: {
  periodicidade: PeriodoDoPlano | null | undefined; situacao: SituacaoDaContratacao; inicio: string; terminoVigencia?: string | null; diasRestantesVigencia?: number | null;
}): VigenciaNaTela | null {
  const termino = c.terminoVigencia;
  const restantes = c.diasRestantesVigencia;
  if (!mostraVigencia(c.periodicidade, c.situacao) || !termino || restantes == null || !c.inicio) return null;
  const total = diasEntre(c.inicio, termino);
  const fracao = total > 0 ? Math.min(1, Math.max(0, (total - restantes) / total)) : 1;
  const texto = restantes < 0 ? `Encerrado em ${dataParaTela(termino)}`
    : restantes === 0 ? 'Termina hoje'
      : `${dias(restantes)} ${restantes === 1 ? 'restante' : 'restantes'}`;
  const tom: TomDaVigencia = restantes <= DIAS_PARA_AVISAR_VIGENCIA ? 'atencao' : 'neutro';
  const de = dataParaTela(c.inicio);
  const ate = dataParaTela(termino);
  return { inicio: de, termino: ate, fracao, restantes: texto, tom, falado: `Vigência de ${de} a ${ate}: ${texto.toLocaleLowerCase('pt-BR')}` };
}

/** As cobranças à vista no cartão: as mais recentes por vencimento (as outras ficam em "Ver todas no Financeiro"). */
export const COBRANCAS_NA_FICHA = 3;

/** Cancelada e estornada não contam mais: no cartão tomariam a vaga das mensalidades valendo (reclamação de 09/12). */
const FORA_DO_CARTAO: readonly SituacaoDaCobranca[] = ['CANCELADA', 'ESTORNADA'];

export function ultimasCobrancas<T extends { vencimento: string; situacao: SituacaoDaCobranca }>(lista: readonly T[], quantas: number = COBRANCAS_NA_FICHA): T[] {
  return lista.filter((c) => !FORA_DO_CARTAO.includes(c.situacao)).sort((a, b) => b.vencimento.localeCompare(a.vencimento)).slice(0, quantas);
}

/** Observação longa (mais de duas linhas prováveis): a tela corta em duas e oferece o texto inteiro. Heurística, sem medir. */
export const observacaoLonga = (texto: string): boolean => texto.length > 140 || texto.includes('\n');
