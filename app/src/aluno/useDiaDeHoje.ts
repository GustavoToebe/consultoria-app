import { useEffect, useState } from 'react';
import { AppState } from 'react-native';

import { hojeEmBrasilia } from '../dominio/financeiro';
import { diaDeHojeEmBrasilia } from '../dominio/variacoesDaDieta';

/** De quanto em quanto tempo o dia é relido com a tela aberta (a virada da meia-noite de Brasília). */
const RELER_A_CADA_MS = 60_000;

/** Relê o dia a cada minuto e quando o app volta para a frente (`AppState` `active`): a tela troca sozinha na virada do dia. */
function useRelido<T>(ler: () => T): T {
  const [valor, setValor] = useState(ler);
  useEffect(() => {
    const reler = () => setValor(ler());
    const intervalo = setInterval(reler, RELER_A_CADA_MS);
    const app = AppState.addEventListener('change', (s) => { if (s === 'active') reler(); });
    return () => { clearInterval(intervalo); app.remove(); };
  }, [ler]);
  return valor;
}

const lerData = () => hojeEmBrasilia();
const lerDia = () => diaDeHojeEmBrasilia();

/** A data de hoje em Brasília (AAAA-MM-DD), para o cartão da atualização. */
export const useHojeEmBrasilia = (): string => useRelido(lerData);

/** Dia da semana de hoje (1 = segunda ... 7 = domingo) pela data de Brasília, para a dieta por dia. */
export const useDiaDeHojeEmBrasilia = (): number => useRelido(lerDia);
