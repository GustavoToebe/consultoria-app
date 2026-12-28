import type { AnilhaNoSuporte } from './aparelho';
import { cargaDasPlacas, erroDasPlacas, placasExatas, textoDasPlacas } from './cargaEmPlacas';
import {
  erroDaCargaExtra, kgParaTela, mudancaDaMontagem, somaDasAnilhas, textoDaCargaExtra, textoDoComponente,
  type CargaExtra, type ComponenteDigitado, type UnidadeDeCarga,
} from './unidadeDeCarga';

/** O que gravar na série: a carga em kg, a composição e, em placas, quantas são a base (senão nulo). */
export interface MudancaDaCarga {
  carga: number | null;
  cargaExtra: CargaExtra | null;
  placas: number | null;
}

/** A base (ou as placas) e o adicional na tela, digitado ou somado de `anilhas` (nulo = digitado). */
export interface CargaDigitada {
  placas: number | null;
  base: ComponenteDigitado;
  adicional: ComponenteDigitado;
  anilhas: AnilhaNoSuporte[] | null;
}

/**
 * Os campos a partir do que a série tem. `valor` é a carga de agora em kg ou, com `pesoDaPlacaKg` (série em placas), quantas
 * placas; sem composição ela vira a base, com o adicional vazio.
 */
export function cargaDigitada(valor: number | null, cargaExtra: CargaExtra | null, unidade: UnidadeDeCarga, pesoDaPlacaKg: number | null = null): CargaDigitada {
  const emPlacas = pesoDaPlacaKg != null;
  return {
    placas: emPlacas ? valor : null,
    base: cargaExtra ? cargaExtra.base : { valor: emPlacas ? null : kgParaTela(valor, unidade), unidade },
    adicional: cargaExtra ? cargaExtra.adicional : { valor: null, unidade },
    anilhas: cargaExtra?.anilhas ?? null,
  };
}

/** A mesma carga sem o adicional ("Tirar montagem", "Remover carga extra"). */
export const semAdicional = (c: CargaDigitada): CargaDigitada => ({ ...c, adicional: { ...c.adicional, valor: null }, anilhas: null });

/** O que os campos dizem: o adicional de agora, o erro, se falta a base e o que gravar (nulo enquanto não dá para gravar). */
export function leituraDaCarga(c: CargaDigitada, pesoDaPlacaKg: number | null = null): {
  adicional: ComponenteDigitado; erro: string | null; faltaABase: boolean; mudanca: MudancaDaCarga | null;
} {
  const emPlacas = pesoDaPlacaKg != null;
  const base: ComponenteDigitado = emPlacas ? { valor: cargaDasPlacas(c.placas, pesoDaPlacaKg), unidade: 'kg' } : c.base;
  const adicional: ComponenteDigitado = c.anilhas ? { valor: somaDasAnilhas(c.anilhas), unidade: 'kg' } : c.adicional;
  const composta = base.valor != null && adicional.valor != null
    ? { base: { valor: base.valor, unidade: base.unidade }, adicional: { valor: adicional.valor, unidade: adicional.unidade }, ...(c.anilhas && { anilhas: c.anilhas }) }
    : null;
  const erro = (emPlacas && c.placas != null ? erroDasPlacas(c.placas, pesoDaPlacaKg) : null) ?? erroDaCargaExtra(composta);
  const m = mudancaDaMontagem(base, adicional, c.anilhas ?? undefined);
  return { adicional, erro, faltaABase: !erro && base.valor == null && adicional.valor != null, mudanca: m && { ...m, placas: emPlacas ? c.placas : null } };
}

/** "100 kg + 1,25 kg" ou, em placas, "6 placas + 2,5 kg"; `null` se a base não fecha em placas desse peso (arredondar inventaria uma carga). */
export function textoDaComposicao(c: CargaExtra, pesoDaPlacaKg: number | null = null): string | null {
  if (pesoDaPlacaKg == null) return textoDaCargaExtra(c);
  const placas = c.base.unidade === 'kg' ? placasExatas(c.base.valor, pesoDaPlacaKg) : null;
  return placas == null ? null : `${textoDasPlacas(placas)} + ${textoDoComponente(c.adicional)}`;
}

/** Os campos de uma composição a repetir (em placas, com as placas que ela vale). */
export const cargaParaRepetir = (c: CargaExtra, pesoDaPlacaKg: number | null = null): CargaDigitada => ({
  placas: pesoDaPlacaKg != null && c.base.unidade === 'kg' ? placasExatas(c.base.valor, pesoDaPlacaKg) : null,
  base: c.base, adicional: c.adicional, anilhas: c.anilhas ?? null,
});
