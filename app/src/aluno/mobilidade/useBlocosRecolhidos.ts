import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { View } from 'react-native';

import { useRolagem } from '../../ui/RolagemComTopo';

/** Quanto o bloco recém-concluído fica aberto antes de recolher: o tempo de ver o último ✓. */
const ESPERA_PARA_RECOLHER_MS = 1200;

/** Onde o cartão termina na janela, lido na hora (na web e no nativo atual); sem a medida, a rolagem não é compensada. */
const fimDe = (vista: View | null | undefined): number | null =>
  (vista as unknown as { getBoundingClientRect?: () => { bottom: number } } | null | undefined)?.getBoundingClientRect?.().bottom ?? null;

/**
 * Bloco completo da mobilidade: recolhido numa linha, aberto se o aluno tocou nele ou enquanto acabou de ser concluído nesta
 * tela. Ao recolher, a rolagem desce junto para o que vem embaixo ficar parado na janela (`compensar`: só numa coluna; em
 * colunas lado a lado mexeria nas vizinhas). `chave` é o dia: trocar de dia esquece tudo.
 */
export function useBlocosRecolhidos(chave: string, compensar: boolean) {
  const rolagem = useRolagem();
  const [estado, setEstado] = useState<{ chave: string; abertos: readonly string[]; segurando: readonly string[] }>({ chave, abertos: [], segurando: [] });
  const vistas = useRef(new Map<string, View>());
  const relogios = useRef(new Map<string, ReturnType<typeof setTimeout>>());
  const antes = useRef<{ uid: string; fim: number } | null>(null);
  const doDia = estado.chave === chave ? estado : { chave, abertos: [], segurando: [] };

  useEffect(() => {
    const todos = relogios.current;
    return () => todos.forEach(clearTimeout);
  }, []);
  useLayoutEffect(() => {
    const medido = antes.current;
    antes.current = null;
    const fim = medido ? fimDe(vistas.current.get(medido.uid)) : null;
    if (medido && fim !== null && fim !== medido.fim) rolagem.rolarPara(Math.max(0, rolagem.posicao() + fim - medido.fim));
  }, [estado, rolagem]);

  return {
    aberto: (uid: string) => doDia.abertos.includes(uid) || doDia.segurando.includes(uid),
    alternar: (uid: string) => setEstado({
      ...doDia,
      segurando: doDia.segurando.filter((u) => u !== uid),
      abertos: doDia.abertos.includes(uid) || doDia.segurando.includes(uid) ? doDia.abertos.filter((u) => u !== uid) : [...doDia.abertos, uid],
    }),
    /** O bloco acabou de ser concluído pelo aluno nesta lista. */
    concluiu: (uid: string) => {
      setEstado({ ...doDia, abertos: doDia.abertos.filter((u) => u !== uid), segurando: [...doDia.segurando.filter((u) => u !== uid), uid] });
      clearTimeout(relogios.current.get(uid));
      relogios.current.set(uid, setTimeout(() => {
        const fim = compensar ? fimDe(vistas.current.get(uid)) : null;
        antes.current = fim === null ? null : { uid, fim };
        setEstado((e) => (e.segurando.includes(uid) ? { ...e, segurando: e.segurando.filter((u) => u !== uid) } : e));
      }, ESPERA_PARA_RECOLHER_MS));
    },
    guardar: (uid: string) => (vista: View | null) => { if (vista) vistas.current.set(uid, vista); else vistas.current.delete(uid); },
  };
}
