import { ErroApi } from '@plataforma/web';

/**
 * A rota nova ainda não existe neste servidor? (D13: o APK vai antes do deploy.) 404, 405, 501 e 503 não são recusa do
 * registro: a fila fica como está e tenta de novo mais tarde, sem travar as outras filas nem mostrar erro. Falta de rede
 * (status 0) e os outros 5xx seguem o caminho de sempre (`semConexao`).
 */
export function ehRotaNovaIndisponivel(erro: unknown): boolean {
  return erro instanceof ErroApi && !erro.semConexao && [404, 405, 501, 503].includes(erro.status);
}
