import { ehDesktop } from '../plataforma/ambiente';
import { asyncStorage } from './armazenamento';
import { criarRepositorioDesktop } from './repositorioDesktop';
import { RepositorioChaveValor, type RepositorioLocal } from './repositorioLocal';

/**
 * Web: chave-valor (localStorage). O SQLite na web exige cabeçalhos COOP/COEP e WASM; fica só no celular.
 * Desktop (Tauri): SQLite protegido com AES-256-GCM via comandos `banco_kv_*`.
 */
export function abrirRepositorio(usuarioId: string, novoId: () => string): RepositorioLocal {
  if (ehDesktop()) {
    return criarRepositorioDesktop(usuarioId, novoId);
  }
  return new RepositorioChaveValor(asyncStorage, usuarioId, novoId);
}
