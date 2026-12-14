import type { ConteudoTreino } from '../api/tipos';
import { comUidsNovos } from './editorTreino';
import { MAXIMO_DE_SEMANAS, semanaValida } from './semanasDoTreino';

/**
 * "+ Adicionar semana": o plano sem separação vira a Semana 1 e a nova semana nasce como cópia da semana `i` (a que está
 * aberta), com uids novos (o registro do aluno é por uid). No máximo `MAXIMO_DE_SEMANAS`: além disso, devolve o mesmo.
 */
export function adicionarSemana(c: ConteudoTreino, i: number): ConteudoTreino {
  const semanas = c.semanas?.length ? c.semanas : [{ sessoes: c.sessoes ?? [] }];
  if (semanas.length >= MAXIMO_DE_SEMANAS) return c;
  const origem = semanas[semanaValida(c, i)]?.sessoes ?? [];
  const copia = comUidsNovos({ ...c, semanas: undefined, sessoes: origem }).sessoes;
  return { ...c, sessoes: [], semanas: [...semanas, { sessoes: copia }] };
}
