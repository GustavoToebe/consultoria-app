/**
 * Aviso de versão nova da web (D20/D21, 14/12). O `pos-export-pwa.mjs` grava a mesma versão (12 hex do hash do export)
 * em `/version.json` e na meta `overtraining-version` do `index.html`; o app compara a que veio embutida com a do
 * servidor. Tudo aqui é puro: o `fetch`, o DOM e o relógio ficam em `pwa/useVersaoNova`.
 */

import { dataEmBrasilia, hojeEmBrasilia } from './agendaPresencial';
import { dataSemAnoCorrente } from './datasRelativas';

export interface VersaoPublicada {
  versao: string;
  /** Nula = nenhuma versão obrigatória. Preenchida, quem não está nela nem na atual é obrigado a atualizar. */
  versaoMinima: string | null;
}

export type SituacaoDaVersao = 'atual' | 'nova' | 'obrigatoria';

const HASH = /^[0-9a-f]{12}$/;

/** A meta do `index.html`; fora do formato (Metro em desenvolvimento, sem a meta) = nula, e o aviso nunca aparece. */
export function versaoEmbutidaValida(conteudo: string | null | undefined): string | null {
  return conteudo && HASH.test(conteudo) ? conteudo : null;
}

/**
 * O corpo de `/version.json` vem da rede: qualquer coisa fora do formato (o `index.html` do fallback do SPA, JSON
 * torto, versão que não é hash) vale "não sei", nunca "versão nova".
 */
export function lerVersaoPublicada(corpo: unknown): VersaoPublicada | null {
  if (typeof corpo !== 'object' || corpo === null) return null;
  const { versao, versaoMinima } = corpo as Record<string, unknown>;
  if (typeof versao !== 'string' || !HASH.test(versao)) return null;
  if (versaoMinima !== null && versaoMinima !== undefined && (typeof versaoMinima !== 'string' || !HASH.test(versaoMinima))) return null;
  return { versao, versaoMinima: versaoMinima ?? null };
}

/**
 * Compara a versão embutida com a publicada. Sem uma das duas, `atual` (não avisa à toa).
 * shortcut: hash não tem ordem, então `versaoMinima` só sabe dizer "esta ou a atual"; quem estiver numa intermediária
 * também é obrigado. Trocar por número de build crescente se um dia houver versão obrigatória de verdade.
 */
export function situacaoDaVersao(
  embutida: string | null,
  publicada: VersaoPublicada | null,
  jaAtualizouPara: string | null = null,
): SituacaoDaVersao {
  if (!embutida || !publicada || publicada.versao === embutida) return 'atual';
  // Já recarregou nesta aba rumo a esta versão e o navegador ainda entregou a antiga: avisar de novo não resolve
  // (o aviso voltava a cada recarregar, 15/12). Uma versão mais nova que essa volta a avisar.
  if (jaAtualizouPara === publicada.versao) return 'atual';
  if (publicada.versaoMinima !== null && publicada.versaoMinima !== embutida) return 'obrigatoria';
  return 'nova';
}

/** "Depois": a barra some por 30 minutos ou até a próxima troca de rota, o que vier antes. */
export const SILENCIO_DO_DEPOIS_MS = 30 * 60_000;
/** Conferência periódica com a aba aberta (além do foco, da volta à aba e da troca de rota). */
export const INTERVALO_DA_CONFERENCIA_MS = 5 * 60_000;

/** A barra aparece? `adiada` = "Depois" ainda valendo; a versão obrigatória o ignora (vira a janela que não fecha). */
export function barraVisivel(situacao: SituacaoDaVersao, adiada: boolean): boolean {
  return situacao === 'obrigatoria' || (situacao === 'nova' && !adiada);
}

/** "28/12" (com o ano só se for outro), no dia de Brasília. */
export function diaDoInstante(iso: string, hoje: string = hojeEmBrasilia()): string | null {
  return Number.isNaN(Date.parse(iso)) ? null : dataSemAnoCorrente(dataEmBrasilia(iso), hoje);
}

/** Dia da versão em uso, do valor de `versaoDoCliente` (`tipo/AAAAMMDDHHmm[/runtime]`, em UTC); nulo sem o número. */
export function diaDaVersao(versaoDoCliente: string | null, agora: Date = new Date()): string | null {
  const m = /^\w+\/(\d{4})(\d{2})(\d{2})(\d{2})(\d{2})(\/|$)/.exec(versaoDoCliente ?? '');
  return m ? diaDoInstante(`${m[1]}-${m[2]}-${m[3]}T${m[4]}:${m[5]}:00Z`, hojeEmBrasilia(agora)) : null;
}

/** `null` = não deu para conferir: só a data, sem afirmar que está atualizado. */
export function textoDaVersaoEmUso(dia: string, situacao: 'atual' | 'nova' | null): string {
  const base = `Versão de ${dia}`;
  if (situacao === null) return base;
  return situacao === 'atual' ? `${base}, atualizado` : `${base}, há uma versão nova`;
}
