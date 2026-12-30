import { useSyncExternalStore } from 'react';

import type { Area } from './areaDaRota';

/**
 * Carregamento das áreas da web (`rotasPorArea.tsx` registra quem busca cada uma). No celular e no modo de desenvolvimento
 * ninguém registra nada: tudo está no pacote e as funções daqui não fazem nada.
 */
export interface ModuloDaRota {
  default: React.ComponentType<object>;
}
export type TelasDaArea = (arquivo: string) => ModuloDaRota;
export type EstadoDaArea = 'parada' | 'carregando' | 'pronta' | 'falhou';

const ESPERA_PARA_REPETIR_MS = 1500;
const CHAVE_ULTIMA = 'treinos:ultimaArea';

const buscadores = new Map<Area, () => Promise<TelasDaArea>>();
const telas = new Map<Area, TelasDaArea>();
const estados = new Map<Area, EstadoDaArea>();
const ouvintes = new Set<() => void>();
let esperas = 0;

function avisar(): void {
  for (const ouvinte of ouvintes) ouvinte();
}

function mudar(area: Area, estado: EstadoDaArea): void {
  estados.set(area, estado);
  avisar();
}

function assinar(ouvinte: () => void): () => void {
  ouvintes.add(ouvinte);
  return () => void ouvintes.delete(ouvinte);
}

const esperar = (ms: number) => new Promise<void>((resolver) => setTimeout(resolver, ms));

export function registrarArea(area: Area, buscar: () => Promise<TelasDaArea>): void {
  buscadores.set(area, buscar);
}

export const estadoDaArea = (area: Area): EstadoDaArea => estados.get(area) ?? 'parada';
export const telasDaArea = (area: Area): TelasDaArea | undefined => telas.get(area);

/** Baixa a área (uma vez só). Uma falha passageira da rede é repetida uma vez antes de virar "falhou". */
export async function carregarArea(area: Area): Promise<void> {
  const buscar = buscadores.get(area);
  const estado = estadoDaArea(area);
  if (!buscar || estado === 'carregando' || estado === 'pronta') return;
  mudar(area, 'carregando');
  try {
    telas.set(area, await buscar().catch(() => esperar(ESPERA_PARA_REPETIR_MS).then(buscar)));
    mudar(area, 'pronta');
  } catch {
    mudar(area, 'falhou');
    return;
  }
  lembrarArea(area);
  guardarParaUsoSemInternet();
}

export const useEstadoDaArea = (area: Area): EstadoDaArea =>
  useSyncExternalStore(assinar, () => estadoDaArea(area), () => estadoDaArea(area));

/** Uma tela aberta está esperando a área dela: a abertura continua, em vez de sair para mostrar outra espera. */
export function marcarEspera(): () => void {
  esperas += 1;
  avisar();
  return () => {
    esperas -= 1;
    avisar();
  };
}
export const useTelaEsperando = (): boolean => useSyncExternalStore(assinar, () => esperas > 0, () => false);

function lembrarArea(area: Area): void {
  if (area === 'publicas') return;
  try {
    localStorage.setItem(CHAVE_ULTIMA, area);
  } catch {
    // Sem armazenamento: só perde o adiantamento na próxima abertura.
  }
}

export function ultimaArea(): Area | null {
  try {
    const guardada = localStorage.getItem(CHAVE_ULTIMA);
    return guardada === 'aluno' || guardada === 'treinador' ? guardada : null;
  } catch {
    return null;
  }
}

/**
 * Na primeira visita o service worker assume a página depois de os arquivos já terem sido baixados: sem este aviso, a área
 * só ficaria guardada na segunda visita e o app não abriria sem internet.
 */
function guardarParaUsoSemInternet(): void {
  if (typeof navigator === 'undefined' || !('serviceWorker' in navigator) || typeof performance === 'undefined') return;
  const enderecos = performance
    .getEntriesByType('resource')
    .map((recurso) => new URL(recurso.name))
    .filter((endereco) => endereco.origin === location.origin && endereco.pathname.startsWith('/_expo/static/'))
    .map((endereco) => endereco.pathname);
  navigator.serviceWorker.ready
    .then((registro) => registro.active?.postMessage({ type: 'GUARDAR_ESTATICOS', enderecos }))
    .catch(() => undefined);
}
