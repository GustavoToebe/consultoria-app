import { useEffect, useState, useSyncExternalStore } from 'react';

import type { AcaoDoRelogio, VisaoDoRelogio } from '../dominio/relogio';
import type { ContaDoBancoDesktop } from '../offline/repositorioDesktop';
import { invocarComandoDesktop, ouvirEventoDesktop } from '../plataforma/ponteDesktop';

/** O Rust manda o retrato inteiro quando algo muda, para todas as janelas; `null` = a conta fechou. */
export const EVENTO_DO_RELOGIO = 'overtraining:relogio';

export interface EstadoDoRelogio {
  visao: VisaoDoRelogio | null;
  /** `performance.now()` da chegada: o que resta anda a partir daqui, e mudar a hora do computador não mexe. */
  recebidoEm: number;
  falhou: boolean;
  compartilhado: boolean;
}

const VAZIO: EstadoDoRelogio = { visao: null, recebidoEm: 0, falhou: false, compartilhado: false };
let estado = VAZIO;
let conta: ContaDoBancoDesktop | null = null;
const ouvintes = new Set<() => void>();

function mudar(novo: Partial<EstadoDoRelogio>) {
  estado = { ...estado, ...novo };
  for (const avisar of ouvintes) avisar();
}

function receber(visao: VisaoDoRelogio | null) {
  if (!visao) { mudar({ visao: null }); return; }
  // A resposta do comando e o evento chegam fora de ordem; o retrato mais velho não volta.
  if (estado.visao && visao.ordem < estado.visao.ordem) return;
  mudar({ visao, recebidoEm: performance.now(), falhou: false });
}

async function abrir(compartilhado: boolean): Promise<void> {
  const pedida = conta;
  if (!pedida) return;
  const visao = await invocarComandoDesktop<VisaoDoRelogio>('relogio_abrir', { ...pedida, computadorCompartilhado: compartilhado });
  if (pedida !== conta) return;
  mudar({ compartilhado });
  receber(visao);
}

/** Abre o relógio de quem entrou e acompanha as mudanças. Devolve a limpeza, que esquece o que é da conta. */
export function acompanharRelogio(daConta: ContaDoBancoDesktop, lerCompartilhado: () => Promise<boolean>): () => void {
  conta = daConta;
  let parar: (() => void) | null = null;
  const minha = daConta;
  void (async () => {
    try {
      // Ouvir antes de abrir: nada que aconteça no meio se perde.
      const soltar = await ouvirEventoDesktop<VisaoDoRelogio | null>(EVENTO_DO_RELOGIO, receber);
      if (conta !== minha) { soltar(); return; }
      parar = soltar;
      await abrir(await lerCompartilhado());
    } catch {
      if (conta === minha) mudar({ falhou: true });
    }
  })();
  return () => {
    parar?.();
    if (conta !== minha) return;
    conta = null;
    mudar(VAZIO);
  };
}

/** O painel flutuante só escuta: quem abre e fecha o relógio é a janela principal. */
export async function escutarRelogio(lerAgora: () => Promise<VisaoDoRelogio | null>): Promise<() => void> {
  const soltar = await ouvirEventoDesktop<VisaoDoRelogio | null>(EVENTO_DO_RELOGIO, receber);
  const visao = await lerAgora();
  if (visao) receber(visao);
  return soltar;
}

/** Tentar de novo depois de a abertura falhar. */
export async function reabrirRelogio(): Promise<void> {
  mudar({ falhou: false });
  await abrir(estado.compartilhado).catch(() => mudar({ falhou: true }));
}

/** "Computador compartilhado" mudou: o relógio passa do disco para a memória, ou volta. */
export async function mudarModoDoRelogio(compartilhado: boolean): Promise<void> {
  await abrir(compartilhado);
}

export async function agirNoRelogio(acao: AcaoDoRelogio): Promise<void> {
  const minha = conta;
  const visao = await invocarComandoDesktop<VisaoDoRelogio>('relogio_agir', { acao });
  if (conta === minha) receber(visao);
}

const assinar = (avisar: () => void) => {
  ouvintes.add(avisar);
  return () => { ouvintes.delete(avisar); };
};

export const useRelogio = (): EstadoDoRelogio => useSyncExternalStore(assinar, () => estado, () => VAZIO);

/** Milissegundos desde que o retrato chegou, a cada `passo`; parado (`anda` falso) não redesenha. Só quem mostra o tempo usa. */
export function usePassou(anda: boolean, passo = 250): number {
  const { recebidoEm } = useRelogio();
  const [agora, setAgora] = useState(0);
  useEffect(() => {
    if (!anda) return;
    const tique = setInterval(() => setAgora(performance.now()), passo);
    return () => clearInterval(tique);
  }, [anda, passo]);
  return anda ? Math.max(0, agora - recebidoEm) : 0;
}
