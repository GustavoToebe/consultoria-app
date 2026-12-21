import { useEffect, useRef, type RefObject } from 'react';
import type { View } from 'react-native';

import { elementoDaWeb } from './Balao';

const FOCAVEIS = 'a[href], button:not([disabled]), input:not([disabled]), select, textarea, [tabindex]:not([tabindex="-1"])';

/**
 * O Tab entre o gatilho e o balão aberto (15/12): no DOM o balão mora num portal, longe do gatilho, então a ordem do Tab
 * é refeita aqui, só na web e só enquanto `ativo`:
 * - Tab no gatilho entra no primeiro focável do balão ("Saiba mais");
 * - Shift+Tab no começo do balão volta ao gatilho;
 * - Tab no fim do balão (ou num balão sem focável) fecha e segue para o que vem depois do gatilho (o foco passa pelo
 *   gatilho e o navegador segue dali).
 */
export function useTabEntreGatilhoEBalao(ativo: boolean, gatilho: RefObject<View | null>, balao: RefObject<View | null>, aoSair: () => void): void {
  const sair = useRef(aoSair);
  useEffect(() => {
    sair.current = aoSair;
  });
  useEffect(() => {
    if (!ativo || typeof document === 'undefined') return undefined;
    const ouvir = (e: KeyboardEvent) => {
      if (e.key !== 'Tab') return;
      const g = elementoDaWeb(gatilho.current);
      const b = elementoDaWeb(balao.current);
      if (!g || !b) return;
      const focaveis = [...b.querySelectorAll<HTMLElement>(FOCAVEIS)];
      const agora = document.activeElement;
      if (agora === g || g.contains(agora)) {
        if (!e.shiftKey && focaveis.length) {
          e.preventDefault();
          focaveis[0].focus();
        }
        return;
      }
      if (!(agora instanceof Node) || !b.contains(agora)) return;
      if (e.shiftKey) {
        if (agora === b || agora === focaveis[0]) {
          e.preventDefault();
          g.focus();
        }
        return;
      }
      if (focaveis.length === 0 || agora === focaveis[focaveis.length - 1]) {
        // Sem `preventDefault`: o navegador segue o Tab a partir do gatilho, para o que vem depois dele.
        g.focus();
        sair.current();
      }
    };
    document.addEventListener('keydown', ouvir, true);
    return () => document.removeEventListener('keydown', ouvir, true);
  }, [ativo, gatilho, balao]);
}
