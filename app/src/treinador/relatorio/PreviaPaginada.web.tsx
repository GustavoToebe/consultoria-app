import { useEffect, useId, useRef, useState } from 'react';

import { quebrarEmPaginas, type Pedaco } from '../../dominio/paginasDoPdf';
import { cssDaPrevia } from '../../pdf/html';
import { esperarImagensTerminarem, montarCorpo } from '../../pdf/imprimir.web';
import { useTema } from '../../tema/TemaProvider';
import { Texto } from '../../ui/Texto';
import type { PropsDaPrevia } from '../documentos/PreviaDoDocumento';

/** A4 a 96 px por polegada, com os 14 mm de margem do `@page` (`pdf/html.cssBase`). */
const LARGURA_A4 = 794;
const ALTURA_A4 = 1123;
const ALTURA_UTIL = ALTURA_A4 - 2 * 14 * (96 / 25.4);

interface PedacoDoCorpo extends Pedaco {
  no: HTMLElement;
  /** A tabela de uma linha (`no` é o `tr`). */
  tabela: HTMLTableElement | null;
}

/** Os blocos do corpo na ordem; a tabela vira uma linha por pedaço, e a primeira leva a altura do cabeçalho. */
function pedacosDe(doc: HTMLElement): PedacoDoCorpo[] {
  const nos = [...doc.children].flatMap((e): { no: HTMLElement; tabela: HTMLTableElement | null }[] => (e instanceof HTMLTableElement
    ? [...e.querySelectorAll<HTMLElement>('tbody > tr')].map((no) => ({ no, tabela: e }))
    : [{ no: e as HTMLElement, tabela: null }]));
  const topo = (x: { no: HTMLElement; tabela: HTMLTableElement | null } | undefined, i: number) => {
    if (!x) return doc.getBoundingClientRect().bottom;
    return (x.tabela && nos[i - 1]?.tabela !== x.tabela ? x.tabela : x.no).getBoundingClientRect().top;
  };
  return nos.map((x, i) => ({
    ...x,
    altura: topo(nos[i + 1], i + 1) - topo(x, i),
    prende: /^H[23]$/.test(x.no.tagName) || x.no.classList.contains('grupo'),
    cabecalho: x.tabela?.tHead?.getBoundingClientRect().height ?? 0,
  }));
}

/** Uma página: os pedaços clonados, com as linhas de volta numa tabela com as mesmas colunas e o cabeçalho repetido. */
function montarPagina(pedacos: readonly PedacoDoCorpo[], chave: string, contorno: string): HTMLElement {
  const papel = document.createElement('div');
  papel.className = 'previa-pdf';
  papel.dataset.previa = chave;
  papel.dataset.testid = 'pagina-do-pdf';
  papel.style.height = `${ALTURA_A4}px`;
  papel.style.overflow = 'hidden';
  // O papel branco não some sobre a página clara.
  papel.style.outline = `1px solid ${contorno}`;
  const doc = document.createElement('div');
  doc.className = 'doc';
  let origem: HTMLTableElement | null = null;
  let corpo: HTMLElement | null = null;
  for (const p of pedacos) {
    if (!p.tabela) doc.append(p.no.cloneNode(true));
    else {
      if (p.tabela !== origem || !corpo) {
        const tabela = p.tabela.cloneNode(false) as HTMLElement;
        for (const parte of p.tabela.children) if (parte.tagName !== 'TBODY') tabela.append(parte.cloneNode(true));
        corpo = document.createElement('tbody');
        tabela.append(corpo);
        doc.append(tabela);
      }
      corpo.append(p.no.cloneNode(true));
    }
    origem = p.tabela;
  }
  papel.append(doc);
  return papel;
}

/**
 * Prévia em páginas A4 (relatório da ficha, 23/12): o mesmo corpo e o mesmo CSS do PDF, medidos numa folha escondida e
 * repartidos onde o navegador reparte (entre blocos e entre linhas da tabela, com o cabeçalho repetido). Como a
 * `PreviaDoDocumento`, entra pelo `montarCorpo` e é `inert`: quem usa leitor de tela tem o mesmo conteúdo em "Ler na tela".
 */
export function PreviaPaginada({ documento, rotulo }: PropsDaPrevia) {
  const chave = `paginas-${useId().replace(/[^a-z0-9]/gi, '').toLowerCase()}`;
  const caixa = useRef<HTMLDivElement>(null);
  const folhas = useRef<HTMLDivElement>(null);
  const [escala, setEscala] = useState(1);
  const [total, setTotal] = useState(0);
  const contorno = useTema().cores.divisor;
  const { css, corpo } = documento;

  useEffect(() => {
    const alvo = folhas.current;
    if (!alvo) return;
    let vivo = true;
    const estilo = document.createElement('style');
    estilo.textContent = cssDaPrevia(css, chave);
    const medida = document.createElement('div');
    medida.className = 'previa-pdf';
    medida.dataset.previa = chave;
    medida.style.cssText = 'position:absolute;visibility:hidden;left:-9999px;top:0';
    const doc = document.createElement('div');
    doc.className = 'doc';
    doc.append(montarCorpo(corpo));
    medida.append(doc);
    // Fora da caixa com `zoom`: a medida é a da folha em tamanho real.
    document.body.append(estilo, medida);
    void Promise.all([document.fonts.ready, esperarImagensTerminarem([...doc.querySelectorAll('img')])]).then(() => {
      if (!vivo) return;
      const pedacos = pedacosDe(doc);
      const inicios = quebrarEmPaginas(pedacos, ALTURA_UTIL);
      const paginas = inicios.map((de, i) => montarPagina(pedacos.slice(de, inicios[i + 1]), chave, contorno));
      medida.remove();
      // O estilo vai junto: as páginas de antes ficam como estavam até as novas entrarem.
      alvo.replaceChildren(estilo, ...paginas);
      setTotal(paginas.length);
    });
    return () => { vivo = false; medida.remove(); if (estilo.parentNode === document.body) estilo.remove(); };
  }, [css, corpo, chave, contorno]);

  useEffect(() => {
    const alvo = caixa.current;
    if (!alvo) return;
    const medir = () => setEscala(Math.min(1, alvo.clientWidth / LARGURA_A4));
    medir();
    const observador = new ResizeObserver(medir);
    observador.observe(alvo);
    return () => observador.disconnect();
  }, []);

  return (
    <div ref={caixa} style={{ width: '100%', display: 'flex', flexDirection: 'column', gap: 8 }}>
      <div role="status"><Texto variante="suave">{total ? `${total} ${total === 1 ? 'página' : 'páginas'} em A4` : 'Montando as páginas…'}</Texto></div>
      <div role="img" aria-label={rotulo}>
        <div ref={folhas} inert aria-hidden data-testid="paginas-do-pdf"
          style={{ zoom: escala, width: LARGURA_A4, margin: '0 auto', display: 'flex', flexDirection: 'column', gap: 16 / escala, textAlign: 'left' }} />
      </div>
    </div>
  );
}
