import { textoSobre, type Cores } from '../tema/tokens';

/**
 * Cores do calendário de dias de treino (Gustavo, 25/11 e 18/12): o verde de treino feito (`sucesso`), nunca a cor da marca.
 * "Fiz tudo" = fundo verde com o número e o ✓ em `sobreTudo` (branco ou preto, o que der mais contraste); "Fiz em parte" =
 * só o contorno verde, com o ◐; sem treino = só o número. O sinal (✓ e ◐) e a legenda escrita dizem o estado sem a cor.
 */
export function coresDoMapa(cores: Pick<Cores, 'sucesso'>) {
  return { tudo: cores.sucesso, sobreTudo: textoSobre(cores.sucesso) };
}
