import { baixarImagemDoPost } from '../../api/posts';

export interface ImagensDoPost {
  baixar: (imagemId: string) => Promise<Blob>;
  /** A recém-enviada já está no aparelho (web): não baixa de novo. */
  guardar: (imagemId: string, arquivo: Blob) => void;
}

/** A mesma imagem aparece na prévia grande e na tira: um download só, enquanto o post está aberto. `postId` é lido na hora: o post novo só ganha um ao receber a primeira imagem. */
export function imagensDoPost(postId: () => string): ImagensDoPost {
  const guardadas = new Map<string, Promise<Blob>>();
  return {
    baixar(imagemId) {
      let pedido = guardadas.get(imagemId);
      if (!pedido) {
        pedido = baixarImagemDoPost(postId(), imagemId);
        pedido.catch(() => guardadas.delete(imagemId));
        guardadas.set(imagemId, pedido);
      }
      return pedido;
    },
    guardar: (imagemId, arquivo) => { guardadas.set(imagemId, Promise.resolve(arquivo)); },
  };
}
