/**
 * IndexedDB com um depósito por banco (só a web chama). Uma transação por operação, resolvida só quando ela fecha: a falta
 * de espaço só aparece no abort.
 */
export async function transacionar<T>(nomeDoBanco: string, deposito: string, modo: IDBTransactionMode,
  usar: (deposito: IDBObjectStore) => IDBRequest<T> | void): Promise<T | undefined> {
  const banco = await new Promise<IDBDatabase>((ok, falha) => {
    const pedido = indexedDB.open(nomeDoBanco, 1);
    pedido.onupgradeneeded = () => void pedido.result.createObjectStore(deposito);
    pedido.onsuccess = () => ok(pedido.result);
    pedido.onerror = () => falha(pedido.error);
    // Banco que não responde não pode prender o "Sair": quem chama já trata a falha.
    setTimeout(() => falha(new Error('IndexedDB sem resposta')), 5000);
  });
  try {
    return await new Promise<T | undefined>((ok, falha) => {
      const transacao = banco.transaction(deposito, modo);
      const pedido = usar(transacao.objectStore(deposito));
      transacao.oncomplete = () => ok(pedido ? pedido.result : undefined);
      transacao.onabort = () => falha(transacao.error);
    });
  } finally {
    banco.close();
  }
}
