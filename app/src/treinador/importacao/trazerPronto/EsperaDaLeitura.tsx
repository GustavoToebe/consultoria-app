import { useEffect, useState } from 'react';

import type { EtapaDaLeitura } from '../../../api/leituras';
import { textoDaEspera } from '../../../dominio/arquivoNoEditor';
import { Texto } from '../../../ui/Texto';

/** A etapa que o servidor informa e há quanto tempo se espera. Fora de região viva: o relógio não é lido a cada segundo. */
export function EsperaDaLeitura({ etapa, desde }: { etapa: EtapaDaLeitura | null; desde: number }) {
  const [agora, setAgora] = useState(desde);
  useEffect(() => {
    const relogio = setInterval(() => setAgora(Date.now()), 1000);
    return () => clearInterval(relogio);
  }, []);
  return <Texto variante="pequeno" numerico>{textoDaEspera(etapa, Math.max(0, agora - desde) / 1000)}</Texto>;
}
