/** Cópia dos dados no app de computador que ninguém usa há este tempo sai do disco, se nada esperar envio. */
export const DIAS_SEM_USO_DA_COPIA = 90;

/** Instantes em ms. Nulo = não deu para saber, e aí a cópia fica. */
export function copiaSemUsoDeveSair({ ultimoUso, agoraPc, agoraServidor, esperandoEnvio }: {
  ultimoUso: number | null;
  agoraPc: number;
  /** Hora do servidor: o relógio do PC sozinho nunca apaga. */
  agoraServidor: number | null;
  esperandoEnvio: boolean | null;
}): boolean {
  if (esperandoEnvio !== false || ultimoUso === null || agoraServidor === null) return false;
  // O menor dos dois relógios: um adiantado não apaga sem o outro concordar. `NaN` em qualquer um dá falso.
  return Math.min(agoraPc, agoraServidor) - ultimoUso >= DIAS_SEM_USO_DA_COPIA * 86_400_000;
}
