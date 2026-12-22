/** Rolagem horizontal das `Abas` e da `FaixaRolavel` (C5): a aba ativa entra inteira na vista, fora do esmaecido das bordas. */

export interface Faixa {
  x: number;
  largura: number;
}

/**
 * Deslocamento para `caixa` ficar inteira dentro de `vista` (com `folga` de cada lado, a largura do esmaecido), preso
 * entre 0 e o fim do conteúdo (`total`); `null` se ela já está à vista. Aba que só cabe sem a folga fica no meio; mais larga
 * que a vista, alinha pelo começo.
 */
export function deslocamentoParaVer(caixa: Faixa, vista: Faixa, folgaPedida: number, total: number): number | null {
  const sobra = (vista.largura - caixa.largura) / 2;
  const folga = sobra >= 0 ? Math.min(folgaPedida, sobra) : folgaPedida;
  const inicio = caixa.x - folga;
  const fim = caixa.x + caixa.largura + folga;
  const fimDaVista = vista.x + vista.largura;
  if (inicio >= vista.x && fim <= fimDaVista) return null;
  const alvo = fim > fimDaVista ? Math.min(inicio, fim - vista.largura) : inicio;
  const limite = Math.max(0, total - vista.largura);
  const preso = Math.max(0, Math.min(alvo, limite));
  return preso === vista.x ? null : preso;
}

/**
 * De que lado da faixa sobra conteúdo escondido (o esmaecido e a seta daquele lado), pela posição da rolagem, a largura
 * visível e a do conteúdo. Tolerância de 1 px: o arredondamento do navegador não acende seta em faixa que cabe.
 */
export function ladosEscondidos(posicao: number, visivel: number, total: number): { esquerda: boolean; direita: boolean } {
  const sobra = total - visivel;
  return { esquerda: sobra > 1 && posicao > 1, direita: sobra > 1 && posicao < sobra - 1 };
}

/**
 * Quanto o ponteiro anda (px) antes de o gesto virar arrasto: abaixo disso é clique (a mão treme ao clicar); a partir
 * dele a faixa rola junto e o clique de quando soltar é engolido.
 */
export const LIMIAR_DO_ARRASTO = 6;
export const passouDoLimiar = (deslocamento: number, limiar = LIMIAR_DO_ARRASTO) => Math.abs(deslocamento) >= limiar;

const limitar = (x: number, visivel: number, total: number) => Math.max(0, Math.min(x, Math.max(0, total - visivel)));

/**
 * Para onde a roda leva a faixa: o eixo que mais andou (a roda comum só tem o vertical; o trackpad, os dois), em linhas
 * (`modo` 1, Firefox) convertidas para px. `null` = não há para onde ir (a faixa cabe ou já está na ponta daquele lado):
 * aí a roda segue para a página, e a faixa não prende a rolagem de quem só passa o mouse por cima.
 */
export function destinoDaRoda(posicao: number, visivel: number, total: number, dx: number, dy: number, modo = 0): number | null {
  const delta = (Math.abs(dx) > Math.abs(dy) ? dx : dy) * (modo === 1 ? 16 : modo === 2 ? visivel : 1);
  if (!delta) return null;
  const destino = limitar(posicao + delta, visivel, total);
  return Math.abs(destino - posicao) < 1 ? null : destino;
}

/** A seta ‹ › anda 80% da largura visível (o último item de antes continua à vista, como referência). */
export function destinoDaSeta(lado: 'esquerda' | 'direita', posicao: number, visivel: number, total: number): number {
  const passo = Math.max(1, Math.round(visivel * 0.8));
  return limitar(posicao + (lado === 'direita' ? passo : -passo), visivel, total);
}
