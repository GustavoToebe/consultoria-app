/**
 * Quando a web pode trocar de versão sozinha (28/12, `docs/planos/web-atualiza-sozinha-28-12.md`). Tudo puro: o DOM, o
 * relógio e a rede ficam em `pwa/useTrocaAutomatica` e `pwa/sinaisDeUso`. A versão em si (o que é "nova") é do
 * `dominio/versaoDoApp`.
 */

/** Tempo em segundo plano que faz a volta ao app valer como momento de trocar. */
export const SEGUNDO_PLANO_MS = 2 * 60_000;
/** Livre por este tempo seguido antes de trocar: não recarrega entre salvar e navegar ou entre duas janelas. */
export const CALMA_MS = 800;
/** Quem estava ocupado troca assim que termina, mas não por cima de um toque recente. */
export const SEM_TOQUE_MS = 3_000;
/** A barra "Nova versão" só aparece depois deste tempo sem a troca automática ter sido possível. */
export const BARRA_APOS_MS = 30 * 60_000;
/** Intervalo mínimo entre duas trocas automáticas na mesma aba (deploy indo e voltando). */
export const INTERVALO_ENTRE_TROCAS_MS = 5 * 60_000;
/** Trocas automáticas rumo à mesma versão que não pegaram (uma por abertura); depois disso, só pela barra. */
export const MAXIMO_DE_TENTATIVAS = 2;

export interface EstadoDaTroca {
  /** Último gatilho (abertura, volta do segundo plano, troca de tela); nulo = nenhum ainda. */
  gatilhoEm: number | null;
  /** Um momento de trocar chegou com a pessoa ocupada: troca quando ela terminar. */
  adiada: boolean;
  livreDesde: number | null;
  /** A versão nova já foi avaliada ao menos uma vez. */
  vista: boolean;
}

/** A abertura é um gatilho no instante zero: vale enquanto a pessoa não tocar em nada. */
export const TROCA_AO_ABRIR: EstadoDaTroca = { gatilhoEm: 0, adiada: false, livreDesde: null, vista: false };

export const comGatilho = (e: EstadoDaTroca, agora: number): EstadoDaTroca => ({ ...e, gatilhoEm: agora });

/**
 * Um passo, com versão nova conhecida. `toqueEm` = último toque, tecla ou rolagem (-1 = nenhum). O gatilho só vale se não
 * houve toque depois dele. Ocupado com gatilho valendo (ou ao descobrir a versão) deixa a troca adiada.
 */
export function avaliarTroca(e: EstadoDaTroca, { agora, toqueEm, ocupado }: { agora: number; toqueEm: number; ocupado: boolean }): { estado: EstadoDaTroca; trocar: boolean } {
  const gatilhoVale = e.gatilhoEm !== null && toqueEm <= e.gatilhoEm;
  if (ocupado) return { estado: { ...e, vista: true, livreDesde: null, adiada: e.adiada || gatilhoVale || !e.vista }, trocar: false };
  const livreDesde = e.livreDesde ?? agora;
  const calmo = agora - livreDesde >= CALMA_MS;
  const trocar = calmo && (gatilhoVale || (e.adiada && agora - toqueEm >= SEM_TOQUE_MS));
  return { estado: { ...e, vista: true, livreDesde }, trocar };
}

/** Marca gravada no aparelho antes de cada troca automática; sobrando na abertura seguinte, a troca não pegou. */
export interface TentativaDeTroca {
  versao: string;
  tentativas: number;
  em: string;
}

export function lerTentativaDeTroca(texto: string | null): TentativaDeTroca | null {
  if (!texto) return null;
  try {
    const t = JSON.parse(texto) as Partial<TentativaDeTroca> | null;
    return t && typeof t.versao === 'string' && typeof t.tentativas === 'number' && typeof t.em === 'string' ? (t as TentativaDeTroca) : null;
  } catch {
    return null;
  }
}

export const tentativasEsgotadas = (t: TentativaDeTroca | null, versao: string): boolean =>
  t?.versao === versao && t.tentativas >= MAXIMO_DE_TENTATIVAS;

export const proximaTentativa = (t: TentativaDeTroca | null, versao: string, agora: Date): TentativaDeTroca => ({
  versao,
  tentativas: t?.versao === versao ? t.tentativas + 1 : 1,
  em: agora.toISOString(),
});

/** Os pacotes que o `index.html` novo cita: baixados antes de recarregar (sem tela branca nem página pela metade). */
export function pacotesDoHtml(html: string): string[] {
  return [...new Set([...html.matchAll(/\b(?:src|href)\s*=\s*["'](\/_expo\/static\/[^"']+)["']/g)].map((m) => m[1]!))];
}

/** A meta `overtraining-version` de um `index.html` baixado. */
export function versaoDoHtml(html: string): string | null {
  return /<meta name="overtraining-version" content="([0-9a-f]{12})"/.exec(html)?.[1] ?? null;
}
