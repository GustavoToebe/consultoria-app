import { useEffect, useRef, useState } from 'react';

import { listarMuralDaEquipe } from '../../api/comunidade';
import type { FiltrosDoMuralDaEquipe, PaginaDoMural } from '../../api/comunidadeTipos';
import { juntarPublicacoes, proximaPagina, PUBLICACOES_POR_PAGINA, temMais } from '../../dominio/publicacoesDoMural';
import { useCarregar } from '../../ui/useCarregar';

const PREFIXO = 'treinador-mural:';
export const chaveDoMural = (filtros: FiltrosDoMuralDaEquipe) => `${PREFIXO}${JSON.stringify(filtros)}`;
const filtrosDa = (chave: string): FiltrosDoMuralDaEquipe => JSON.parse(chave.slice(PREFIXO.length));

export type PaginasDoMural = ReturnType<typeof usePaginasDoMural>;

/**
 * Uma lista do mural (publicações ou avisos) por páginas de 20, que se juntam sem repetir. A primeira leitura guarda o
 * instante do servidor (`lidoEm`) e as seguintes pedem até ele: publicação que chega no meio não empurra as páginas nem a
 * leitura. `recarregar` (fixar, remover, comentar) traz de volta o mesmo tanto que já estava na tela; `recomecar` joga fora e
 * lê do começo (publicação nova).
 */
export function usePaginasDoMural(chave: string | null) {
  const lido = useRef<{ chave: string; pagina: PaginaDoMural } | null>(null);
  const carga = useCarregar<PaginaDoMural>(chave, async (c) => {
    const antes = lido.current?.chave === c ? lido.current.pagina : null;
    const ate = antes?.lidoEm;
    const quantas = Math.max(1, Math.ceil((antes?.content.length ?? 0) / PUBLICACOES_POR_PAGINA));
    const [primeira, ...outras] = await Promise.all(Array.from({ length: quantas }, (_, pagina) => listarMuralDaEquipe({ ...filtrosDa(c), ate, pagina })));
    return { ...outras.reduce(juntarPublicacoes, primeira), lidoEm: ate ?? primeira.lidoEm };
  });
  const pagina = carga.dadosDeOutraChave ? undefined : carga.dados;
  useEffect(() => { if (chave !== null && pagina) lido.current = { chave, pagina }; }, [chave, pagina]);

  const emCurso = useRef<string | null>(null);
  const [mais, setMais] = useState<{ chave: string; erro?: unknown } | null>(null);
  const carregarMais = () => {
    const antes = lido.current;
    if (!antes || antes.chave !== chave || emCurso.current === chave || !temMais(antes.pagina)) return;
    emCurso.current = antes.chave;
    setMais({ chave: antes.chave });
    listarMuralDaEquipe({ ...filtrosDa(antes.chave), ate: antes.pagina.lidoEm, pagina: proximaPagina(antes.pagina.content.length) }).then(
      (nova) => {
        // Recomeçou no meio do caminho: esta página é da lista antiga.
        const agora = lido.current;
        if (agora?.chave === antes.chave && agora.pagina.lidoEm === antes.pagina.lidoEm) carga.definir(juntarPublicacoes(agora.pagina, nova), antes.chave);
        setMais(null);
      },
      (erro: unknown) => setMais({ chave: antes.chave, erro }),
    ).finally(() => { if (emCurso.current === antes.chave) emCurso.current = null; });
  };
  const daChave = mais?.chave === chave ? mais : null;

  return {
    pagina,
    posts: pagina?.content,
    total: pagina?.totalElements ?? 0,
    erro: carga.erro,
    carregando: carga.carregando,
    recarregar: carga.recarregar,
    recomecar: () => { lido.current = null; setMais(null); carga.recarregar(); },
    carregarMais,
    carregandoMais: !!daChave && daChave.erro === undefined,
    erroAoCarregarMais: daChave?.erro,
    /** Para o `useAcoesDoPost` trocar um post na lista. */
    mural: { dados: pagina, definir: carga.definir, recarregar: carga.recarregar },
  };
}

/** De quanto em quanto tempo a tela aberta pergunta se há publicação nova. */
const CONFERIR_A_CADA = 60_000;

/**
 * Quantas publicações chegaram depois da leitura, com a tela aberta (e na hora em que a aba do navegador volta a ficar à
 * vista). Só conta: quem lê decide quando trazê-las. Falha não aparece, a próxima conferida tenta de novo.
 */
export function usePublicacoesNovas(chave: string | null, lidoEm: string | undefined): number {
  const [novas, setNovas] = useState<{ de: string; quantas: number } | null>(null);
  const de = chave && lidoEm ? `${chave}|${lidoEm}` : null;
  useEffect(() => {
    if (!chave || !lidoEm) return undefined;
    let vivo = true;
    const comPagina = typeof document !== 'undefined' && typeof document.addEventListener === 'function';
    const conferir = () => {
      if (comPagina && document.visibilityState === 'hidden') return;
      listarMuralDaEquipe({ ...filtrosDa(chave), desde: lidoEm, tamanho: 1 }).then(
        (p) => { if (vivo) setNovas({ de: `${chave}|${lidoEm}`, quantas: p.totalElements }); },
        () => undefined,
      );
    };
    const relogio = setInterval(conferir, CONFERIR_A_CADA);
    if (comPagina) document.addEventListener('visibilitychange', conferir);
    return () => {
      vivo = false;
      clearInterval(relogio);
      if (comPagina) document.removeEventListener('visibilitychange', conferir);
    };
  }, [chave, lidoEm]);
  return novas && novas.de === de ? novas.quantas : 0;
}
