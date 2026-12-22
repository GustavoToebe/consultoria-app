import Svg, { Circle, Path } from 'react-native-svg';

import { caminhoReto } from '../../dominio/grafico';
import { forcaDaMarca, type RegistroDoDia } from '../../dominio/tendenciaDoExercicio';
import { useTema } from '../../tema/TemaProvider';

const LARGURA = 76;
const ALTURA = 30;
const MARGEM = 4;

/**
 * O desenho da tendência na lista: a melhor série de cada dia, um passo por registro (sem eixo nem valor, que estão ao lado e no
 * detalhe). Usa a mesma conta da tendência, então a linha e a seta nunca se contradizem. Decorativo.
 */
export function MiniGrafico({ registros }: { registros: readonly RegistroDoDia[] }) {
  const { cores } = useTema();
  const semCarga = registros[registros.length - 1].melhor.carga === null;
  const valores = registros.filter((r) => (r.melhor.carga === null) === semCarga).map((r) => forcaDaMarca(r.melhor));
  const [min, max] = [Math.min(...valores), Math.max(...valores)];
  const pontos = valores.map((v, i) => ({
    x: valores.length === 1 ? LARGURA / 2 : MARGEM + (i / (valores.length - 1)) * (LARGURA - 2 * MARGEM),
    y: max === min ? ALTURA / 2 : MARGEM + (1 - (v - min) / (max - min)) * (ALTURA - 2 * MARGEM),
  }));
  const fim = pontos[pontos.length - 1];
  return (
    <Svg width={LARGURA} height={ALTURA} aria-hidden>
      {pontos.length > 1 ? <Path d={caminhoReto(pontos)} fill="none" stroke={cores.textoSuave} strokeWidth={1.5} strokeLinejoin="round" strokeLinecap="round" /> : null}
      <Circle cx={fim.x} cy={fim.y} r={3} fill={cores.texto} />
    </Svg>
  );
}
