import type { Cores } from '../tema/tokens';

/**
 * Cor do que o aluno terminou (pedido do Saraiva, 01/12): o exercício com todas as séries feitas na lista do dia e a divisão
 * concluída com "Fiz tudo" na semana ganham o cartão tingido de `sucessoSuave` com a borda em `sucesso`; a divisão feita
 * em parte fica no cartão normal com a borda em `atencao` (parcial não é verde). Sempre acompanhada de texto ("Concluído",
 * "Feito em parte", "3/3 séries") e do visto: a cor nunca é a única informação. Contraste em `coresDoFeito.test.ts`.
 */
export function coresDoFeito(cores: Pick<Cores, 'superficie' | 'sucesso' | 'sucessoSuave' | 'atencao'>, tipo: 'tudo' | 'parte') {
  return tipo === 'tudo'
    ? { fundo: cores.sucessoSuave, borda: cores.sucesso, sinal: cores.sucesso }
    : { fundo: cores.superficie, borda: cores.atencao, sinal: cores.atencao };
}
