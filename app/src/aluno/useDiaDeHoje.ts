import { useSyncExternalStore } from 'react';
import { AppState } from 'react-native';

import { hojeEmBrasilia } from '../dominio/financeiro';
import { hojeIso } from '../dominio/formatos';
import { diaDeHojeEmBrasilia } from '../dominio/variacoesDaDieta';

/**
 * Relógio do dia, um só para o app todo (um timer e um ouvinte de volta ao app). Com o React Compiler, ler o relógio no desenho
 * guarda a primeira resposta para sempre; por estes hooks a tela redesenha quando o que ela lê muda, e só então.
 */
const RELER_A_CADA_MS = 60_000;

const ouvintes = new Set<() => void>();
let desligar: (() => void) | null = null;

function assinar(avisar: () => void): () => void {
  ouvintes.add(avisar);
  if (!desligar) {
    const reler = () => ouvintes.forEach((o) => o());
    const intervalo = setInterval(reler, RELER_A_CADA_MS);
    const app = AppState.addEventListener('change', (s) => { if (s === 'active') reler(); });
    desligar = () => { clearInterval(intervalo); app.remove(); };
  }
  return () => {
    ouvintes.delete(avisar);
    if (ouvintes.size) return;
    desligar?.();
    desligar = null;
  };
}

/**
 * O que `ler` diz agora, relido a cada minuto e na volta ao app (`AppState` `active`). `ler` devolve um valor simples (texto,
 * número ou booleano): a tela só redesenha quando ele muda.
 */
export function useRelogio<T extends string | number | boolean | null>(ler: () => T): T {
  return useSyncExternalStore(assinar, ler, ler);
}

const lerData = () => hojeIso();
const lerDataEmBrasilia = () => hojeEmBrasilia();
const lerDia = () => diaDeHojeEmBrasilia();
const lerMinuto = () => Math.floor(Date.now() / 60_000) * 60_000;

/** A data de hoje no fuso do aparelho (AAAA-MM-DD). */
export const useHojeIso = (): string => useRelogio(lerData);

/** A data de hoje em Brasília (AAAA-MM-DD). */
export const useHojeEmBrasilia = (): string => useRelogio(lerDataEmBrasilia);

/** Dia da semana de hoje (1 = segunda ... 7 = domingo) pela data de Brasília, para a dieta por dia. */
export const useDiaDeHojeEmBrasilia = (): number => useRelogio(lerDia);

/** O começo do minuto de agora (ms), para quem compara com um instante. */
export const useMinuto = (): number => useRelogio(lerMinuto);
