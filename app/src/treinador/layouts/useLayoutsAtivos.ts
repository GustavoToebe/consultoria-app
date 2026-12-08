import { useEffect, useState } from 'react';

import { listarLayoutsAtivos, type LayoutDeEnvio } from '../../api/layouts';
import type { TipoEnvio, TipoLayout } from '../../dominio/tagsDeLayout';

export interface EstadoLayoutsAtivos {
  layouts: readonly LayoutDeEnvio[];
  padrao: LayoutDeEnvio | null;
}

/**
 * Busca os layouts ativos de um `(tipoLayout, tipoEnvio)` com falha silenciosa para não travar pontos de envio
 * quando offline ou em testes unitários sem rede.
 */
export function useLayoutsAtivos(
  tipoLayout: TipoLayout,
  tipoEnvio: TipoEnvio = 'WHATSAPP',
  ativo = true,
): EstadoLayoutsAtivos {
  const [layouts, setLayouts] = useState<LayoutDeEnvio[]>([]);

  useEffect(() => {
    if (!ativo) return;
    let vivo = true;
    Promise.resolve()
      .then(() => listarLayoutsAtivos(tipoLayout, tipoEnvio))
      .then(
        (lista) => {
          if (!vivo || !Array.isArray(lista) || lista.length === 0) return;
          setLayouts(lista);
        },
        () => undefined,
      );
    return () => {
      vivo = false;
    };
  }, [tipoLayout, tipoEnvio, ativo]);

  const padrao = layouts.find((l) => l.padrao) ?? layouts[0] ?? null;
  return { layouts, padrao };
}
