import { ALVO_TOQUE, espaco } from '../tema/tokens';
import { ALTURA_DO_MINI_MES, type VisaoDoCalendario } from './agendaCalendario';

/** Vão entre as seções da lateral (o `gap` dela e o da pilha de mini meses). */
const VAO = espaco(2);
/** Folga do `sticky` em cima e embaixo. */
export const TOPO_DA_LATERAL_FIXA = espaco(2);

/** Altura da lateral pela conta do que ela mostra: o "Criar", os mini meses e o resto (agendas, atrasadas). */
export function alturaDaLateral(meses: number, alturaDoResto: number): number {
  return ALVO_TOQUE + VAO + meses * ALTURA_DO_MINI_MES + (meses - 1) * VAO + (alturaDoResto > 0 ? VAO + alturaDoResto : 0);
}

/**
 * Como a lateral acompanha a coluna principal (sem faixa vazia embaixo das colunas, 09/12):
 * - `estica` (Dia e Semana): a grade tem a altura da janela e a lateral vai até a base dela, com as semanas dos mini meses
 *   dividindo o que sobra (poucos px por semana: os meses que cabem já foram contados);
 * - `gruda` (Mês e Ano): a coluna principal rola com a página e a lateral fica fixa no topo (`sticky`), só quando cabe
 *   inteira na janela; senão a parte de baixo (as agendas) só apareceria no fim da página;
 * - `solta`: Mês ou Ano com a lateral mais alta que a janela; ela rola junto, como antes.
 */
export type JeitoDaLateral = 'estica' | 'gruda' | 'solta';

export function jeitoDaLateral(visao: VisaoDoCalendario, alturaDaJanela: number, meses: number, alturaDoResto: number): JeitoDaLateral {
  if (visao === 'dia' || visao === 'semana') return 'estica';
  return alturaDaLateral(meses, alturaDoResto) + 2 * TOPO_DA_LATERAL_FIXA <= alturaDaJanela ? 'gruda' : 'solta';
}
