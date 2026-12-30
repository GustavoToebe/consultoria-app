import { useEffect } from 'react';

import type { Area } from './areaDaRota';
import { carregarArea } from './areas';

/** Enquanto a pessoa digita o login, a área dela já vai chegando (depois de a tela aparecer, para não disputar a rede). */
export function useAdiantarArea(area: Area): void {
  useEffect(() => {
    const relogio = setTimeout(() => void carregarArea(area), 800);
    return () => clearTimeout(relogio);
  }, [area]);
}
