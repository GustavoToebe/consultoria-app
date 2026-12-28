import { ehDesktop } from '../plataforma/ambiente';
import { invocarComandoDesktop } from '../plataforma/ponteDesktop';

/**
 * Na web o refresh fica no cookie HttpOnly `TREINOS_REFRESH` (o JS não lê) e o access token só em memória.
 * Nada vai para localStorage. No aplicativo desktop (Tauri), o refresh fica exclusivamente no cofre nativo do sistema
 * operacional gerenciado pelo processo Rust — a WebView nunca recebe o token puro.
 */

export const MARCADOR_REFRESH_DESKTOP = '__DESKTOP_COFRE__';

interface EstadoSessaoDesktopResumo {
  autenticado: boolean;
  temRefreshNoCofre: boolean;
}

export async function temSessaoSalva(): Promise<boolean> {
  if (!ehDesktop()) {
    return false;
  }
  try {
    const estado = await invocarComandoDesktop<EstadoSessaoDesktopResumo>('sessao_estado');
    return Boolean(estado.autenticado || estado.temRefreshNoCofre);
  } catch {
    return false;
  }
}

export async function lerRefresh(): Promise<string | null> {
  if (!ehDesktop()) {
    return null;
  }
  return (await temSessaoSalva()) ? MARCADOR_REFRESH_DESKTOP : null;
}

export async function salvarRefresh(_token: string): Promise<void> {
  // Na web o servidor grava o cookie HttpOnly; no desktop o Rust grava direto no cofre nativo do SO.
}

export async function apagarRefresh(): Promise<void> {
  if (!ehDesktop()) {
    // Na web o logout limpa o cookie no servidor.
    return;
  }
  try {
    await invocarComandoDesktop<void>('sessao_encerrar', {
      entrada: { motivo: 'limpeza_local', revogarRemoto: false },
    });
  } catch {
    // Limpeza local segue mesmo se o backend já estiver encerrando.
  }
}

export async function limparRefresh(): Promise<void> {
  await apagarRefresh();
}
