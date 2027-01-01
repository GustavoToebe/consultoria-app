import { midiaSoNaAba } from './arquivoDeMidia.web';
import { transacionar } from './bancoDoNavegador';
import type { RascunhoGuardado } from './depositoDeRascunhos';
import { DIAS_FILA_RETIDA } from './repositorioLocal';

/**
 * Web: IndexedDB `treinos-campeonato`, um registro por dono e campeonato (nunca `localStorage`: tem o vídeo do aluno).
 * Banco próprio porque a conciliação da mídia do treino (`arquivoDeMidia.web`) apaga do dela o que não está na fila. No
 * computador compartilhado nada fica no disco, nem o que foi gravado antes de o modo ser ligado. Falha aqui nunca impede o
 * envio: o rascunho segue na memória da aba.
 */
const noDeposito = <T>(modo: IDBTransactionMode, usar: (deposito: IDBObjectStore) => IDBRequest<T> | void) =>
  transacionar('treinos-campeonato', 'rascunhos', modo, usar);
const chave = (usuarioId: string, desafioId: string) => `${usuarioId}|${desafioId}`;

const apagarOnde = (deposito: IDBObjectStore, sai: (r: RascunhoGuardado) => boolean): void => {
  const pedido = deposito.openCursor();
  pedido.onsuccess = () => {
    const cursor = pedido.result;
    if (!cursor) return;
    if (sai(cursor.value as RascunhoGuardado)) cursor.delete();
    cursor.continue();
  };
};

export async function gravarNoDeposito(r: RascunhoGuardado): Promise<void> {
  const compartilhado = await midiaSoNaAba();
  await noDeposito('readwrite', (d) => {
    if (compartilhado) d.delete(chave(r.usuarioId, r.desafioId));
    else d.put(r, chave(r.usuarioId, r.desafioId));
  });
}

export async function lerDoDeposito(usuarioId: string): Promise<RascunhoGuardado[]> {
  if (await midiaSoNaAba()) {
    await esvaziarDeposito();
    return [];
  }
  const todos = await noDeposito<RascunhoGuardado[]>('readonly', (d) => d.getAll());
  return (todos ?? []).filter((r) => r.usuarioId === usuarioId);
}

/** Sem `desafioId`, tudo do usuário. Rejeita quando não apaga. */
export async function apagarDoDeposito(usuarioId: string, desafioId?: string): Promise<void> {
  // Sem IndexedDB nada foi ao disco.
  if (typeof indexedDB === 'undefined') return;
  await noDeposito('readwrite', (deposito) => {
    if (desafioId) deposito.delete(chave(usuarioId, desafioId));
    else apagarOnde(deposito, (r) => r.usuarioId === usuarioId);
  });
}

/** De todos os usuários: o computador passou a ser compartilhado. */
export async function esvaziarDeposito(): Promise<void> {
  if (typeof indexedDB === 'undefined') return;
  await noDeposito('readwrite', (d) => void d.clear());
}

/** Abertura do app e cada login, de qualquer usuário: o guardado há `DIAS_FILA_RETIDA` dias e, no computador compartilhado, tudo. */
export async function apagarRascunhosVencidos(): Promise<void> {
  if (await midiaSoNaAba()) return esvaziarDeposito();
  if (typeof indexedDB === 'undefined') return;
  const limite = Date.now() - DIAS_FILA_RETIDA * 86_400_000;
  await noDeposito('readwrite', (d) => apagarOnde(d, (r) => !(r.guardadoEm > limite)));
}
