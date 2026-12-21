import type { AlimentoRequest, UnidadeAlimento } from '../api/tipos';
import { kcalDosMacros } from './kcalDosMacros';

/**
 * Regras do "Criar alimento" da montagem da dieta (`docs/planos/criar-alimento-18-12.md`): a base dos valores (100 g, a
 * porção da embalagem ou a unidade), a conversão para 100 g, o aviso de kcal × macros e o que falta para salvar.
 * Número vem de `numeroDaTela`: `null` = vazio, `undefined` = texto que não é número.
 */
export type BaseDosValores = 'cem' | 'porcao' | 'unidade';
type Numero = number | null | undefined;

/** Teto de kcal, macros e fibra, o mesmo do DTO da API (`@DecimalMax("99999")`, 2 casas). */
export const NUTRIENTE_MAXIMO = 99999;
/** Medida caseira: nome até 40 e peso até 9.999,99 (`BibliotecaService.medidasCaseiras`). */
export const NOME_DA_MEDIDA_MAXIMO = 40;
const PESO_DA_MEDIDA_MAXIMO = 9999.99;

export interface CamposDoAlimento {
  nome: string;
  base: BaseDosValores;
  /** Gramas da porção da embalagem (base `porcao`). */
  porcao: Numero;
  /** Gramas de uma unidade (base `unidade`). */
  pesoDaUnidade: Numero;
  kcal: Numero;
  proteina: Numero;
  carboidrato: Numero;
  gordura: Numero;
  fibra: Numero;
  /** Medida caseira opcional ("colher de sopa" = 15 g); só vale com base em g ou ml. */
  medida: { nome: string; gramas: Numero };
}

/** A base do item manual que vai para a biblioteca: os valores são os da quantidade do item, sem conversão. */
export interface BaseDoItem { quantidade: number | null; unidade: UnidadeAlimento }

const duasCasas = (v: number) => Math.round(v * 100) / 100;
const positivo = (v: Numero): v is number => typeof v === 'number' && Number.isFinite(v) && v > 0;
const naFaixa = (v: Numero) => v === null || (typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= NUTRIENTE_MAXIMO);

/** Multiplicador que leva o valor digitado à base gravada: 100/porção na porção da embalagem; 1 nas outras. Nulo sem porção válida. */
export function fatorDaBase(c: Pick<CamposDoAlimento, 'base' | 'porcao'>, item?: BaseDoItem): number | null {
  if (item || c.base !== 'porcao') return 1;
  return positivo(c.porcao) ? 100 / c.porcao : null;
}

/** Calorias digitadas ou, vazias, a conta pelos macros (4/4/9); na base digitada, sem converter. */
export function kcalDoFormulario(c: Pick<CamposDoAlimento, 'kcal' | 'proteina' | 'carboidrato' | 'gordura'>): number | null {
  if (c.kcal !== null) return typeof c.kcal === 'number' ? c.kcal : null;
  return kcalDosMacros(c.proteina ?? null, c.carboidrato ?? null, c.gordura ?? null);
}

/**
 * As calorias digitadas e a conta pelos macros diferem muito: mais de 10 kcal **e** mais de 15% da conta (o rótulo
 * arredonda e a fibra e o álcool não entram no 4/4/9; diferença pequena não é erro). Sem um dos lados, não avisa.
 */
export function kcalDivergeDosMacros(c: Pick<CamposDoAlimento, 'kcal' | 'proteina' | 'carboidrato' | 'gordura'>): boolean {
  const estimada = kcalDosMacros(c.proteina ?? null, c.carboidrato ?? null, c.gordura ?? null);
  if (typeof c.kcal !== 'number' || estimada === null) return false;
  const diferenca = Math.abs(c.kcal - estimada);
  return diferenca > 10 && diferenca > estimada * 0.15;
}

const usaMedida = (c: CamposDoAlimento, item?: BaseDoItem) => (item ? item.unidade !== 'un' : c.base !== 'unidade');

/**
 * Por que o Salvar está apagado, numa frase ("Falta: calorias", "Confira: proteína"); nulo = pode salvar. Mínimo: nome,
 * a base (peso da porção ou da unidade) e as calorias ou os três macros. Medida caseira pela metade conta como falta.
 */
export function motivoParaSalvar(c: CamposDoAlimento, item?: BaseDoItem): string | null {
  const falta: string[] = [];
  const confira: string[] = [];
  if (!c.nome.trim()) falta.push('nome');
  if (item && !positivo(item.quantidade)) falta.push('quantidade do item');
  if (!item && c.base === 'porcao') {
    if (c.porcao === null) falta.push('peso da porção'); else if (!positivo(c.porcao)) confira.push('peso da porção');
  }
  if (!item && c.base === 'unidade') {
    if (c.pesoDaUnidade === null) falta.push('peso da unidade'); else if (!positivo(c.pesoDaUnidade)) confira.push('peso da unidade');
  }
  const nutrientes = [['calorias', c.kcal], ['proteína', c.proteina], ['carboidrato', c.carboidrato], ['gordura', c.gordura], ['fibra', c.fibra]] as const;
  for (const [nome, v] of nutrientes) if (!naFaixa(v)) confira.push(nome);
  if (c.kcal === null && kcalDoFormulario(c) === null && naFaixa(c.proteina) && naFaixa(c.carboidrato) && naFaixa(c.gordura)) falta.push('calorias');
  if (usaMedida(c, item)) {
    const temNome = !!c.medida.nome.trim();
    if (temNome && c.medida.gramas === null) falta.push('peso da medida');
    else if (c.medida.gramas !== null && (!positivo(c.medida.gramas) || c.medida.gramas > PESO_DA_MEDIDA_MAXIMO)) confira.push('peso da medida');
    else if (!temNome && c.medida.gramas !== null) falta.push('nome da medida');
  }
  // Na porção, o valor convertido para 100 g também precisa caber no teto da API (porção de 0,1 g estoura).
  const fator = fatorDaBase(c, item);
  if (fator !== null && fator !== 1 && !confira.length) {
    const kcal = kcalDoFormulario(c);
    for (const [nome, v] of [['calorias', kcal], ...nutrientes.slice(1)] as const) {
      if (typeof v === 'number' && duasCasas(v * fator) > NUTRIENTE_MAXIMO) confira.push(nome);
    }
  }
  if (falta.length) return `Falta: ${falta.join(', ')}`;
  return confira.length ? `Confira: ${confira.join(', ')}` : null;
}

/**
 * Os valores que a API grava (só chamar com `motivoParaSalvar` nulo): na porção da embalagem, convertidos para 100 g e
 * arredondados a 2 casas (a API recusa mais); na unidade, por 1 un com o peso; no item manual, na quantidade do item.
 * As calorias vazias vão pela conta dos macros. Vazio continua nulo (nunca zero).
 */
export function valoresDoAlimento(c: CamposDoAlimento, item?: BaseDoItem): Pick<AlimentoRequest,
  'baseQuantidade' | 'baseUnidade' | 'kcal' | 'proteina' | 'carboidrato' | 'gordura' | 'fibra' | 'gramasPorUnidade' | 'medidasCaseiras'> {
  const fator = fatorDaBase(c, item) ?? 1;
  const converter = (v: Numero) => (typeof v === 'number' ? duasCasas(v * fator) : null);
  const medida = usaMedida(c, item) && c.medida.nome.trim() && positivo(c.medida.gramas)
    ? [{ nome: c.medida.nome.trim(), quantidade: duasCasas(c.medida.gramas) }] : [];
  return {
    baseQuantidade: item ? item.quantidade : c.base === 'unidade' ? 1 : 100,
    baseUnidade: item ? item.unidade : c.base === 'unidade' ? 'un' : 'g',
    kcal: converter(kcalDoFormulario(c)),
    proteina: converter(c.proteina),
    carboidrato: converter(c.carboidrato),
    gordura: converter(c.gordura),
    fibra: converter(c.fibra),
    gramasPorUnidade: !item && c.base === 'unidade' && positivo(c.pesoDaUnidade) ? duasCasas(c.pesoDaUnidade) : null,
    medidasCaseiras: medida,
  };
}
