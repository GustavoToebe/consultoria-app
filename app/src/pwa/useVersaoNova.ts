import { useEffect, useRef, useState } from 'react';
import { Platform } from 'react-native';

import {
  INTERVALO_DA_CONFERENCIA_MS, lerVersaoPublicada, situacaoDaVersao, versaoEmbutidaValida,
  type SituacaoDaVersao, type VersaoPublicada,
} from '../dominio/versaoDoApp';
import { aplicarAtualizacaoPwa } from './estadoPwa';

function versaoEmbutida(): string | null {
  if (typeof document === 'undefined' || typeof document.querySelector !== 'function') return null;
  return versaoEmbutidaValida(document.querySelector<HTMLMetaElement>('meta[name="overtraining-version"]')?.content);
}

/**
 * Só web: confere `/version.json` (sem cache) ao montar, a cada troca de `rota`, ao voltar o foco ou a aba e a cada
 * 5 minutos, e compara com a versão embutida no `index.html`. Sem rede, sem meta ou corpo estranho: fica como estava.
 * Uma resposta que chega depois de outra mais nova é descartada.
 */
export function useVersaoNova(rota: string): SituacaoDaVersao {
  const [embutida] = useState(() => (Platform.OS === 'web' ? versaoEmbutida() : null));
  const [publicada, setPublicada] = useState<VersaoPublicada | null>(null);
  const pedido = useRef(0);
  const conferir = useRef<() => void>(() => undefined);

  useEffect(() => {
    conferir.current = () => {
      if (!embutida || typeof fetch !== 'function' || (typeof document !== 'undefined' && document.hidden)) return;
      if (typeof navigator !== 'undefined' && navigator.onLine === false) return;
      const este = ++pedido.current;
      fetch('/version.json', { cache: 'no-store' })
        .then((r) => (r.ok ? r.json() : null))
        .then((corpo: unknown) => {
          if (este !== pedido.current) return;
          const lida = lerVersaoPublicada(corpo);
          if (lida) setPublicada(lida);
        })
        .catch(() => undefined);
    };
  }, [embutida]);

  useEffect(() => {
    conferir.current();
  }, [rota, embutida]);

  useEffect(() => {
    if (!embutida || typeof window === 'undefined') return;
    const aoVoltar = () => conferir.current();
    window.addEventListener('focus', aoVoltar);
    document.addEventListener('visibilitychange', aoVoltar);
    const relogio = setInterval(aoVoltar, INTERVALO_DA_CONFERENCIA_MS);
    return () => {
      window.removeEventListener('focus', aoVoltar);
      document.removeEventListener('visibilitychange', aoVoltar);
      clearInterval(relogio);
    };
  }, [embutida]);

  return situacaoDaVersao(embutida, publicada);
}

/**
 * Troca para a versão nova. Com Service Worker novo em espera, ativa ele (o `estadoPwa` recarrega no `controllerchange`).
 * Senão, tira o Service Worker antigo e os caches do app (só os `overtraining-*`) e recarrega: a navegação vai à rede e
 * o Service Worker novo se instala de novo na volta. Os dados do aluno no aparelho não estão nesses caches.
 */
export async function recarregarNaVersaoNova(swEmEspera: boolean): Promise<void> {
  if (swEmEspera) {
    aplicarAtualizacaoPwa();
    return;
  }
  try {
    const registros = (await navigator.serviceWorker?.getRegistrations?.()) ?? [];
    await Promise.all(registros.map((r) => r.unregister()));
    if (typeof caches !== 'undefined') {
      const nomes = await caches.keys();
      await Promise.all(nomes.filter((n) => n.startsWith('overtraining-')).map((n) => caches.delete(n)));
    }
  } catch {
    // Sem Service Worker ou cache (navegador antigo, aba privada): recarregar já traz a versão nova da rede.
  }
  window.location.reload();
}
