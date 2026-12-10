import { useSyncExternalStore } from 'react';

export interface SnapshotPwa {
  suportado: boolean;
  instalado: boolean;
  podeInstalar: boolean;
  iosSafari: boolean;
  atualizacaoDisponivel: boolean;
  instalando: boolean;
}

interface EventoInstalacaoPwa extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform?: string }>;
}

const SNAPSHOT_INICIAL: SnapshotPwa = {
  suportado: false,
  instalado: false,
  podeInstalar: false,
  iosSafari: false,
  atualizacaoDisponivel: false,
  instalando: false,
};

let snapshot: SnapshotPwa = SNAPSHOT_INICIAL;
const ouvintes = new Set<() => void>();
let eventoPrompt: EventoInstalacaoPwa | null = null;
let registroAtual: ServiceWorkerRegistration | null = null;
let workerEmEspera: ServiceWorker | null = null;
let aguardandoRecarregar = false;
let recarregouAposAtualizacao = false;

function notificar(): void {
  for (const ouvinte of ouvintes) {
    ouvinte();
  }
}

function atualizarSnapshot(parcial: Partial<SnapshotPwa>): void {
  const proximo: SnapshotPwa = { ...snapshot, ...parcial };
  if (
    proximo.suportado === snapshot.suportado &&
    proximo.instalado === snapshot.instalado &&
    proximo.podeInstalar === snapshot.podeInstalar &&
    proximo.iosSafari === snapshot.iosSafari &&
    proximo.atualizacaoDisponivel === snapshot.atualizacaoDisponivel &&
    proximo.instalando === snapshot.instalando
  ) {
    return;
  }
  snapshot = proximo;
  notificar();
}

function assinar(ouvinte: () => void): () => void {
  ouvintes.add(ouvinte);
  return () => {
    ouvintes.delete(ouvinte);
  };
}

function obterSnapshot(): SnapshotPwa {
  return snapshot;
}

function ehOrigemPwa(): boolean {
  if (typeof window === 'undefined' || !window.location) return false;
  const { protocol, hostname } = window.location;
  return protocol === 'https:' || hostname === 'localhost' || hostname === '127.0.0.1';
}

// Com a barra de título do app (Window Controls Overlay, PC) o modo é outro, mas o app continua instalado.
const MODO_INSTALADO = '(display-mode: standalone), (display-mode: window-controls-overlay)';

function estaInstalado(): boolean {
  if (typeof window === 'undefined') return false;
  const modoStandalone =
    typeof window.matchMedia === 'function' &&
    window.matchMedia(MODO_INSTALADO).matches;
  const navIos = window.navigator as Navigator & { standalone?: boolean };
  return Boolean(modoStandalone || navIos?.standalone === true);
}

/**
 * Safari real em iPhone/iPad fora do modo standalone: não dispara `beforeinstallprompt`.
 * Checagem estrita do User-Agent para nunca aparecer no Chromium headless (Linux/Windows) nem em
 * outros navegadores no iOS (Chrome, Firefox, Edge, Opera).
 */
function ehIosSafari(): boolean {
  if (typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent || '';
  if (!/iPhone|iPad|iPod/i.test(ua)) return false;
  const safariReal =
    /Safari/i.test(ua) &&
    /AppleWebKit/i.test(ua) &&
    !/CriOS|FxiOS|EdgiOS|OPiOS|DuckDuckGo/i.test(ua);
  return safariReal && !estaInstalado();
}

function registrarAtualizacaoEmEspera(worker: ServiceWorker | null): void {
  if (!worker) return;
  workerEmEspera = worker;
  atualizarSnapshot({ atualizacaoDisponivel: true });
}

export function iniciarPwaWeb(): () => void {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') {
    return () => undefined;
  }

  let ativo = true;
  const suportaSw = 'serviceWorker' in navigator && ehOrigemPwa();
  const instalado = estaInstalado();
  const iosSafari = ehIosSafari();

  atualizarSnapshot({
    suportado: suportaSw || iosSafari,
    instalado,
    podeInstalar: !instalado && eventoPrompt !== null,
    iosSafari,
  });

  const aoAntesDeInstalar = (evento: Event) => {
    evento.preventDefault();
    eventoPrompt = evento as EventoInstalacaoPwa;
    atualizarSnapshot({
      suportado: true,
      podeInstalar: !estaInstalado(),
    });
  };

  const aoInstalar = () => {
    eventoPrompt = null;
    atualizarSnapshot({
      instalado: true,
      podeInstalar: false,
      iosSafari: false,
      instalando: false,
    });
  };

  window.addEventListener('beforeinstallprompt', aoAntesDeInstalar);
  window.addEventListener('appinstalled', aoInstalar);

  const mediaStandalone =
    typeof window.matchMedia === 'function'
      ? window.matchMedia(MODO_INSTALADO)
      : null;

  const aoMudarDisplayMode = () => {
    const agoraInstalado = estaInstalado();
    if (agoraInstalado) {
      eventoPrompt = null;
    }
    atualizarSnapshot({
      instalado: agoraInstalado,
      podeInstalar: !agoraInstalado && eventoPrompt !== null,
      iosSafari: agoraInstalado ? false : ehIosSafari(),
    });
  };

  if (mediaStandalone) {
    if (typeof mediaStandalone.addEventListener === 'function') {
      mediaStandalone.addEventListener('change', aoMudarDisplayMode);
    } else if (typeof mediaStandalone.addListener === 'function') {
      mediaStandalone.addListener(aoMudarDisplayMode);
    }
  }

  const limpezasSw: (() => void)[] = [];

  if (suportaSw) {
    const aoTrocarControlador = () => {
      if (!aguardandoRecarregar || recarregouAposAtualizacao) return;
      recarregouAposAtualizacao = true;
      aguardandoRecarregar = false;
      window.location.reload();
    };

    navigator.serviceWorker.addEventListener('controllerchange', aoTrocarControlador);
    limpezasSw.push(() => {
      navigator.serviceWorker.removeEventListener('controllerchange', aoTrocarControlador);
    });

    navigator.serviceWorker
      // `updateViaCache: 'none'`: o navegador sempre busca o /sw.js no servidor, para a versão nova chegar logo.
      .register('/sw.js', { scope: '/', updateViaCache: 'none' })
      .then((registro) => {
        if (!ativo) return;
        registroAtual = registro;

        if (registro.waiting) {
          registrarAtualizacaoEmEspera(registro.waiting);
        }

        const observarInstalando = (worker: ServiceWorker | null) => {
          if (!worker) return;
          const aoMudarEstado = () => {
            if (!ativo) return;
            if (worker.state === 'installed' && navigator.serviceWorker.controller) {
              registrarAtualizacaoEmEspera(registro.waiting ?? worker);
            }
          };
          worker.addEventListener('statechange', aoMudarEstado);
          limpezasSw.push(() => {
            worker.removeEventListener('statechange', aoMudarEstado);
          });
        };

        if (registro.installing) {
          observarInstalando(registro.installing);
        }

        const aoEncontrarAtualizacao = () => {
          if (!ativo) return;
          observarInstalando(registro.installing);
        };

        registro.addEventListener('updatefound', aoEncontrarAtualizacao);
        limpezasSw.push(() => {
          registro.removeEventListener('updatefound', aoEncontrarAtualizacao);
        });
      })
      .catch(() => undefined);
  }

  return () => {
    ativo = false;
    window.removeEventListener('beforeinstallprompt', aoAntesDeInstalar);
    window.removeEventListener('appinstalled', aoInstalar);
    if (mediaStandalone) {
      if (typeof mediaStandalone.removeEventListener === 'function') {
        mediaStandalone.removeEventListener('change', aoMudarDisplayMode);
      } else if (typeof mediaStandalone.removeListener === 'function') {
        mediaStandalone.removeListener(aoMudarDisplayMode);
      }
    }
    for (const limpar of limpezasSw) {
      limpar();
    }
    eventoPrompt = null;
    registroAtual = null;
    workerEmEspera = null;
    aguardandoRecarregar = false;
    recarregouAposAtualizacao = false;
    atualizarSnapshot(SNAPSHOT_INICIAL);
  };
}

export function useEstadoPwa(): SnapshotPwa {
  return useSyncExternalStore(assinar, obterSnapshot, obterSnapshot);
}

export async function instalarPwa(): Promise<'aceito' | 'recusado' | 'indisponivel'> {
  if (!eventoPrompt || snapshot.instalando) {
    return 'indisponivel';
  }
  const promptAtual = eventoPrompt;
  eventoPrompt = null;
  atualizarSnapshot({ instalando: true, podeInstalar: false });
  try {
    await promptAtual.prompt();
    const escolha = await promptAtual.userChoice;
    if (escolha?.outcome === 'accepted') {
      atualizarSnapshot({
        instalado: true,
        podeInstalar: false,
        iosSafari: false,
        instalando: false,
      });
      return 'aceito';
    }
    atualizarSnapshot({ instalando: false });
    return 'recusado';
  } catch {
    atualizarSnapshot({ instalando: false });
    return 'indisponivel';
  }
}

export function aplicarAtualizacaoPwa(): void {
  const worker = workerEmEspera ?? registroAtual?.waiting ?? null;
  if (!worker) return;
  aguardandoRecarregar = true;
  atualizarSnapshot({ atualizacaoDisponivel: false });
  try {
    worker.postMessage({ type: 'SKIP_WAITING' });
  } catch {
    aguardandoRecarregar = false;
  }
}

export function notificarLimpezaDeSessaoPwa(): void {
  try {
    if (typeof navigator === 'undefined') return;
    navigator.serviceWorker?.controller?.postMessage({ type: 'LIMPAR_CACHE_SESSAO' });
  } catch {
    // Falha silenciosa: logout local segue normalmente.
  }
}

export function sincronizarThemeColorWeb(corHex: string): void {
  if (typeof document === 'undefined' || !corHex) return;
  try {
    let meta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
    if (!meta) {
      meta = document.createElement('meta');
      meta.setAttribute('name', 'theme-color');
      document.head?.appendChild(meta);
    }
    meta.setAttribute('content', corHex);
  } catch {
    // Ambiente sem DOM completo.
  }
}

interface BarraDeTituloDoNavegador extends EventTarget {
  visible: boolean;
  getTitlebarAreaRect: () => DOMRect;
}

function barraDeTituloDoNavegador(): BarraDeTituloDoNavegador | undefined {
  if (typeof navigator === 'undefined') return undefined;
  return (navigator as Navigator & { windowControlsOverlay?: BarraDeTituloDoNavegador }).windowControlsOverlay;
}

function alturaDaBarraDeTitulo(): number {
  const barra = barraDeTituloDoNavegador();
  return barra?.visible ? Math.round(barra.getTitlebarAreaRect().height) : 0;
}

function assinarBarraDeTitulo(aviso: () => void): () => void {
  const barra = barraDeTituloDoNavegador();
  if (!barra) return () => undefined;
  const modo = typeof window.matchMedia === 'function' ? window.matchMedia('(display-mode: window-controls-overlay)') : null;
  // `geometrychange` vem ao recolher/abrir a barra e ao redimensionar a janela; o modo de exibição, por garantia.
  barra.addEventListener('geometrychange', aviso);
  modo?.addEventListener?.('change', aviso);
  return () => {
    barra.removeEventListener('geometrychange', aviso);
    modo?.removeEventListener?.('change', aviso);
  };
}

/**
 * Altura da barra de título que o PWA instalado no PC ocupa (Window Controls Overlay do Chrome/Edge); 0 em todo o resto
 * (aba do navegador, celular, barra recolhida pela pessoa).
 */
export function useAlturaDaBarraDeTitulo(): number {
  return useSyncExternalStore(assinarBarraDeTitulo, alturaDaBarraDeTitulo, () => 0);
}
