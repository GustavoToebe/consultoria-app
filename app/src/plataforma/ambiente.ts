export type SistemaDesktop = 'windows' | 'macos' | 'outro';

interface JanelaComTauri extends Window {
  __TAURI_INTERNALS__?: unknown;
}

interface NavigatorComUserAgentData extends Navigator {
  userAgentData?: {
    platform?: string;
  };
}

/**
 * Indica se a aplicação está rodando dentro do WebView do aplicativo desktop (Tauri 2).
 */
export function ehDesktop(): boolean {
  if (typeof window === 'undefined') {
    return false;
  }
  const janela = window as JanelaComTauri;
  return '__TAURI_INTERNALS__' in janela && janela.__TAURI_INTERNALS__ != null;
}

/**
 * Identifica o sistema operacional do ambiente desktop.
 */
export function sistemaDesktop(): SistemaDesktop {
  if (typeof navigator === 'undefined') {
    return 'outro';
  }

  const nav = navigator as NavigatorComUserAgentData;
  const textoPlataforma = [
    nav.userAgentData?.platform ?? '',
    nav.platform ?? '',
    nav.userAgent ?? '',
  ]
    .join(' ')
    .toLowerCase();

  if (textoPlataforma.includes('win')) {
    return 'windows';
  }

  if (textoPlataforma.includes('mac') || textoPlataforma.includes('darwin')) {
    return 'macos';
  }

  return 'outro';
}

/**
 * Retorna verdadeiro quando executando no Tauri ou quando o build foi marcado com a flag de ambiente desktop.
 */
export function emAmbienteDesktopOuFlag(): boolean {
  const flag = process.env.EXPO_PUBLIC_AMBIENTE_DESKTOP?.trim().toLowerCase();
  return ehDesktop() || flag === '1' || flag === 'dev';
}
