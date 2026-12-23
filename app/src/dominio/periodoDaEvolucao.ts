import { dataNaFaixa } from './datasValidas';
import { dataDaTela, somarDias } from './formatos';

/**
 * O período único da aba Evolução da ficha (22/12): um seletor no topo vale para todos os cartões. Regra pura: quem busca
 * recebe `de` e `ate`; quem já tem tudo (peso, avaliações, fotos) só filtra por `noPeriodo`.
 */
export type EscolhaDePeriodo = '30' | '90' | '365' | 'TUDO' | 'ESCOLHER';

export const OPCOES_DE_PERIODO: { valor: EscolhaDePeriodo; rotulo: string }[] = [
  { valor: '30', rotulo: '30 dias' },
  { valor: '90', rotulo: '90 dias' },
  { valor: '365', rotulo: '12 meses' },
  { valor: 'TUDO', rotulo: 'Tudo' },
  { valor: 'ESCOLHER', rotulo: 'Escolher período' },
];

/** 12 meses: o que a Evolução já mostrava dos exercícios, e nada recente some ao abrir a aba. */
export const PERIODO_PADRAO: EscolhaDePeriodo = '365';

/** Datas incluídas nas duas pontas (ISO). `de` nulo = desde o primeiro registro. */
export interface Periodo {
  de: string | null;
  ate: string;
}

export function periodoDaEscolha(escolha: Exclude<EscolhaDePeriodo, 'ESCOLHER'>, hoje: string): Periodo {
  return { de: escolha === 'TUDO' ? null : somarDias(hoje, -(Number(escolha) - 1)), ate: hoje };
}

/** As datas digitadas (DD/MM/AAAA) viram período só quando as duas valem e estão em ordem; o erro vai no campo culpado. */
export function periodoDigitado(de: string, ate: string, hoje: string): { periodo: Periodo | null; erroDe: string | null; erroAte: string | null } {
  const erroDaPonta = (texto: string) => {
    const iso = dataDaTela(texto);
    if (!texto || !iso) return 'Informe a data.';
    if (iso > hoje) return 'A data não pode ser futura.';
    return dataNaFaixa(iso, 'REGISTRO', hoje) ? null : 'Data muito antiga.';
  };
  const erroDe = erroDaPonta(de);
  const erroAte = erroDaPonta(ate);
  if (erroDe || erroAte) return { periodo: null, erroDe, erroAte };
  const p = { de: dataDaTela(de) as string, ate: dataDaTela(ate) as string };
  if (p.de > p.ate) return { periodo: null, erroDe: null, erroAte: 'O fim vem antes do início.' };
  return { periodo: p, erroDe: null, erroAte: null };
}

export const noPeriodo = (data: string, p: Periodo): boolean => (p.de === null || data >= p.de) && data <= p.ate;

const diasEntre = (de: string, ate: string) => Math.round((Date.parse(`${ate}T00:00:00Z`) - Date.parse(`${de}T00:00:00Z`)) / 86_400_000);

/** O período do mesmo tamanho logo antes, para comparar; "Tudo" não tem anterior. */
export function periodoAnterior(p: Periodo): Periodo | null {
  if (p.de === null) return null;
  const ate = somarDias(p.de, -1);
  return { de: somarDias(ate, -diasEntre(p.de, p.ate)), ate };
}

/** Dias por consulta: as rotas de execuções, notas e treinos concluídos aceitam até 366. */
const DIAS_POR_CONSULTA = 365;
/** shortcut: "Tudo" para depois de dois anos seguidos sem registro e vai até 10 anos; trocar se a API devolver a data do primeiro registro. */
const ANOS_VAZIOS_ATE_PARAR = 2;
const MAXIMO_DE_CONSULTAS = 10;

/**
 * Busca um período de qualquer tamanho em consultas de até um ano, da mais recente para a mais antiga, e junta tudo na
 * ordem das datas. "Tudo" (`de` nulo) volta ano a ano até parar de achar registro. O que vier fora da janela pedida cai
 * fora: nada se repete entre duas consultas.
 */
export async function buscarNoPeriodo<T extends { data: string }>(p: Periodo, buscar: (de: string, ate: string) => Promise<T[]>): Promise<T[]> {
  const partes: T[][] = [];
  let ate = p.ate;
  let vazias = 0;
  while (partes.length < MAXIMO_DE_CONSULTAS || p.de !== null) {
    const inicio = somarDias(ate, -(DIAS_POR_CONSULTA - 1));
    const de = p.de !== null && p.de > inicio ? p.de : inicio;
    const ateDaVez = ate;
    const parte = (await buscar(de, ate)).filter((x) => x.data >= de && x.data <= ateDaVez);
    partes.unshift(parte);
    vazias = parte.length ? 0 : vazias + 1;
    if (p.de !== null ? de === p.de : vazias >= ANOS_VAZIOS_ATE_PARAR) break;
    ate = somarDias(de, -1);
  }
  return partes.flat();
}

/** Parte da chave de cache que muda com o período. */
export const chaveDoPeriodo = (p: Periodo): string => `${p.de ?? 'tudo'}:${p.ate}`;

/** "21/12"; com o ano só quando não é o de `hoje` ("21/12/2025"). */
export function dataNaTabela(iso: string, hoje: string): string {
  const [a, m, d] = iso.slice(0, 10).split('-');
  return a === hoje.slice(0, 4) ? `${d}/${m}` : `${d}/${m}/${a}`;
}
