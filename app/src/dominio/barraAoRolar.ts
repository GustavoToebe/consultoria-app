/**
 * Barra de baixo do aluno no celular que sai da frente ao rolar (como no YouTube): esconde ao rolar para baixo, volta ao
 * rolar para cima e fica sempre à vista perto do topo. Regra pura, chamada a cada evento de rolagem da tela.
 */

/** Até aqui (px do topo) a barra fica sempre visível. */
export const TOPO_DA_BARRA = 24;
/** Movimento acumulado (px) na mesma direção para trocar de estado: o tremor do dedo não faz a barra piscar. */
export const LIMIAR_DA_BARRA = 12;

export interface EstadoDaBarra {
  escondida: boolean;
  /** Movimento somado na direção atual (positivo = descendo); zera ao trocar de direção. */
  acumulado: number;
}

export const BARRA_VISIVEL: EstadoDaBarra = { escondida: false, acumulado: 0 };

/**
 * A barra só pode sair quando vale (`ativo`: celular, fora da tela do exercício), não há descanso correndo (`fixa`: o
 * cronômetro fica à vista com a barra, decisão de 29/11), o leitor de tela está desligado e o foco não está num campo
 * nem no teclado (`foco`).
 */
export const barraPodeEsconder = ({ ativo, fixa, leitor, foco }: { ativo: boolean; fixa: boolean; leitor: boolean; foco: boolean }): boolean =>
  ativo && !fixa && !leitor && !foco;

/**
 * Próximo estado da barra. `anterior` e `atual` são o deslocamento da rolagem; `maximo` é o quanto dá para rolar
 * (conteúdo − janela). O "elástico" das pontas (negativo ou além do máximo) não conta: o estado fica como está.
 */
export function proximaBarra({ anterior, atual, maximo, estado }: { anterior: number; atual: number; maximo: number; estado: EstadoDaBarra }): EstadoDaBarra {
  if (maximo <= TOPO_DA_BARRA || atual <= TOPO_DA_BARRA) return BARRA_VISIVEL;
  if (atual > maximo || anterior < 0 || anterior > maximo) return estado;
  const passo = atual - anterior;
  if (passo === 0) return estado;
  const mesmaDirecao = Math.sign(passo) === Math.sign(estado.acumulado);
  const acumulado = mesmaDirecao ? estado.acumulado + passo : passo;
  if (acumulado >= LIMIAR_DA_BARRA) return { escondida: true, acumulado };
  if (acumulado <= -LIMIAR_DA_BARRA) return { escondida: false, acumulado };
  return { escondida: estado.escondida, acumulado };
}
