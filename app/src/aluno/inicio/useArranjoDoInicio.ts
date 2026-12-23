import { arranjoDoInicioLargo } from '../../dominio/arranjoDoInicioLargo';
import { LARGURA_FAIXA_NORMAL } from '../../tema/tokens';
import { useFaixaDaTela } from '../../ui/Tela';
import { useFaixaDeLargura } from '../../ui/useFaixaDeLargura';

/**
 * O arranjo do Início pela largura do próprio contêiner (`aoMedir`) e pela faixa da `Tela` (`arranjoDoInicioLargo`); os
 * avisos do topo e o corpo usam o mesmo. Antes de a `Tela` medir, a faixa é `compacta`; montar um arranjo e trocar por outro
 * um instante depois remontava o nível e o mapa, que liam a API de novo. Por isso `arranjo` é nulo (nada é montado) enquanto
 * a faixa não bate com a largura do contêiner (que nunca passa da área): `LARGURA_FAIXA_NORMAL` ou mais com a faixa ainda
 * `compacta` = a `Tela` não mediu.
 */
export function useArranjoDoInicio() {
  const faixa = useFaixaDaTela();
  const { largura, aoMedir } = useFaixaDeLargura();
  const medido = largura > 0 && !(faixa === 'compacta' && largura >= LARGURA_FAIXA_NORMAL);
  return { largura, aoMedir, arranjo: medido ? arranjoDoInicioLargo(largura, faixa) : null };
}
