/** IndexedDB mínimo: um depósito, operações aplicadas ao fim da transação, abort quando "não há espaço". */
export function indexedDbFalso() {
  const dados = new Map<string, unknown>();
  const estado = { cheio: false, preso: false };
  const transaction = () => {
    const ops: (() => void)[] = [];
    const transacao = { error: null as unknown, oncomplete: () => {}, onabort: () => {}, objectStore: () => deposito };
    const deposito = {
      put: (v: unknown, k: string) => {
        ops.push(() => {
          if (estado.cheio) throw new Error('QuotaExceededError');
          dados.set(k, v);
        });
      },
      delete: (k: string) => void ops.push(() => dados.delete(k)),
      get: (k: string) => {
        const pedido = { result: undefined as unknown };
        ops.push(() => (pedido.result = dados.get(k)));
        return pedido;
      },
      clear: () => void ops.push(() => dados.clear()),
      getAll: () => {
        const pedido = { result: undefined as unknown };
        ops.push(() => (pedido.result = [...dados.values()]));
        return pedido;
      },
      openCursor: () => {
        const pedido = { result: null as unknown, onsuccess: () => {} };
        ops.push(() => {
          for (const [key, value] of [...dados]) {
            pedido.result = {
              key,
              value,
              delete: () => {
                if (estado.preso) throw new Error('UnknownError');
                dados.delete(key);
              },
              continue: () => {},
            };
            pedido.onsuccess();
          }
        });
        return pedido;
      },
    };
    queueMicrotask(() => {
      try {
        ops.forEach((op) => op());
        transacao.oncomplete();
      } catch (erro) {
        transacao.error = erro;
        transacao.onabort();
      }
    });
    return transacao;
  };
  const open = () => {
    const pedido = { result: { transaction, close: () => {} }, onsuccess: () => {} };
    queueMicrotask(() => pedido.onsuccess());
    return pedido;
  };
  return { dados, estado, indexedDB: { open } };
}
