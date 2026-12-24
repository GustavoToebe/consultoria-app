import { ErroApi } from '@plataforma/web';

/** 403 de qualquer rota do aluno fora da lista quando o prazo terminou. Módulo leve: o cliente HTTP o importa. */
export const CODIGO_ACESSO_ENCERRADO = 'ACESSO_ENCERRADO';

export function ehAcessoEncerrado(erro: unknown): boolean {
  return erro instanceof ErroApi && erro.status === 403 && erro.codigo === CODIGO_ACESSO_ENCERRADO;
}
