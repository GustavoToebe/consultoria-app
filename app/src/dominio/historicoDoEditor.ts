/**
 * Desfazer e refazer dos editores (R1128-C08, 01/12): pilhas do conteúdo de antes de cada alteração, só em memória. Cada
 * entrada guarda o conteúdo inteiro (o editor é imutável: é a referência de antes, sem cópia). Digitar seguido no mesmo
 * campo (mesma `chave` em até `JANELA_DE_DIGITACAO_MS`) vira uma entrada só. Alteração nova apaga o "refazer".
 */

/** Quantas alterações o editor lembra para desfazer. */
export const LIMITE_DO_HISTORICO = 50;
/** Alterações com a mesma `chave` mais próximas que isto contam como uma (digitação num campo). */
export const JANELA_DE_DIGITACAO_MS = 1000;

export interface EntradaDoHistorico<C> {
  /** O que a alteração fez, para o botão: "Desfazer: <rótulo>". */
  rotulo: string;
  /** O conteúdo antes da alteração (no `passado`) ou depois dela (no `futuro`). */
  conteudo: C;
  /** Campo digitado (junta digitação seguida); sem chave, cada alteração é uma entrada. */
  chave?: string;
  /** Quando (ms) a entrada foi tocada pela última vez. */
  em: number;
}

export interface Historico<C> {
  passado: EntradaDoHistorico<C>[];
  futuro: EntradaDoHistorico<C>[];
}

export const historicoVazio = <C>(): Historico<C> => ({ passado: [], futuro: [] });

/** Empilha `anterior` (o conteúdo antes da alteração `rotulo`). */
export function registrar<C>(h: Historico<C>, anterior: C, rotulo: string, agora: number, chave?: string): Historico<C> {
  const topo = h.passado[h.passado.length - 1];
  if (chave && topo?.chave === chave && agora - topo.em <= JANELA_DE_DIGITACAO_MS) {
    // Continua a mesma digitação: fica o conteúdo de antes do primeiro toque, com a hora renovada.
    return { passado: [...h.passado.slice(0, -1), { ...topo, em: agora }], futuro: [] };
  }
  const passado = [...h.passado, { rotulo, conteudo: anterior, chave, em: agora }];
  return { passado: passado.slice(Math.max(0, passado.length - LIMITE_DO_HISTORICO)), futuro: [] };
}

/** Volta à entrada do topo do `passado`; `atual` vai para o `futuro`. Nulo quando não há o que desfazer. */
export function desfazer<C>(h: Historico<C>, atual: C): { historico: Historico<C>; conteudo: C; rotulo: string } | null {
  const topo = h.passado[h.passado.length - 1];
  if (!topo) return null;
  return {
    historico: { passado: h.passado.slice(0, -1), futuro: [...h.futuro, { rotulo: topo.rotulo, conteudo: atual, em: topo.em }] },
    conteudo: topo.conteudo,
    rotulo: topo.rotulo,
  };
}

/** Refaz a última desfeita; `atual` volta ao `passado`. Nulo quando não há o que refazer. */
export function refazer<C>(h: Historico<C>, atual: C): { historico: Historico<C>; conteudo: C; rotulo: string } | null {
  const topo = h.futuro[h.futuro.length - 1];
  if (!topo) return null;
  return {
    historico: { passado: [...h.passado, { rotulo: topo.rotulo, conteudo: atual, em: topo.em }], futuro: h.futuro.slice(0, -1) },
    conteudo: topo.conteudo,
    rotulo: topo.rotulo,
  };
}

/** Rótulo do que o próximo "Desfazer" volta; nulo sem histórico. */
export const rotuloDoDesfazer = <C>(h: Historico<C>): string | null => h.passado[h.passado.length - 1]?.rotulo ?? null;
/** Rótulo do que o próximo "Refazer" refaz; nulo sem nada desfeito. */
export const rotuloDoRefazer = <C>(h: Historico<C>): string | null => h.futuro[h.futuro.length - 1]?.rotulo ?? null;
