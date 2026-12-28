import { useEffect, useRef, useState } from 'react';
import { Platform } from 'react-native';

import {
  INTERVALO_DA_CONFERENCIA_MS, lerVersaoPublicada, situacaoDaVersao, versaoEmbutidaValida,
  type SituacaoDaVersao, type VersaoPublicada,
} from '../dominio/versaoDoApp';

/** Versão para a qual esta aba já recarregou (sessionStorage: some ao fechar a aba). */
const CHAVE_DA_TENTATIVA = 'overtraining:atualizouPara';

function lerTentativa(): string | null {
  try {
    return typeof sessionStorage === 'undefined' ? null : sessionStorage.getItem(CHAVE_DA_TENTATIVA);
  } catch {
    return null;
  }
}

function versaoEmbutida(): string | null {
  if (typeof document === 'undefined' || typeof document.querySelector !== 'function') return null;
  return versaoEmbutidaValida(document.querySelector<HTMLMetaElement>('meta[name="overtraining-version"]')?.content);
}

/**
 * Só web: confere `/version.json` (sem cache) ao montar, a cada troca de `rota`, ao voltar o foco ou a aba e a cada
 * 5 minutos, e compara com a versão embutida no `index.html`. Sem rede, sem meta ou corpo estranho: fica como estava.
 * Uma resposta que chega depois de outra mais nova é descartada.
 */
export function useVersaoNova(rota: string): { situacao: SituacaoDaVersao; versao: string | null } {
  const [embutida] = useState(() => (Platform.OS === 'web' ? versaoEmbutida() : null));
  const [jaAtualizouPara] = useState(() => (Platform.OS === 'web' ? lerTentativa() : null));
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

  return { situacao: situacaoDaVersao(embutida, publicada, jaAtualizouPara), versao: publicada?.versao ?? null };
}

/**
 * Troca para a versão nova (15/12, hotfix): sempre o mesmo caminho, sem depender do Service Worker em espera (o
 * SKIP_WAITING nem sempre trocava o controlador e a página não recarregava). Tira os Service Workers e os caches do app
 * (só os `overtraining-*`; os dados do aluno no aparelho não estão neles), busca o HTML desta rota ignorando o cache do
 * navegador (navegador embutido que não revalida o `no-cache` recarregava a versão antiga) e recarrega. Anota a versão
 * na aba: se mesmo assim a antiga voltar, o aviso não insiste (`situacaoDaVersao`).
 * `jaBuscado` (troca automática): o HTML e os pacotes novos já vieram, então só recarrega, sem tirar o Service Worker nem
 * os caches (a navegação já é pela rede primeiro): se a rede cair agora, ou em outra aba, o app continua abrindo.
 */
export async function recarregarNaVersaoNova(versao: string | null, { jaBuscado = false } = {}): Promise<void> {
  try {
    if (versao && typeof sessionStorage !== 'undefined') sessionStorage.setItem(CHAVE_DA_TENTATIVA, versao);
  } catch {
    // Aba privada sem armazenamento: só não lembra a tentativa.
  }
  if (jaBuscado) {
    window.location.reload();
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
    // Sem Service Worker ou cache (navegador antigo, aba privada): segue para o recarregar.
  }
  try {
    await fetch(window.location.href, { cache: 'reload', credentials: 'same-origin' });
  } catch {
    // Sem rede: o recarregar decide.
  }
  window.location.reload();
}
