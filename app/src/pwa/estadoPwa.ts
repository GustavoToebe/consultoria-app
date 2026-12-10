export interface SnapshotPwa {
  suportado: boolean;
  instalado: boolean;
  podeInstalar: boolean;
  iosSafari: boolean;
  atualizacaoDisponivel: boolean;
  instalando: boolean;
}

const SNAPSHOT_NATIVO: SnapshotPwa = {
  suportado: false,
  instalado: false,
  podeInstalar: false,
  iosSafari: false,
  atualizacaoDisponivel: false,
  instalando: false,
};

/** No app nativo (Android/iOS) o PWA não se aplica: retorno no-op. */
export function iniciarPwaWeb(): () => void {
  return () => undefined;
}

export function useEstadoPwa(): SnapshotPwa {
  return SNAPSHOT_NATIVO;
}

export function instalarPwa(): Promise<'aceito' | 'recusado' | 'indisponivel'> {
  return Promise.resolve('indisponivel');
}

export function aplicarAtualizacaoPwa(): void {
  // Sem Service Worker no app nativo.
}

export function notificarLimpezaDeSessaoPwa(): void {
  // Sem Service Worker no app nativo.
}

export function sincronizarThemeColorWeb(_corHex: string): void {
  // Sem meta theme-color no app nativo.
}

/** Barra de título do PWA no PC: não existe no app nativo. */
export function useAlturaDaBarraDeTitulo(): number {
  return 0;
}
