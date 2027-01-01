import { type RefObject, useEffect, useRef, useState } from 'react';
import { Platform, type ScrollView, type View } from 'react-native';

import {
  type FaixaDaGrade, faixaDoItem, faixaEsticada, faixaMarcada, faixaMovida, mesmaFaixa,
} from '../../dominio/agendaArraste';
import type { ItemDoCalendario, RetanguloNaJanela } from '../../dominio/agendaCalendario';

/** Menos que isto é clique, não arraste. */
const LIMIAR = 5;
/** Perto da borda de cima ou de baixo da janela da grade ela rola sozinha. */
const BORDA_DA_ROLAGEM = 36;
const PASSO_DA_ROLAGEM = 8;

export interface ArrasteDaGrade { faixa: FaixaDaGrade; /** `null` = marcando um horário vazio. */ item: ItemDoCalendario | null }

interface Opcoes {
  alturaDaHora: number;
  /** Os minutos do dia que a grade mostra. */
  de: number;
  ate: number;
  itens: readonly ItemDoCalendario[];
  rolagem: RefObject<ScrollView | null>;
  /** Quais itens saem do lugar. */
  podeMover: (item: ItemDoCalendario) => boolean;
  aoMarcar?: (faixa: FaixaDaGrade, ancora: RetanguloNaJanela) => void;
  aoMudar?: (item: ItemDoCalendario, faixa: FaixaDaGrade) => void;
}

const prender = (n: number, de: number, ate: number) => Math.max(de, Math.min(ate, n));

/** O retângulo da faixa na janela, para o cartão da criação se ancorar nela. */
export function retanguloDaFaixa(coluna: HTMLElement, faixa: FaixaDaGrade, de: number, alturaDaHora: number): RetanguloNaJanela {
  const caixa = coluna.getBoundingClientRect();
  return { x: caixa.left, y: caixa.top + ((faixa.inicio - de) / 60) * alturaDaHora, w: caixa.width, h: ((faixa.fim - faixa.inicio) / 60) * alturaDaHora };
}

/** O arraste não vira clique: o próximo `click` (o do soltar) não chega a ninguém. */
function engolirClique() {
  const parar = (e: Event) => { e.stopPropagation(); e.preventDefault(); };
  window.addEventListener('click', parar, { capture: true, once: true });
  setTimeout(() => window.removeEventListener('click', parar, true), 0);
}

/**
 * Arrastar na grade do PC (22/12), só com mouse ou caneta (com o dedo, arrastar rola): num horário vazio marca início e fim,
 * num item muda o dia e a hora e na borda de baixo dele muda a duração. Os nós se identificam por `data-coluna` (a data),
 * `data-item` (a chave) e `data-borda`. Esc desiste. O mesmo pelo teclado: "Editar" no balão do item (WCAG 2.5.7).
 */
export function useArrasteNaGrade(opcoes: Opcoes) {
  const area = useRef<View>(null);
  const [arraste, setArraste] = useState<ArrasteDaGrade | null>(null);
  const atuais = useRef(opcoes);
  useEffect(() => { atuais.current = opcoes; });

  useEffect(() => {
    const no = area.current as unknown as HTMLElement | null;
    if (Platform.OS !== 'web' || !no?.addEventListener) return undefined;
    let desistir: (() => void) | null = null;

    const aoDescer = (e: PointerEvent) => {
      if (e.button !== 0 || e.pointerType === 'touch' || desistir || !(e.target instanceof Element)) return;
      const coluna = e.target.closest<HTMLElement>('[data-coluna]');
      if (!coluna) return;
      const doItem = e.target.closest<HTMLElement>('[data-item]');
      const naBorda = e.target.closest('[data-borda]') !== null;
      const item = doItem ? atuais.current.itens.find((i) => i.chave === doItem.dataset.item) ?? null : null;
      if (doItem ? !item || !atuais.current.aoMudar || !atuais.current.podeMover(item) : !atuais.current.aoMarcar) return;

      const minutoEm = (y: number) => {
        const { de, ate, alturaDaHora } = atuais.current;
        return prender(de + ((y - coluna.getBoundingClientRect().top) / alturaDaHora) * 60, de, ate);
      };
      const dataEm = (x: number) => {
        const colunas = [...no.querySelectorAll<HTMLElement>('[data-coluna]')];
        const sob = colunas.find((c) => x < c.getBoundingClientRect().right) ?? colunas[colunas.length - 1];
        return sob?.dataset.coluna ?? '';
      };
      const m0 = minutoEm(e.clientY);
      const faixaEm = (x: number, y: number): FaixaDaGrade => {
        const m = minutoEm(y);
        if (!item) return faixaMarcada(coluna.dataset.coluna ?? '', m0, m);
        const f = faixaDoItem(item);
        if (naBorda) return faixaEsticada(f, m + f.fim - m0, item.origem);
        // O item que passa das horas à vista (o resto está recolhido) muda de dia sem mudar de hora.
        return faixaMovida(f, dataEm(x), prender(m - m0, Math.min(0, atuais.current.de - f.inicio), Math.max(0, atuais.current.ate - f.fim)));
      };

      let ponto = { x: e.clientX, y: e.clientY };
      let faixa: FaixaDaGrade | null = null;
      let quadro = 0;
      const atualizar = () => {
        const nova = faixaEm(ponto.x, ponto.y);
        if (faixa && mesmaFaixa(faixa, nova)) return;
        faixa = nova;
        setArraste({ faixa: nova, item });
      };
      const rolar = () => {
        const janela = atuais.current.rolagem.current?.getScrollableNode() as HTMLElement | undefined;
        if (janela) {
          const { top, bottom } = janela.getBoundingClientRect();
          const passo = ponto.y < top + BORDA_DA_ROLAGEM ? -PASSO_DA_ROLAGEM : ponto.y > bottom - BORDA_DA_ROLAGEM ? PASSO_DA_ROLAGEM : 0;
          if (passo) { janela.scrollTop += passo; atualizar(); }
        }
        quadro = requestAnimationFrame(rolar);
      };
      const aoMover = (m: PointerEvent) => {
        ponto = { x: m.clientX, y: m.clientY };
        if (!faixa) {
          if (Math.hypot(m.clientX - e.clientX, m.clientY - e.clientY) < LIMIAR) return;
          quadro = requestAnimationFrame(rolar);
        }
        atualizar();
      };
      const terminar = () => {
        window.removeEventListener('pointermove', aoMover);
        window.removeEventListener('pointerup', aoSoltar);
        window.removeEventListener('pointercancel', terminar);
        window.removeEventListener('keydown', aoTeclar, true);
        cancelAnimationFrame(quadro);
        desistir = null;
        setArraste(null);
      };
      const aoSoltar = () => {
        const escolhida = faixa;
        terminar();
        if (!escolhida) {
          // Clique na borda, sem arrastar: é o clique no item embaixo dela.
          if (naBorda) { const botao = doItem?.querySelector<HTMLElement>('[role="button"]'); botao?.focus(); botao?.click(); }
          return;
        }
        engolirClique();
        const { aoMudar, aoMarcar, de, alturaDaHora } = atuais.current;
        if (!item) aoMarcar?.(escolhida, retanguloDaFaixa(coluna, escolhida, de, alturaDaHora));
        else if (!mesmaFaixa(escolhida, faixaDoItem(item))) aoMudar?.(item, escolhida);
      };
      const aoTeclar = (t: KeyboardEvent) => {
        if (t.key !== 'Escape') return;
        t.preventDefault();
        t.stopPropagation();
        window.addEventListener('pointerup', engolirClique, { capture: true, once: true });
        terminar();
      };
      desistir = terminar;
      window.addEventListener('pointermove', aoMover);
      window.addEventListener('pointerup', aoSoltar);
      window.addEventListener('pointercancel', terminar);
      window.addEventListener('keydown', aoTeclar, true);
    };

    no.addEventListener('pointerdown', aoDescer);
    return () => { no.removeEventListener('pointerdown', aoDescer); desistir?.(); };
  }, []);

  return { area, arraste };
}
