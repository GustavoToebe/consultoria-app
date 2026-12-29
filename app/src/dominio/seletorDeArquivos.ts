/**
 * Web: o navegador responde "cancelado" tanto para quem fecha o seletor quanto para o seletor que nem abriu (hotfix de
 * 28/12). Só dá para dizer que não abriu quando o cancelamento veio quase na hora e a página nunca saiu da frente.
 */
export const CANCELAMENTO_NA_HORA_MS = 1000;

export const MENSAGEM_SELETOR_NAO_ABRIU = 'A galeria não abriu neste aparelho.';

/** `saiuDaFrente`: a página perdeu o foco ou a visibilidade entre o toque e o cancelamento. */
export function seletorNaoAbriu({ ms, saiuDaFrente }: { ms: number; saiuDaFrente: boolean }): boolean {
  return !saiuDaFrente && ms < CANCELAMENTO_NA_HORA_MS;
}
