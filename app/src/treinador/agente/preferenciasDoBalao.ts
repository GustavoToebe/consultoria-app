import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect, useSyncExternalStore } from 'react';

import { chaveDoBalao, lerPreferenciasDoBalao, type PreferenciasDoBalao } from '../../dominio/balaoDoAgente';
import { useSessao } from '../../sessao/SessaoProvider';

/** Uma cópia só por pessoa: o balão, o topo, a conversa e "Aparência e preferências" mudam juntos. */
const guardadas = new Map<string, PreferenciasDoBalao>();
const ouvintes = new Set<() => void>();
const avisar = () => ouvintes.forEach((o) => o());
const assinar = (o: () => void) => {
  ouvintes.add(o);
  return () => { ouvintes.delete(o); };
};

/** Balão à vista ou não, onde ele fica e se a conversa abre presa na lateral: por pessoa, neste aparelho. `null` até a leitura chegar. */
export function usePreferenciasDoBalao(): { preferencias: PreferenciasDoBalao | null; mudar: (parte: Partial<PreferenciasDoBalao>) => void } {
  const id = useSessao().usuario?.id ?? '';
  const preferencias = useSyncExternalStore(assinar, () => guardadas.get(id) ?? null, () => null);
  useEffect(() => {
    if (!id || guardadas.has(id)) return;
    const guardar = (v: string | null) => {
      if (guardadas.has(id)) return;
      guardadas.set(id, lerPreferenciasDoBalao(v));
      avisar();
    };
    AsyncStorage.getItem(chaveDoBalao(id)).then(guardar, () => guardar(null));
  }, [id]);
  const mudar = (parte: Partial<PreferenciasDoBalao>) => {
    const antes = guardadas.get(id);
    if (!antes) return;
    const novas = { ...antes, ...parte };
    guardadas.set(id, novas);
    avisar();
    // Sem espaço no aparelho: vale até fechar o app.
    AsyncStorage.setItem(chaveDoBalao(id), JSON.stringify(novas)).catch(() => undefined);
  };
  return { preferencias, mudar };
}
