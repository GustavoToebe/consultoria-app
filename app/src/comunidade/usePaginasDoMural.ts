import { useEffect, useRef, useState } from 'react';

import { listarMuralDaEquipe } from '../api/comunidade';
import type { FiltrosDoMuralEmPaginas, PaginaDoMural, PostDoMural } from '../api/comunidadeTipos';
import { fontesParaBuscar, juntarFontes, juntarPublicacoes, proximaPagina, PUBLICACOES_POR_PAGINA, temMais } from '../dominio/publicacoesDoMural';
import { useCarregar } from '../ui/useCarregar';

const PREFIXO = 'mural:';
/** Uma lista da tela; com mais de um filtro, cada um é uma fonte lida à parte e a tela mostra a união. */
export const chaveDoMural = (...fontes: FiltrosDoMuralEmPaginas[]) => `${PREFIXO}${JSON.stringify(fontes)}`;
const fontesDa = (chave: string): FiltrosDoMuralEmPaginas[] => JSON.parse(chave.slice(PREFIXO.length));

export type PaginasDoMural = ReturnType<typeof usePaginasDoMural>;

/**
 * Uma lista do mural (equipe e aluno; `listar` é a rota do papel) por páginas de 20, que se juntam sem repetir. A primeira
 * leitura guarda o instante do servidor (`lidoEm`, só na rota da equipe) e as seguintes pedem até ele: publicação que chega no
 * meio não empurra as páginas nem a leitura. `recarregar` (fixar, remover, comentar) traz de volta o mesmo tanto que já estava
 * na tela; `recomecar` joga fora e lê do começo (publicação nova). `aoFalhar`: toda leitura que falhou, uma vez por leitura,
 * além do erro na tela.
 */
export function usePaginasDoMural(chave: string | null, listar: (f: FiltrosDoMuralEmPaginas) => Promise<PaginaDoMural>, aoFalhar?: (e: unknown) => void) {
  const lido = useRef<{ chave: string; fontes: PaginaDoMural[] } | null>(null);
  const carga = useCarregar<PaginaDoMural[]>(chave, async (c) => {
    const antes = lido.current?.chave === c ? lido.current.fontes : null;
    try {
      return await Promise.all(fontesDa(c).map(async (filtros, i) => {
        const ate = antes?.[i].lidoEm;
        const quantas = Math.max(1, Math.ceil((antes?.[i].content.length ?? 0) / PUBLICACOES_POR_PAGINA));
        const [primeira, ...outras] = await Promise.all(Array.from({ length: quantas }, (_, pagina) => listar({ ...filtros, ate, pagina })));
        return { ...outras.reduce(juntarPublicacoes, primeira), lidoEm: ate ?? primeira.lidoEm };
      }));
    } catch (e) {
      aoFalhar?.(e);
      throw e;
    }
  });
  const fontes = carga.dadosDeOutraChave ? undefined : carga.dados;
  const pagina = fontes ? juntarFontes(fontes) : undefined;
  useEffect(() => { if (chave !== null && fontes) lido.current = { chave, fontes }; }, [chave, fontes]);

  const emCurso = useRef<string | null>(null);
  const [mais, setMais] = useState<{ chave: string; erro?: unknown } | null>(null);
  const carregarMais = () => {
    const antes = lido.current;
    if (!antes || antes.chave !== chave || emCurso.current === chave || !temMais(juntarFontes(antes.fontes))) return;
    emCurso.current = antes.chave;
    setMais({ chave: antes.chave });
    const buscar = fontesParaBuscar(antes.fontes);
    Promise.all(fontesDa(antes.chave).map((filtros, i) => {
      const fonte = antes.fontes[i];
      return buscar[i] ? listar({ ...filtros, ate: fonte.lidoEm, pagina: proximaPagina(fonte.content.length) }) : null;
    })).then(
      (novas) => {
        // Recomeçou no meio do caminho: esta página é da lista antiga.
        const agora = lido.current;
        if (agora?.chave === antes.chave && agora.fontes[0].lidoEm === antes.fontes[0].lidoEm) {
          carga.definir(agora.fontes.map((f, i) => { const nova = novas[i]; return nova ? juntarPublicacoes(f, nova) : f; }), antes.chave);
        }
        setMais(null);
      },
      (erro: unknown) => { setMais({ chave: antes.chave, erro }); aoFalhar?.(erro); },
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
    mural: {
      trocar: (postId: string, fn: (p: PostDoMural) => PostDoMural) => {
        const agora = lido.current;
        // A resposta atrasada de outro filtro não mexe na lista nova.
        if (!agora || agora.chave !== chave) return;
        carga.definir(agora.fontes.map((f) => ({ ...f, content: f.content.map((p) => (p.id === postId ? fn(p) : p)) })), agora.chave);
      },
      recarregar: carga.recarregar,
    },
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
      listarMuralDaEquipe({ ...fontesDa(chave)[0], desde: lidoEm, tamanho: 1 }).then(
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
