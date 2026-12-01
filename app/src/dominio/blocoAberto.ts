import type { Serie } from '../api/tipos';
import { agrupar, type GrupoDeSeries } from './agrupamento';
import { mover } from './editorTreino';

/**
 * Bloco de séries aberto no editor (R1128-C03, 01/12): quem faz parte dele fica congelado enquanto ele está aberto. A
 * edição vale só para as séries que estavam no bloco (e as cópias que o "Séries [− N +]" soma a ele); trocar o tipo ou os
 * valores não junta o bloco ao vizinho nem o vizinho a ele. Fechado, vale de novo o `agrupar` (séries iguais e seguidas
 * formam um grupo). Antes, trocar a FS para WS juntava a FS às WS do lado e a troca de volta transformava todas em FS.
 */

/**
 * Grupos da tela com o bloco aberto: cada trecho seguido de séries de `membros` é um bloco só; o resto segue o `agrupar`.
 * Sem membros (nada aberto), é o próprio `agrupar`.
 */
export function agruparComBloco(series: Serie[], membros: readonly string[] | null): GrupoDeSeries[] {
  if (!membros?.length) return agrupar(series);
  const doBloco = new Set(membros);
  const grupos: GrupoDeSeries[] = [];
  let i = 0;
  while (i < series.length) {
    const dentro = doBloco.has(series[i].uid);
    let fim = i;
    while (fim < series.length && doBloco.has(series[fim].uid) === dentro) fim += 1;
    const trecho = series.slice(i, fim);
    if (dentro) grupos.push({ inicio: i, series: trecho });
    else grupos.push(...agrupar(trecho).map((g) => ({ ...g, inicio: g.inicio + i })));
    i = fim;
  }
  return grupos;
}

/**
 * Membros do bloco aberto agora. `guardados` (o que o editor congelou na última mudança) vale enquanto ainda tem a série
 * aberta (`uidAberto`); senão (bloco recém-aberto, desfazer, série que saiu) é o grupo do `agrupar` que tem a série aberta,
 * ou o primeiro com `uidAberto` nulo ou desconhecido (como o `grupoComSerie`). Sem séries, nulo.
 */
export function membrosDoBloco(series: Serie[], uidAberto: string | null, guardados: readonly string[] | null): string[] | null {
  const existe = (uid: string) => series.some((s) => s.uid === uid);
  const presentes = (guardados ?? []).filter(existe);
  if (uidAberto !== null && presentes.includes(uidAberto)) return presentes;
  const grupos = agrupar(series);
  const grupo = grupos.find((g) => uidAberto !== null && g.series.some((s) => s.uid === uidAberto)) ?? grupos[0];
  return grupo ? grupo.series.map((s) => s.uid) : null;
}

/**
 * Membros depois de uma mudança feita com o bloco aberto: os que continuam existindo, mais as séries novas da mudança (as
 * cópias que o "Séries [− N +]" põe no fim do bloco), menos `sair` (a última série que o "Rest-pause só na última" separa).
 */
export function membrosAposMudar(antes: Serie[], depois: Serie[], membros: readonly string[], sair: readonly string[] = []): string[] {
  const eram = new Set(antes.map((s) => s.uid));
  const ficam = new Set(membros);
  return depois.filter((s) => (ficam.has(s.uid) || !eram.has(s.uid)) && !sair.includes(s.uid)).map((s) => s.uid);
}

/** Troca o bloco `indice` (dos grupos da tela) de lugar com o vizinho: a mesma regra do `moverGrupo`, sobre esses grupos. */
export function moverBloco(series: Serie[], grupos: GrupoDeSeries[], indice: number, delta: -1 | 1): Serie[] {
  const reordenados = mover(grupos, indice, delta);
  return reordenados === grupos ? series : reordenados.flatMap((g) => g.series);
}
