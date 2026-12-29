import type { EuResponse } from '../api/tipos';

export interface RelogioDoTeste {
  fim: number;
  servidor: number;
  ancora: number;
}

export const DIA_MS = 86_400_000;
export const DIAS_DO_TESTE = 7;

export function ancorarPrazoTeste(prazo: EuResponse['prazoTeste'], ancora = performance.now()): RelogioDoTeste | null {
  if (!prazo) return null;
  const fim = Date.parse(prazo.terminaEm);
  const servidor = Date.parse(prazo.servidorEm);
  return Number.isFinite(fim) && Number.isFinite(servidor) ? { fim, servidor, ancora } : null;
}

export function estadoDoPrazo(relogio: RelogioDoTeste, agora: number) {
  const restante = Math.max(0, relogio.fim - relogio.servidor - Math.max(0, agora - relogio.ancora));
  const dias = Math.ceil(restante / DIA_MS);
  const segundos = Math.ceil(restante / 1_000);
  const cronometro = [Math.floor(segundos / 3_600), Math.floor(segundos / 60) % 60, segundos % 60]
    .map((n) => String(n).padStart(2, '0')).join(':');
  return {
    dias,
    cronometro,
    diasNaBarra: Math.min(dias, DIAS_DO_TESTE),
    proximaAtualizacao: dias > 1 ? (restante - (dias - 1) * DIA_MS) : restante % 1_000 || 1_000,
  };
}

export function ultimoDiaDoTeste(fim: number): string {
  return new Intl.DateTimeFormat('pt-BR', { timeZone: 'America/Sao_Paulo', day: '2-digit', month: '2-digit' })
    .format(fim - 1);
}

/** O dia do mês (Brasília) em que o acesso fecha: o seguinte ao último do teste. */
export function diaDoFechamento(fim: number): string {
  return new Intl.DateTimeFormat('pt-BR', { timeZone: 'America/Sao_Paulo', day: 'numeric' }).format(fim);
}
