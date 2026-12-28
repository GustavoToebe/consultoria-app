import { useEffect, useRef, useState } from 'react';

import { buscarPost, type Post } from '../../api/posts';
import { escrevendo } from '../../dominio/geracaoDoPost';

const INTERVALO_MS = 1500;
const SEM_CONTATO_MS = 5000;

export const naoExisteMais = (erro: unknown): boolean => typeof erro === 'object' && erro !== null && 'status' in erro && erro.status === 404;

/**
 * Lê o post enquanto o Over escreve nele (`id` nulo: parado). Quem para a leitura é a tela, ao ver a situação mudar. Sem contato,
 * tenta de novo sozinho e devolve o erro: a escrita continua no servidor.
 */
export function useAcompanharGeracao(id: string | null, aoChegar: (post: Post) => void): unknown {
  const [erro, setErro] = useState<unknown>(null);
  const receber = useRef(aoChegar);
  useEffect(() => { receber.current = aoChegar; });
  useEffect(() => {
    if (id === null) return;
    let vivo = true;
    let relogio: ReturnType<typeof setTimeout>;
    const ler = () => {
      buscarPost(id).then(
        (post) => {
          if (!vivo) return;
          setErro(null);
          receber.current(post);
          if (escrevendo(post.geracao)) relogio = setTimeout(ler, INTERVALO_MS);
        },
        (e: unknown) => {
          if (!vivo) return;
          setErro(e);
          if (!naoExisteMais(e)) relogio = setTimeout(ler, SEM_CONTATO_MS);
        },
      );
    };
    relogio = setTimeout(ler, INTERVALO_MS);
    return () => { vivo = false; clearTimeout(relogio); };
  }, [id]);
  return erro;
}
