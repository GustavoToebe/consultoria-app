import type { Cores } from '../tema/tokens';

export type EstadoDoMarcar = 'FEITA' | 'PRONTA' | 'INCOMPLETA';

/**
 * Cores do ✓ da tela do exercício: incompleta = controle neutro (superfície `campo` e borda sólida `bordaCampo`, sem ✓ cheio;
 * nada de tracejado, que repetido na tela parecia slot vazio); pronta (tem kg e reps) = acende na cor de ação (`acao`, ✓
 * `sobreAcao`); feita = verde cheio (`sucesso`) com o ✓ `fundo`. Contraste travado em `aluno/coresDoMarcarSerie.test.ts`.
 */
export function coresDoMarcarSerie(cores: Pick<Cores, 'acao' | 'sobreAcao' | 'fundo' | 'sucesso' | 'bordaCampo' | 'textoSuave' | 'campo'>, estado: EstadoDoMarcar) {
  if (estado === 'FEITA') return { fundo: cores.sucesso, borda: cores.sucesso, icone: cores.fundo };
  if (estado === 'PRONTA') return { fundo: cores.acao, borda: cores.acao, icone: cores.sobreAcao };
  return { fundo: cores.campo, borda: cores.bordaCampo, icone: cores.textoSuave };
}
