import { useEffect, useState } from 'react';

import type { DestinoDoPainel, PedidoDoPainel, PreferenciasDoPainel, ResumoDoPainel } from '../dominio/painelFlutuante';
import type { VisaoDoRelogio } from '../dominio/relogio';
import type { ContaDoBancoDesktop } from '../offline/repositorioDesktop';
import { ehDesktop } from '../plataforma/ambiente';
import { invocarComandoDesktop, ouvirEventoDesktop } from '../plataforma/ponteDesktop';
import { escutarRelogio } from './relogioDesktop';

// A ponte do painel flutuante (`painel.rs`): a janela principal publica o resumo e atende os pedidos; o painel só lê e pede.

export const EVENTO_DO_PAINEL = 'overtraining:painel';
export const EVENTO_DO_PEDIDO = 'overtraining:painel-pedido';
export const EVENTO_DO_ABRIR = 'overtraining:painel-abrir';

export interface RetratoDoPainel { preferencias: PreferenciasDoPainel; resumo: ResumoDoPainel | null }
interface Leitura extends RetratoDoPainel { relogio: VisaoDoRelogio | null }

/** O nome da janela do app de computador (`main`, `painel`, as auxiliares); nulo fora dele. */
export function rotuloDaJanela(): string | null {
  if (!ehDesktop()) return null;
  const internals = (window as { __TAURI_INTERNALS__?: { metadata?: { currentWindow?: { label?: string } } } }).__TAURI_INTERNALS__;
  return internals?.metadata?.currentWindow?.label ?? null;
}

// ---- Janela principal ----

export const lerPainel = (): Promise<RetratoDoPainel> => invocarComandoDesktop<RetratoDoPainel>('painel_ler');
export const abrirPainel = (): Promise<void> => invocarComandoDesktop<void>('painel_abrir');
export const publicarNoPainel = (conta: ContaDoBancoDesktop, resumo: ResumoDoPainel): Promise<void> =>
  invocarComandoDesktop<void>('painel_publicar', { ...conta, resumo });
export const limparPainel = (): Promise<void> => invocarComandoDesktop<void>('painel_limpar');
export const responderAoPainel = (id: number, erro: string | null): Promise<void> => invocarComandoDesktop<void>('painel_responder', { id, erro });

// ---- A janela do painel ----

export const pedirPelaPrincipal = (pedido: PedidoDoPainel): Promise<void> => invocarComandoDesktop<void>('painel_pedir', { pedido });
export const abrirNaPrincipal = (destino: DestinoDoPainel): Promise<void> => invocarComandoDesktop<void>('painel_abrir_principal', { destino });
export const ajustarPainel = (ajuste: Partial<Omit<PreferenciasDoPainel, 'aberto'>>): Promise<void> => invocarComandoDesktop<void>('painel_ajustar', ajuste);
export const fecharPainel = (): Promise<void> => invocarComandoDesktop<void>('painel_fechar');
export const arrastarPainel = (): void => void invocarComandoDesktop<void>('janela_iniciar_arraste').catch(() => undefined);

/** O estado do painel: o que ele leu ao abrir e o que chega depois. `null` enquanto não leu. */
export function usePainel(): RetratoDoPainel | null {
  const [retrato, setRetrato] = useState<RetratoDoPainel | null>(null);
  useEffect(() => {
    let vivo = true;
    let chegou = false;
    const limpezas: (() => void)[] = [];
    const guardar = (soltar: () => void) => { if (vivo) limpezas.push(soltar); else soltar(); };
    void (async () => {
      // Ouvir antes de ler: nada que aconteça no meio se perde, e o evento que chegou antes vale mais que a leitura.
      guardar(await ouvirEventoDesktop<RetratoDoPainel>(EVENTO_DO_PAINEL, (novo) => { chegou = true; if (vivo) setRetrato(novo); }));
      guardar(await escutarRelogio(async () => {
        const { relogio, preferencias, resumo } = await invocarComandoDesktop<Leitura>('painel_ler');
        if (vivo && !chegou) setRetrato({ preferencias, resumo });
        return relogio;
      }));
    })().catch(() => undefined);
    return () => {
      vivo = false;
      for (const soltar of limpezas) soltar();
    };
  }, []);
  return retrato;
}
