import { useState } from 'react';

/** Itens que abrem e fecham cada um por si ("Prescrição no envio" em uma coluna, 29/12): só o primeiro nasce aberto. */
export function useAbertos(primeiro: string | undefined) {
  const [abertos, setAbertos] = useState<ReadonlySet<string>>(() => new Set(primeiro ? [primeiro] : []));
  const alternar = (uid: string) => setAbertos((antes) => {
    const depois = new Set(antes);
    if (!depois.delete(uid)) depois.add(uid);
    return depois;
  });
  return { abertos, alternar };
}
