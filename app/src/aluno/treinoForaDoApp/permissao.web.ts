import type { EstadoDaPermissao } from './permissao';

/** A web não pede permissão de notificação do treino: sempre indisponível. */
export type { EstadoDaPermissao } from './permissao';
export async function lerPermissaoDeNotificacao(): Promise<EstadoDaPermissao> { return 'indisponivel'; }
export async function pedirPermissaoDeNotificacao(): Promise<EstadoDaPermissao> { return 'indisponivel'; }
export async function permissaoNuncaPedida(): Promise<boolean> { return false; }
export async function abrirConfiguracoesDoAndroid(): Promise<void> { }

const NA_WEB = {
  estado: 'indisponivel' as EstadoDaPermissao,
  atualizar: lerPermissaoDeNotificacao,
  pedir: pedirPermissaoDeNotificacao,
  abrirConfiguracoes: () => undefined,
};
export function useEstadoDaPermissao() { return NA_WEB; }
