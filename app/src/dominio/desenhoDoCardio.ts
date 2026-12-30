import type { Cardio } from '../api/tipos';
import { fasesDoBloco, modoDoBloco, tempoTotalDoBloco, type Fase, type FaseDoIntervalado } from './cardio';

/** Uma barra do desenho do treino (`ui/DesenhoDoTreino`); a largura dela é proporcional aos segundos. */
export interface BarraDoDesenho { fase: FaseDoIntervalado | 'CONTINUO'; segundos: number }

/** Espaço entre as barras e a menor largura em que uma fase ainda se lê, em px. */
export const VAO_DAS_BARRAS = 1;
export const MENOR_BARRA = 4;

/** As fases em `grupos` partes de voltas seguidas: em cada parte, os tiros viram uma barra e as recuperações, outra. A soma não muda. */
function agrupar(fases: readonly Fase[], voltas: number, grupos: number): BarraDoDesenho[] {
  const barras: (BarraDoDesenho & { grupo: number | null })[] = [];
  for (const { fase, segundos, volta } of fases) {
    const grupo = volta == null ? null : Math.floor(((volta - 1) * grupos) / voltas);
    const mesma = grupo == null ? undefined : barras.find((b) => b.grupo === grupo && b.fase === fase);
    if (mesma) mesma.segundos += segundos;
    else barras.push({ fase, segundos, grupo });
  }
  return barras.map(({ fase, segundos }) => ({ fase, segundos }));
}

/**
 * As barras do bloco numa faixa de `largura` px. O intervalado sai de `fasesDoBloco` (as mesmas do timer): uma barra por fase e,
 * quando o tiro ou a recuperação ficaria com menos de `MENOR_BARRA`, as voltas se juntam de 2 em 2, de 3 em 3… O contínuo é uma
 * barra só. Sem tempo (só distância, ou falta o tiro), nenhuma.
 */
export function barrasDoCardio(c: Cardio, largura: number): BarraDoDesenho[] {
  const fases = fasesDoBloco(c);
  if (!fases.length) {
    const total = modoDoBloco(c) === 'CONTINUO' ? tempoTotalDoBloco(c) : null;
    return total ? [{ fase: 'CONTINUO', segundos: total }] : [];
  }
  const total = fases.reduce((t, f) => t + f.segundos, 0);
  const voltas = Math.max(...fases.map((f) => f.volta ?? 0));
  const cabe = (barras: BarraDoDesenho[]) => {
    const menor = Math.min(...barras.filter((b) => b.fase === 'ESTIMULO' || b.fase === 'RECUPERACAO').map((b) => b.segundos));
    return (menor / total) * (largura - VAO_DAS_BARRAS * (barras.length - 1)) >= MENOR_BARRA;
  };
  for (let juntas = 1; juntas < voltas; juntas++) {
    const barras = agrupar(fases, voltas, Math.floor(voltas / juntas));
    if (cabe(barras)) return barras;
  }
  return agrupar(fases, voltas, 1);
}
