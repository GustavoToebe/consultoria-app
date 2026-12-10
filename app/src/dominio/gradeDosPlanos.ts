import { LARGURA_FAIXA_LARGA, LARGURA_FAIXA_NORMAL, LARGURA_FAIXA_ULTRALARGA } from '../tema/tokens';
import { linhasDaGrade } from './gradeDeIndicadores';
import { LARGURA_DOIS_VIDEOS } from './gradeDosVideos';

/** Vão entre os cartões (o `espaco(2)` do `gap` da grade na aba Planos). */
const VAO = 16;
/** Largura máxima do cartão de plano (Gustavo, 10/12: ~500 a 520 px em 3440; a decisão de 24/11 era ~500). */
export const LARGURA_MAXIMA_DO_CARTAO = 520;
/** Largura da célula de `colunas` na `ui/Grade` (a mesma conta dela, com o `- 1` do arredondamento do onLayout). */
const celula = (largura: number, colunas: number) => (largura - 1 - VAO * (colunas - 1)) / colunas;

/** A partir desta largura de grade, cinco planos por linha (entre a faixa larga e a ultralarga). */
const GRADE_DE_CINCO = 2000;

/**
 * Colunas da grade de planos (financeiro em tela larga, 23/11; `docs/planos/financeiro-em-tela-larga.md`), pela largura da
 * própria grade e a régua de faixas (`faixaDeLargura`), a mesma da aba Vídeos: 4 a partir de 1600 px, 3 de 1024 a 1600,
 * 2 de 600 a 1024 e 1 abaixo. Tela larga (revisão de 24/11): 5 a partir de 2000 e 6 a partir de 2400, para o cartão
 * (nome, valor e uma linha) não passar de ~500 px em 3440. O espaço extra vira coluna, nunca cartão esticado: com menos planos que o teto, as colunas
 * ficam (os cartões à esquerda). Com mais, o teto desce até a última linha não ter um cartão sozinho, quando der, e as linhas
 * equilibram e esticam (`ultimaLinhaDosPlanos`, 09/12), mas só enquanto o cartão esticado não passa de `LARGURA_MAXIMA_DO_CARTAO`
 * (10/12): 8 planos em 3440 eram 4 + 4 de ~750 px, agora 6 + 2 de ~494, e o teto também não desce de colunas (para fugir de um
 * cartão sozinho) se a célula passaria do limite.
 */
export function colunasDosPlanos(largura: number, quantidade: number): number {
  const teto = largura >= LARGURA_FAIXA_ULTRALARGA ? 6 : largura >= GRADE_DE_CINCO ? 5 : largura >= LARGURA_FAIXA_LARGA ? 4 : largura >= LARGURA_FAIXA_NORMAL ? 3 : largura >= LARGURA_DOIS_VIDEOS ? 2 : 1;
  if (quantidade <= teto) return teto;
  for (let colunas = teto; colunas > 1; colunas -= 1) if (quantidade % colunas !== 1 && (colunas === teto || celula(largura, colunas) <= LARGURA_MAXIMA_DO_CARTAO)) return colunas;
  return teto;
}

/**
 * A última linha da grade de planos (09/12, sem faixa vazia embaixo das colunas): com mais planos que colunas, as linhas
 * ficam equilibradas e cada uma divide a largura toda (`ui/Grade` com `ultimaLinha="esticar"`, como a `GradeDeIndicadores`):
 * 8 planos em 3 colunas viram 3 + 3 + 2. Se o cartão da linha mais curta passaria de `LARGURA_MAXIMA_DO_CARTAO` (10/12, tela
 * ultralarga), a grade fica `igual`: células de largura única e a última linha à esquerda. Com uma linha só, as colunas ficam.
 */
export function ultimaLinhaDosPlanos(largura: number, quantidade: number): 'igual' | 'esticar' {
  const colunas = colunasDosPlanos(largura, quantidade);
  if (quantidade <= colunas) return 'igual';
  const maisCurta = Math.min(...linhasDaGrade(quantidade, colunas));
  return celula(largura, maisCurta) <= LARGURA_MAXIMA_DO_CARTAO ? 'esticar' : 'igual';
}
