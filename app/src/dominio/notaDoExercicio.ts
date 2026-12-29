/**
 * Regra de nota do exercício (D5): o aluno escreve uma nota por exercício e dia, o treinador lê. Texto de até 300 contado
 * depois do strip (o servidor conta code points e o app, UTF-16: o app é o mais restrito, nunca deixa passar o que o
 * servidor recusaria); `\u0000` sai (o Postgres não o guarda e o registro viraria falha para sempre); em branco = apagar
 * a nota. A nota é dado do aluno: nunca em log, aviso nem mensagem de erro (os textos daqui não a repetem).
 */

export const NOTA_MAXIMA = 300;
/** Perto do limite o contador chama atenção (mesma folga do comentário da comunidade). */
export const NOTA_PERTO_DO_LIMITE = 270;

/** Texto sem `\u0000` nem espaços nas pontas; em branco vira `null` (= apagar a nota). */
export function normalizarNota(texto: string | null | undefined): string | null {
  const limpo = (texto ?? '').replace(/\u0000/g, '').trim();
  return limpo === '' ? null : limpo;
}

export type ValidacaoDaNota = { valida: true; texto: string | null } | { valida: false; problema: string };

/** Confere a nota antes de gravar; `texto: null` = apagar. */
export function validarNota(texto: string | null | undefined): ValidacaoDaNota {
  const normal = normalizarNota(texto);
  if (normal !== null && normal.length > NOTA_MAXIMA) return { valida: false, problema: `A nota pode ter até ${NOTA_MAXIMA} caracteres.` };
  return { valida: true, texto: normal };
}

/** "12/300": o que o aluno digitou (sem normalizar: é o que o campo tem). */
export const contadorDaNota = (texto: string): string => `${texto.length}/${NOTA_MAXIMA}`;

/** O contador pede atenção: perto do limite ou acima dele. */
export const notaPertoDoLimite = (texto: string): boolean => texto.length >= NOTA_PERTO_DO_LIMITE;

/**
 * "Visto" que o aluno vê na própria nota: o instante em que o treinador abriu o treino com ela, só se a nota do aparelho é a
 * mesma que o servidor tem (editada depois e ainda não enviada, ou apagada, não mostra "Visto" velho). Sem dado do servidor, nulo.
 */
export function vistoDaNota(
  textoDoAparelho: string | null | undefined,
  doServidor: { texto: string | null; vistoEm?: string | null } | null | undefined,
): string | null {
  if (!doServidor?.vistoEm) return null;
  const local = normalizarNota(textoDoAparelho);
  return local !== null && local === normalizarNota(doServidor.texto) ? doServidor.vistoEm : null;
}

/** Chave natural da nota no servidor (versão do plano, exercício do plano e dia; o aluno é o da sessão). */
export const chaveDaNota = (n: { planoVersaoId: string; exercicioUid: string; data: string }): string =>
  `${n.planoVersaoId}|${n.exercicioUid}|${n.data}`;

/**
 * As notas de um exercício da biblioteca por data, para marcar o ponto no Progresso. A do aparelho vale sobre a do servidor
 * da mesma chave, inclusive apagada (texto nulo). Dois treinos no mesmo dia com nota: os textos juntos.
 */
export function notasPorData<N extends { planoVersaoId: string; exercicioUid: string; exercicioId: string | null; data: string; texto: string | null }>(
  exercicioId: string,
  doServidor: readonly N[],
  doAparelho: readonly Pick<N, 'planoVersaoId' | 'exercicioUid' | 'exercicioId' | 'data' | 'texto'>[],
): ReadonlyMap<string, string> {
  const fundidas = new Map([...doServidor, ...doAparelho].map((n) => [chaveDaNota(n), n]));
  const porData = new Map<string, string>();
  for (const n of fundidas.values()) {
    if (n.exercicioId !== exercicioId || !n.texto) continue;
    const outra = porData.get(n.data);
    porData.set(n.data, outra ? `${outra} · ${n.texto}` : n.texto);
  }
  return porData;
}

/** Uma "última vez": a nota mais recente do exercício da biblioteca. */
export interface UltimaNota {
  exercicioId: string;
  data: string;
  texto: string;
}

/**
 * A nota da última vez do exercício, entre as do servidor (cache de `GET .../ultimas`) e as do aparelho (que ainda podem
 * não ter ido). `antesDe` (exclusivo) deixa a nota do próprio dia de fora. Mesma data: a do aparelho vale (é a mais
 * recente). Nota apagada no aparelho (texto nulo) esconde a do servidor daquela data. Sem `exercicioId` (exercício livre) não casa.
 */
export function ultimaNotaDoExercicio(
  exercicioId: string | null | undefined,
  doServidor: readonly UltimaNota[],
  doAparelho: readonly { exercicioId: string | null; data: string; texto: string | null }[],
  antesDe?: string,
): { data: string; texto: string } | null {
  if (!exercicioId) return null;
  const dentro = (data: string) => antesDe === undefined || data < antesDe;
  const local = doAparelho.filter((n) => n.exercicioId === exercicioId && dentro(n.data));
  const apagadas = new Set(local.filter((n) => n.texto === null).map((n) => n.data));
  const candidatas = [
    ...local.filter((n): n is { exercicioId: string | null; data: string; texto: string } => n.texto !== null),
    ...doServidor.filter((n) => n.exercicioId === exercicioId && dentro(n.data) && !apagadas.has(n.data)),
  ];
  let melhor: { data: string; texto: string } | null = null;
  for (const n of candidatas) if (!melhor || n.data > melhor.data) melhor = { data: n.data, texto: n.texto };
  return melhor;
}
