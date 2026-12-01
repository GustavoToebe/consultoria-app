import { agrupar } from './agrupamento';
import { agruparComBloco, membrosAposMudar, membrosDoBloco } from './blocoAberto';
import { alterarGrupoComANova, removerGrupo } from './editorTreino';
import { carga, rir, serie } from './exemplosDeTreino.apoioTeste';
import { CONFIGURACAO_PADRAO } from './metodologiaPadrao';
import type { Serie } from '../api/tipos';

/**
 * R1128-C03 (reunião de 28/11, A-03; correção de 01/12): trocar o tipo de um bloco para o do vizinho deixava as duas séries
 * iguais e seguidas, o `agrupar` as juntava (a linha sumia e a outra "tomava o lugar") e a troca de volta transformava as
 * séries do vizinho. O editor faz estas mesmas chamadas (`EditorSeries`: `membrosDoBloco` → `agruparComBloco` →
 * `alterarGrupoComANova` → `membrosAposMudar`), com o bloco aberto congelado.
 */
describe('R1128-C03: com o bloco aberto congelado, trocar o tipo não junta nem apaga séries', () => {
  // Aquecimento, FS e duas WS como o "+ WS" cria (padrão da metodologia: 3 a 6, carga de trabalho, RIR 0).
  const antes = [
    serie('aq', { tipo: 'WARM_UP', repsMin: 12, repsMax: 15, carga: carga('PERCENTUAL_WS', 40), descansoSegundos: 60 }),
    serie('fs', { tipo: 'FEEDER', repsMin: 3, repsMax: 3, carga: carga('PERCENTUAL_WS', 70), descansoSegundos: 90 }),
    serie('ws1', { repsMin: 3, repsMax: 6, esforco: rir(0), descansoSegundos: 120 }),
    serie('ws2', { repsMin: 3, repsMax: 6, esforco: rir(0), descansoSegundos: 120 }),
  ];
  const tipos = (grupos: ReturnType<typeof agrupar>) => grupos.map((g) => `${g.series[0].tipo}×${g.series.length}`);

  /** Uma mudança feita pelo bloco aberto (a da série `aberta`), como o editor faz; devolve as séries e os membros novos. */
  function mudarNoBloco(series: Serie[], aberta: string, membros: string[] | null, mudanca: Parameters<typeof alterarGrupoComANova>[2]) {
    const m = membrosDoBloco(series, aberta, membros)!;
    const bloco = agruparComBloco(series, m).find((g) => g.series.some((s) => s.uid === aberta))!;
    const depois = alterarGrupoComANova(series, bloco, mudanca, CONFIGURACAO_PADRAO, null).series;
    return { series: depois, membros: membrosAposMudar(series, depois, m) };
  }

  test('FS → WS: a Série 2 continua sendo o bloco dela (3 linhas), sem juntar com as WS', () => {
    const r = mudarNoBloco(antes, 'fs', null, { tipo: 'WORKING' });
    expect(r.membros).toEqual(['fs']);
    expect(tipos(agruparComBloco(r.series, r.membros))).toEqual(['WARM_UP×1', 'WORKING×1', 'WORKING×2']);
    // Fechado, vale o agrupamento de sempre: séries iguais e seguidas formam um grupo.
    expect(tipos(agrupar(r.series))).toEqual(['WARM_UP×1', 'WORKING×3']);
    expect(r.series.map((s) => s.descansoSegundos)).toEqual([60, 90, 120, 120]);
  });

  test('WS → FS de volta no mesmo bloco aberto: só a série trocada volta a FS; as WS ficam', () => {
    const ida = mudarNoBloco(antes, 'fs', null, { tipo: 'WORKING' });
    const volta = mudarNoBloco(ida.series, 'fs', ida.membros, { tipo: 'FEEDER' });
    expect(tipos(agruparComBloco(volta.series, volta.membros))).toEqual(['WARM_UP×1', 'FEEDER×1', 'WORKING×2']);
    expect(volta.series.filter((s) => s.tipo === 'WORKING').map((s) => s.uid)).toEqual(['ws1', 'ws2']);
  });

  test('o descanso do bloco aberto vale só para ele', () => {
    const ida = mudarNoBloco(antes, 'fs', null, { tipo: 'WORKING' });
    const r = mudarNoBloco(ida.series, 'fs', ida.membros, { descansoSegundos: 45 });
    expect(r.series.map((s) => s.descansoSegundos)).toEqual([60, 45, 120, 120]);
  });

  test('"Remover série 2" no bloco aberto tira só a série dele', () => {
    const ida = mudarNoBloco(antes, 'fs', null, { tipo: 'WORKING' });
    const bloco = agruparComBloco(ida.series, ida.membros).find((g) => g.series.some((s) => s.uid === 'fs'))!;
    expect(removerGrupo(ida.series, bloco).map((s) => s.uid)).toEqual(['aq', 'ws1', 'ws2']);
  });
});
