import { arranjoDoInicioLargo } from '../../dominio/arranjoDoInicioLargo';
import { useFaixaMedidaDaTela } from '../../ui/Tela';
import { useFaixaDeLargura } from '../../ui/useFaixaDeLargura';

/**
 * O arranjo do Início pela largura do próprio contêiner (`aoMedir`) e pela faixa da `Tela` (`arranjoDoInicioLargo`); os
 * avisos do topo e o corpo usam o mesmo. Montar um arranjo e trocar por outro um instante depois remontava o nível e o
 * mapa, que liam a API de novo: por isso `arranjo` é nulo (nada é montado) até o contêiner e a `Tela` medirem.
 */
export function useArranjoDoInicio() {
  const faixa = useFaixaMedidaDaTela();
  const { largura, aoMedir } = useFaixaDeLargura();
  return { largura, aoMedir, arranjo: faixa && largura > 0 ? arranjoDoInicioLargo(largura, faixa) : null };
}
