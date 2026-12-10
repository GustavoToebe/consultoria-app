import { LARGURA_FAIXA_LARGA, LARGURA_FAIXA_NORMAL, LARGURA_FAIXA_ULTRALARGA } from '../tema/tokens';
import { LARGURA_DOIS_VIDEOS } from './gradeDosVideos';

/** A partir desta largura de grade, cinco planos por linha (entre a faixa larga e a ultralarga). */
const GRADE_DE_CINCO = 2000;

/**
 * Colunas da grade de planos (financeiro em tela larga, 23/11; `docs/planos/financeiro-em-tela-larga.md`), pela largura da
 * própria grade e a régua de faixas (`faixaDeLargura`), a mesma da aba Vídeos: 4 a partir de 1600 px, 3 de 1024 a 1600,
 * 2 de 600 a 1024 e 1 abaixo. Tela larga (revisão de 24/11): 5 a partir de 2000 e 6 a partir de 2400, para o cartão
 * (nome, valor e uma linha) não passar de ~500 px em 3440. O espaço extra vira coluna, nunca cartão esticado: com menos planos que o teto, as colunas
 * ficam (os cartões à esquerda). Com mais, o teto desce até a última linha não ter um cartão sozinho, quando der, e as linhas
 * equilibram e esticam (`ultimaLinhaDosPlanos`, 09/12): aí o cartão passa dos ~500 px (8 planos em 3440: 4 + 4, ~750 cada).
 */
export function colunasDosPlanos(largura: number, quantidade: number): number {
  const teto = largura >= LARGURA_FAIXA_ULTRALARGA ? 6 : largura >= GRADE_DE_CINCO ? 5 : largura >= LARGURA_FAIXA_LARGA ? 4 : largura >= LARGURA_FAIXA_NORMAL ? 3 : largura >= LARGURA_DOIS_VIDEOS ? 2 : 1;
  if (quantidade <= teto) return teto;
  for (let colunas = teto; colunas > 1; colunas -= 1) if (quantidade % colunas !== 1) return colunas;
  return teto;
}

/**
 * A última linha da grade de planos (09/12, sem faixa vazia embaixo das colunas): com mais planos que colunas, as linhas
 * ficam equilibradas e cada uma divide a largura toda (`ui/Grade` com `ultimaLinha="esticar"`, como a `GradeDeIndicadores`):
 * 8 planos em 5 colunas viram 4 + 4, e nenhuma coluna termina uma linha antes das outras. Com uma linha só, as colunas ficam
 * (os cartões à esquerda, sem esticar).
 */
export function ultimaLinhaDosPlanos(largura: number, quantidade: number): 'igual' | 'esticar' {
  return quantidade > colunasDosPlanos(largura, quantidade) ? 'esticar' : 'igual';
}
