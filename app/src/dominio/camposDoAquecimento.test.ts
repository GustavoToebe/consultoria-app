import { camposDaSerieAberta } from './camposDoAquecimento';
import { carga, rir, rpe, serie, tecnica } from './exemplosDeTreino.apoioTeste';
import { CONFIGURACAO_PADRAO } from './metodologiaPadrao';

describe('campos da série aberta: aquecimento sem técnica, descanso e RIR (R1128-C01)', () => {
  const aquecimento = (extra = {}) => serie('a', { tipo: 'WARM_UP', carga: carga('PERCENTUAL_WS', 40, null), ...extra });

  it('aquecimento novo: só tipo, repetições, carga e observação', () => {
    expect(camposDaSerieAberta([aquecimento(), aquecimento()], CONFIGURACAO_PADRAO)).toEqual({ tecnica: false, descanso: false, esforco: false });
  });

  it('o que já está gravado continua à vista (para poder apagar)', () => {
    expect(camposDaSerieAberta([aquecimento(), aquecimento({ descansoSegundos: 60 })], CONFIGURACAO_PADRAO).descanso).toBe(true);
    // Cluster gravado sem descanso: o descanso aparece, porque o cluster o exige.
    expect(camposDaSerieAberta([aquecimento({ tecnica: tecnica('CLUSTER') })], CONFIGURACAO_PADRAO)).toEqual({ tecnica: true, descanso: true, esforco: false });
    expect(camposDaSerieAberta([aquecimento({ esforco: rir(3) })], CONFIGURACAO_PADRAO).esforco).toBe(true);
    expect(camposDaSerieAberta([aquecimento({ esforco: rpe(6) })], CONFIGURACAO_PADRAO).esforco).toBe(true);
  });

  it('os outros papéis e o tipo fora da metodologia mostram tudo', () => {
    const todos = { tecnica: true, descanso: true, esforco: true };
    for (const tipo of ['FEEDER', 'WORKING', 'BACK_OFF', 'TOP_SET', 'FORA_DA_METODOLOGIA']) {
      expect(camposDaSerieAberta([serie('s', { tipo })], CONFIGURACAO_PADRAO)).toEqual(todos);
    }
    expect(camposDaSerieAberta([], CONFIGURACAO_PADRAO)).toEqual(todos);
  });
});
