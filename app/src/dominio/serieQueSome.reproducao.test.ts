import { agrupar } from './agrupamento';
import { alterarGrupoComANova, removerGrupo } from './editorTreino';
import { carga, rir, serie } from './exemplosDeTreino.apoioTeste';
import { CONFIGURACAO_PADRAO } from './metodologiaPadrao';
import { uidDaAbaAposMudar } from './inspetorDoTreino';

/**
 * R1128-C03 (investigação de 01/12, sem correção): a regra pura por trás de "a série sumiu e outra tomou o lugar". O
 * editor faz exatamente estas chamadas (`EditorSeries.alterar` → `alterarGrupoComANova` sem série nova). Os `expect`
 * descrevem o que acontece HOJE; a correção vai inverter os marcados com "DEFEITO".
 */
describe('R1128-C03: trocar o tipo junta o bloco ao vizinho e a troca de volta apaga a série dele', () => {
  // Aquecimento, FS e duas WS como o "+ WS" cria (padrão da metodologia: 3 a 6, carga de trabalho, RIR 0).
  const antes = [
    serie('aq', { tipo: 'WARM_UP', repsMin: 12, repsMax: 15, carga: carga('PERCENTUAL_WS', 40), descansoSegundos: 60 }),
    serie('fs', { tipo: 'FEEDER', repsMin: 3, repsMax: 3, carga: carga('PERCENTUAL_WS', 70), descansoSegundos: 90 }),
    serie('ws1', { repsMin: 3, repsMax: 6, esforco: rir(0), descansoSegundos: 120 }),
    serie('ws2', { repsMin: 3, repsMax: 6, esforco: rir(0), descansoSegundos: 120 }),
  ];
  const tipos = (series: typeof antes) => agrupar(series).map((g) => `${g.series[0].tipo}×${g.series.length}`);

  test('FS → WS: a FS herda o padrão da WS e as linhas se juntam (a "Série 3" some, a WS toma o lugar da FS)', () => {
    expect(tipos(antes)).toEqual(['WARM_UP×1', 'FEEDER×1', 'WORKING×2']);
    const fs = agrupar(antes)[1];
    const r = alterarGrupoComANova(antes, fs, { tipo: 'WORKING' }, CONFIGURACAO_PADRAO, null);
    // DEFEITO: 3 blocos viram 2; o bloco aberto passa a ser o juntado (3 séries).
    expect(tipos(r.series)).toEqual(['WARM_UP×1', 'WORKING×3']);
    expect(uidDaAbaAposMudar(antes, r.series, 'fs')).toBe('fs');
    // O descanso da FS (90) e o da WS (120) não entram na chave do grupo: ficam escondidos no mesmo bloco.
    expect(r.series.map((s) => s.descansoSegundos)).toEqual([60, 90, 120, 120]);
  });

  test('WS → FS de volta no bloco juntado: as duas WS que já existiam viram FS (a série some de vez)', () => {
    const juntado = alterarGrupoComANova(antes, agrupar(antes)[1], { tipo: 'WORKING' }, CONFIGURACAO_PADRAO, null).series;
    const bloco = agrupar(juntado)[1];
    expect(bloco.series.map((s) => s.uid)).toEqual(['fs', 'ws1', 'ws2']);
    const devolta = alterarGrupoComANova(juntado, bloco, { tipo: 'FEEDER' }, CONFIGURACAO_PADRAO, null).series;
    // DEFEITO: nenhuma WS sobra; o esperado pelo treinador seria ['WARM_UP×1', 'FEEDER×1', 'WORKING×2'].
    expect(tipos(devolta)).toEqual(['WARM_UP×1', 'FEEDER×3']);
    expect(devolta.filter((s) => s.tipo === 'WORKING')).toHaveLength(0);
  });

  test('o mesmo com o descanso do bloco juntado: editar o descanso reescreve as séries que vieram do vizinho', () => {
    const juntado = alterarGrupoComANova(antes, agrupar(antes)[1], { tipo: 'WORKING' }, CONFIGURACAO_PADRAO, null).series;
    const r = alterarGrupoComANova(juntado, agrupar(juntado)[1], { descansoSegundos: 90 }, CONFIGURACAO_PADRAO, null).series;
    expect(r.map((s) => s.descansoSegundos)).toEqual([60, 90, 90, 90]);
  });

  test('"Remover série 2" no bloco juntado apaga também as duas WS que vieram do vizinho', () => {
    const juntado = alterarGrupoComANova(antes, agrupar(antes)[1], { tipo: 'WORKING' }, CONFIGURACAO_PADRAO, null).series;
    // DEFEITO: o treinador queria tirar a série que trocou; saem três.
    expect(removerGrupo(juntado, agrupar(juntado)[1]).map((s) => s.uid)).toEqual(['aq']);
  });
});
