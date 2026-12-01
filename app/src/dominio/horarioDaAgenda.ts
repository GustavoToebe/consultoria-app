/**
 * O horário de compromisso e evento, escrito e falado, o mesmo em todo lugar (agenda: formato da hora, 01/12;
 * `docs/planos/agenda-hora-01-12.md`): a lista do Início, a agenda completa, o balão e os detalhes, o Início do aluno. Escrito:
 * "02:00 – 03:00" (travessão de intervalo com espaços, na fonte normal com algarismos tabulares, quem desenha aplica);
 * sem fim, só o início ("02:00"); passando da meia-noite, só o texto ("23:00 – 00:30", o dia seguinte não é indicado).
 * Falado (nome acessível): "das 2h às 3h", "das 14h30 às 15h". Só apresentação: as horas chegam prontas (HH:MM de Brasília).
 * Módulo folha, sem imports: `agendaPresencial` e `agendaLegivel` dependem dele.
 */

/** Entre o início e o fim: espaço, travessão de intervalo (U+2013), espaço. */
export const SEPARADOR_DO_INTERVALO = ' – ';

/** "02:00 – 03:00"; sem fim, "02:00". */
export function textoDoIntervalo(hora: string, horaFim?: string | null): string {
  return horaFim ? `${hora}${SEPARADOR_DO_INTERVALO}${horaFim}` : hora;
}

/** "09:00" vira "9h"; "09:30", "9h30". Texto que não é hora fica como veio. */
function horaPorExtenso(hhmm: string): string {
  const m = /^(\d{1,2}):(\d{2})/.exec(hhmm);
  if (!m) return hhmm;
  return `${Number(m[1])}h${m[2] === '00' ? '' : m[2]}`;
}

/** "a" concorda com a hora: a 0h e a 1h são singular ("à 1h", "da 1h"), as outras plural ("às 9h", "das 9h"). */
const singular = (hhmm: string) => /^0?[01]:/.test(hhmm);

/** Minutos desde a meia-noite de "HH:MM"; `null` quando o texto não é hora. */
function minutosDoDia(hhmm: string): number | null {
  const m = /^(\d{1,2}):(\d{2})/.exec(hhmm);
  return m ? Number(m[1]) * 60 + Number(m[2]) : null;
}

/**
 * O horário falado: "das 9h às 10h" quando há fim e "às 9h" (ou "à 1h") quando não há. Fim igual ou antes do início acrescenta
 * " do dia seguinte" ("das 23h à 0h30 do dia seguinte"): só o nome acessível diz, como decidido na D18 (03/11); o texto
 * escrito não indica.
 */
export function intervaloPorExtenso(hora: string, horaFim?: string | null): string {
  if (!horaFim) return `${singular(hora) ? 'à' : 'às'} ${horaPorExtenso(hora)}`;
  const inicio = minutosDoDia(hora);
  const fim = minutosDoDia(horaFim);
  const diaSeguinte = inicio !== null && fim !== null && fim <= inicio ? ' do dia seguinte' : '';
  return `${singular(hora) ? 'da' : 'das'} ${horaPorExtenso(hora)} ${singular(horaFim) ? 'à' : 'às'} ${horaPorExtenso(horaFim)}${diaSeguinte}`;
}
