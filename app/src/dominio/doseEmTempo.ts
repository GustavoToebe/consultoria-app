import { iniciarDescanso, relogioDoDescanso, type Descanso, type RelogioDoDescanso } from './descanso';

const SEGUNDOS = 's|seg|segs|segundos?';
/** A dose inteira: "2x" ou "2 séries de" (opcional), o tempo e "cada lado" (opcional). Nada mais pode sobrar. */
const DOSE = new RegExp(
  '^(?:\\d{1,2}\\s*[x×]\\s*(?:de\\s+)?|\\d{1,2}\\s*s[ée]ries?\\s+de\\s+)?'
  + `(?:(\\d{1,3})\\s*(?:${SEGUNDOS})|(\\d{1,2})\\s*(?:min|mins|minutos?)(?:\\s*(?:e\\s+)?(\\d{1,2})\\s*(?:${SEGUNDOS})?)?)`
  + '(?:\\s*,?\\s*\\(?(?:(?:de|em|para)\\s+)?cada\\s+lado\\)?)?\\.?$',
);

/**
 * Segundos da dose quando ela INTEIRA é um tempo claro ("30 s", "1 min 30", "2x 30 segundos cada lado"); `null` no resto:
 * faixa ("30 a 45 segundos"), repetição ("10 repetições segurando 3 segundos"), número sem unidade e qualquer texto que
 * deixe dúvida. Nunca chuta: sem certeza não há relógio, e o texto do treinador aparece de qualquer jeito.
 */
export function segundosDaDose(dose: string | null | undefined): number | null {
  const m = DOSE.exec((dose ?? '').trim().toLowerCase());
  if (!m) return null;
  const resto = Number(m[3] ?? 0);
  if (resto > 59) return null;
  const total = m[1] !== undefined ? Number(m[1]) : Number(m[2]) * 60 + resto;
  return total > 0 ? total : null;
}

/** O relógio da dose: o instante de término do descanso do treino, com a pausa. Estado próprio: o descanso não é tocado. */
export interface RelogioDaDose extends Descanso { pausadoEm?: number }

export const iniciarRelogio = (segundos: number, agora: number): RelogioDaDose => iniciarDescanso(segundos, agora);
export const pausarRelogio = (r: RelogioDaDose, agora: number): RelogioDaDose => (r.pausadoEm === undefined ? { ...r, pausadoEm: agora } : r);
/** Retomar empurra o término pelo tempo que ficou parado. */
export function retomarRelogio(r: RelogioDaDose, agora: number): RelogioDaDose {
  if (r.pausadoEm === undefined) return r;
  return { terminaEm: r.terminaEm + (agora - r.pausadoEm), duracaoMs: r.duracaoMs };
}
/** O que a tela mostra agora; pausado, o tempo fica no instante da pausa. */
export const lerRelogio = (r: RelogioDaDose, agora: number): RelogioDoDescanso => relogioDoDescanso(r, r.pausadoEm ?? agora);
