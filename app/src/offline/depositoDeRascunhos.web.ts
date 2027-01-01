import { midiaSoNaAba } from './arquivoDeMidia.web';
import { transacionar } from './bancoDoNavegador';
import type { RascunhoGuardado } from './depositoDeRascunhos';

/**
 * Web: IndexedDB `treinos-campeonato`, um registro por dono e campeonato (nunca `localStorage`: tem o vídeo do aluno).
 * Banco próprio porque a conciliação da mídia do treino (`arquivoDeMidia.web`) apaga do dela o que não está na fila. No
 * computador compartilhado nada vai ao disco. Falha aqui nunca impede o envio: o rascunho segue na memória da aba.
 */
const noDeposito = <T>(modo: IDBTransactionMode, usar: (deposito: IDBObjectStore) => IDBRequest<T> | void) =>
  transacionar('treinos-campeonato', 'rascunhos', modo, usar);
const chave = (usuarioId: string, desafioId: string) => `${usuarioId}|${desafioId}`;

export async function gravarNoDeposito(r: RascunhoGuardado): Promise<void> {
  if (await midiaSoNaAba()) return;
  await noDeposito('readwrite', (d) => void d.put(r, chave(r.usuarioId, r.desafioId)));
}

export async function lerDoDeposito(usuarioId: string): Promise<RascunhoGuardado[]> {
  const todos = await noDeposito<RascunhoGuardado[]>('readonly', (d) => d.getAll());
  return (todos ?? []).filter((r) => r.usuarioId === usuarioId);
}

/** Sem `desafioId`, tudo do usuário. */
export async function apagarDoDeposito(usuarioId: string, desafioId?: string): Promise<void> {
  await noDeposito('readwrite', (deposito) => {
    if (desafioId) { deposito.delete(chave(usuarioId, desafioId)); return; }
    const pedido = deposito.openCursor();
    pedido.onsuccess = () => {
      const cursor = pedido.result;
      if (!cursor) return;
      if ((cursor.value as RascunhoGuardado).usuarioId === usuarioId) cursor.delete();
      cursor.continue();
    };
  });
}
