import { useEffect, useState } from 'react';
import { AppState } from 'react-native';

const DIA_MS = 24 * 3600 * 1000;
const FOLGA_MS = 50;

const emMinutos = (hhmm: string): number | null => {
  const m = /^(\d{1,2}):(\d{2})$/.exec(hhmm.trim());
  return m ? Number(m[1]) * 60 + Number(m[2]) : null;
};

/**
 * Quanto falta para a próxima mudança que a marcação enxerga: a meia-noite de Brasília (o dia da marcação vira) ou o minuto
 * seguinte ao horário de uma refeição de hoje (a partir dali o lembrete do que faltou passa a contá-la). UTC−3 fixo, como
 * `diaDaMarcacao`.
 */
export function msAteAProximaVirada(agora: Date, horarios: string[]): number {
  const brt = new Date(agora.getTime() - 3 * 3600 * 1000);
  const noDia = ((brt.getUTCHours() * 60 + brt.getUTCMinutes()) * 60 + brt.getUTCSeconds()) * 1000 + brt.getUTCMilliseconds();
  const proximas = horarios
    .map(emMinutos)
    .filter((m): m is number => m !== null)
    .map((m) => (m + 1) * 60_000)
    .filter((ms) => ms > noDia);
  return Math.min(DIA_MS, ...proximas) - noDia;
}

/**
 * O "agora" da marcação: relido na meia-noite de Brasília e no horário das refeições (um `setTimeout` até a próxima, refeito
 * a cada virada) e quando o app volta para a frente. A tela nunca fica presa no dia anterior; o estado só muda no callback.
 */
export function useAgoraDaMarcacao(horarios: string[]): Date {
  const [agora, setAgora] = useState(() => new Date());
  const chave = horarios.join(',');
  useEffect(() => {
    const espera = msAteAProximaVirada(agora, chave ? chave.split(',') : []);
    const relogio = setTimeout(() => setAgora(new Date()), espera + FOLGA_MS);
    return () => clearTimeout(relogio);
  }, [agora, chave]);
  useEffect(() => {
    const app = AppState.addEventListener('change', (s) => { if (s === 'active') setAgora(new Date()); });
    return () => app.remove();
  }, []);
  return agora;
}
