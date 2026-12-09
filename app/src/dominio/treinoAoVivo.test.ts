import { CATALOGO_DE_TIPOS } from './catalogoMetodologia';
import { exercicio, serie } from './exemplosDeTreino.apoioTeste';
import { CONFIGURACAO_PADRAO } from './metodologiaPadrao';
import { telaParaKg } from './unidadeDeCarga';
import {
  duracaoDaFaixa,
  duracaoFalada,
  resumoDeSeries,
  seriesMarcadas,
  textoDaDuracaoAoVivo,
  textoDoVolumeAoVivo,
  volumeDaSessao,
  type RegistroDoVolume,
} from './treinoAoVivo';

const r = (carga: number | null, repeticoes: number | null, extra: Partial<RegistroDoVolume> = {}): RegistroDoVolume => ({
  carga,
  repeticoes,
  concluida: true,
  etapas: null,
  ...extra,
});

describe('faixa do treino ao vivo (Engajamento 0.3)', () => {
  const sessao = {
    exercicios: [
      exercicio('a', { series: [serie('a1'), serie('a2'), serie('a3')] }),
      exercicio('b', { unidade: 'nenhuma', series: [serie('b1')] }),
      exercicio('c', { modalidade: 'CARDIO', series: [serie('c1')] }),
      exercicio('d', { series: [serie('d1')] }),
    ],
  };

  it('volume: carga × repetições do que foi marcado; sem carga, cardio e não feita ficam fora', () => {
    const registros: Record<string, RegistroDoVolume> = {
      a1: r(60, 10),
      a2: r(70, 5, { concluida: false }),
      b1: r(null, 20),
      c1: r(null, null),
      d1: r(40, 8, {
        concluida: false,
        etapas: [
          { posicao: 1, repeticoes: 4, carga: 40, situacao: 'FEITA' },
          { posicao: 2, repeticoes: null, carga: null, situacao: 'NAO_REALIZADA' },
        ],
      }),
    };
    const v = volumeDaSessao(sessao, (uid) => registros[uid]);
    expect(v).toEqual({ valor: 760, completo: true });
    expect(textoDoVolumeAoVivo(v)).toBe('760 kg');
    expect(textoDoVolumeAoVivo({ valor: 3450.5, completo: true })).toBe('3.450,5 kg');
    expect(volumeDaSessao(sessao, () => undefined)).toBeNull();
    expect(textoDoVolumeAoVivo(null)).toBe('—');
  });

  it('volume sem número em alguma série vira subtotal (nunca inventa)', () => {
    expect(volumeDaSessao(sessao, (uid) => (uid === 'a1' ? r(60, 10) : uid === 'a3' ? r(null, 8) : undefined))).toEqual({ valor: 600, completo: false });
  });

  it('duração: relógio, falada e "—"', () => {
    expect(textoDaDuracaoAoVivo(45)).toBe('0:45');
    expect(textoDaDuracaoAoVivo(725)).toBe('12:05');
    expect(textoDaDuracaoAoVivo(3730)).toBe('1:02:10');
    expect(textoDaDuracaoAoVivo(null)).toBe('—');
    expect(duracaoFalada(30)).toBe('menos de 1 minuto');
    expect(duracaoFalada(60)).toBe('1 minuto');
    expect(duracaoFalada(3730)).toBe('1 hora e 2 minutos');
    expect(duracaoFalada(null)).toBe('sem duração');
  });

  it('qual duração: a da conclusão, a contada só hoje, ou nenhuma', () => {
    expect(duracaoDaFaixa({ concluida: { duracaoSegundos: 3000 }, data: '2026-10-28', hoje: '2026-10-28', contada: 4000 })).toEqual({ segundos: 3000, aoVivo: false });
    expect(duracaoDaFaixa({ concluida: { duracaoSegundos: null }, data: '2026-10-28', hoje: '2026-10-28', contada: 4000 })).toEqual({ segundos: null, aoVivo: false });
    expect(duracaoDaFaixa({ concluida: null, data: '2026-10-28', hoje: '2026-10-28', contada: 600 })).toEqual({ segundos: 600, aoVivo: true });
    expect(duracaoDaFaixa({ concluida: null, data: '2026-10-28', hoje: '2026-10-28', contada: null })).toEqual({ segundos: null, aoVivo: false });
    expect(duracaoDaFaixa({ concluida: null, data: '2026-10-26', hoje: '2026-10-28', contada: 600 })).toEqual({ segundos: null, aoVivo: false });
  });
});


describe('duração na virada do dia', () => {
  it('treino da véspera ainda conta ao vivo (começou às 23:50 e já é 00:10); dois dias antes, não', () => {
    expect(duracaoDaFaixa({ concluida: null, data: '2026-10-27', hoje: '2026-10-28', contada: 1200 })).toEqual({ segundos: 1200, aoVivo: true });
    expect(duracaoDaFaixa({ concluida: null, data: '2026-10-26', hoje: '2026-10-28', contada: 1200 })).toEqual({ segundos: null, aoVivo: false });
  });
});

describe('séries marcadas e volume (D9)', () => {
  const sessao = {
    exercicios: [
      exercicio('a', { series: [serie('a1'), serie('a2'), serie('a3')] }),
      exercicio('b', { unidade: 'nenhuma', series: [serie('b1'), serie('b2')] }),
      exercicio('c', { modalidade: 'CARDIO', series: [serie('c1')] }),
      exercicio('d', { series: [serie('d1')] }),
    ],
  };
  const com = (registros: Record<string, RegistroDoVolume>) => (uid: string) => registros[uid];

  it('marcar: cada série feita entra na contagem e no volume; nenhuma = zero séries e volume nulo', () => {
    expect(seriesMarcadas(sessao, com({}))).toBe(0);
    expect(volumeDaSessao(sessao, com({}))).toBeNull();
    const um = com({ a1: r(60, 10) });
    expect(seriesMarcadas(sessao, um)).toBe(1);
    expect(volumeDaSessao(sessao, um)?.valor).toBe(600);
    const dois = com({ a1: r(60, 10), a2: r(65, 8) });
    expect(seriesMarcadas(sessao, dois)).toBe(2);
    expect(volumeDaSessao(sessao, dois)?.valor).toBe(600 + 520);
  });

  it('desmarcar tira da contagem e do volume (o registro fica com os números, concluida falso)', () => {
    const antes = com({ a1: r(60, 10), a2: r(65, 8) });
    const depois = com({ a1: r(60, 10), a2: r(65, 8, { concluida: false }) });
    expect(seriesMarcadas(sessao, antes)).toBe(2);
    expect(seriesMarcadas(sessao, depois)).toBe(1);
    expect(volumeDaSessao(sessao, depois)?.valor).toBe(600);
  });

  it('editar carga e repetições de uma série já feita atualiza o volume e não muda a contagem', () => {
    const feita = com({ a1: r(60, 10) });
    const editada = com({ a1: r(62.5, 9) });
    expect(volumeDaSessao(sessao, feita)?.valor).toBe(600);
    expect(volumeDaSessao(sessao, editada)?.valor).toBe(562.5);
    expect(seriesMarcadas(sessao, editada)).toBe(1);
  });

  it('exercício sem carga e cardio contam como série marcada, mas não entram no volume', () => {
    const regs = com({ a1: r(50, 10), b1: r(null, 20), b2: r(null, 15), c1: r(null, null) });
    expect(seriesMarcadas(sessao, regs)).toBe(4);
    expect(volumeDaSessao(sessao, regs)?.valor).toBe(500);
    expect(volumeDaSessao(sessao, com({ b1: r(null, 20), c1: r(null, null) }))).toBeNull();
  });

  it('etapas: conta a série quando alguma etapa está FEITA, mesmo sem a série concluída; só NAO_REALIZADA não conta', () => {
    const regs = com({
      d1: r(null, null, {
        concluida: false,
        etapas: [
          { posicao: 1, repeticoes: 4, carga: 40, situacao: 'FEITA' },
          { posicao: 2, repeticoes: 3, carga: 40, situacao: 'FEITA' },
          { posicao: 3, repeticoes: null, carga: null, situacao: 'NAO_REALIZADA' },
        ],
      }),
      a1: r(null, null, { concluida: false, etapas: [{ posicao: 1, repeticoes: null, carga: null, situacao: 'NAO_REALIZADA' }] }),
    });
    expect(seriesMarcadas(sessao, regs)).toBe(1);
    expect(volumeDaSessao(sessao, regs)?.valor).toBe(40 * 4 + 40 * 3);
  });

  it('kg e lb: a carga do registro é sempre kg, então uma série digitada em lb e outra em kg somam certo, sem normalizar de novo', () => {
    const cargaEmLb = telaParaKg(132.3, 'lb'); // 60 kg guardados (a grade de 0,05 kg)
    expect(cargaEmLb).toBe(60);
    const misto = com({ a1: r(cargaEmLb, 10), a2: r(100, 5) });
    const volume = volumeDaSessao(sessao, misto);
    expect(volume?.valor).toBe(60 * 10 + 100 * 5);
    // O total é convertido UMA vez, na tela: 1100 kg = 2425,1 lb.
    expect(textoDoVolumeAoVivo(volume, 'kg')).toBe('1.100 kg');
    expect(textoDoVolumeAoVivo(volume, 'lb')).toBe('2.425,1 lb');
  });

  it('o resumo "N séries · M de trabalho"', () => {
    expect(resumoDeSeries(12, 8)).toBe('12 séries · 8 de trabalho');
    expect(resumoDeSeries(1, 1)).toBe('1 série · 1 de trabalho');
    expect(resumoDeSeries(0, 0)).toBe('0 séries · 0 de trabalho');
  });
});

describe('totais só com as séries de trabalho (SO_TRABALHO)', () => {
  const metodologia = { ...CONFIGURACAO_PADRAO, tipos: [...CATALOGO_DE_TIPOS] };
  const sessao = {
    exercicios: [
      exercicio('a', { series: [serie('a1', { tipo: 'WARM_UP' }), serie('a2', { tipo: 'FEEDER' }), serie('a3', { tipo: 'TOP_SET' }), serie('a4', { tipo: 'BACK_OFF' })] }),
      exercicio('b', { unidade: 'nenhuma', series: [serie('b1', { tipo: 'WARM_UP' }), serie('b2', { tipo: 'WORKING' })] }),
      exercicio('c', { modalidade: 'CARDIO', series: [serie('c1', { tipo: null })] }),
      exercicio('d', { series: [serie('d1', { tipo: 'RECONHECIMENTO' }), serie('d2', { tipo: 'WORKING' }), serie('d3', { tipo: 'DESCARGA' })] }),
    ],
  };
  const etapa = (posicao: number, situacao: 'FEITA' | 'NAO_REALIZADA', carga: number | null, repeticoes: number | null) => ({ posicao, situacao, carga, repeticoes });
  const registros: Record<string, RegistroDoVolume> = {
    a1: r(20, 12),
    a2: r(40, 5),
    a3: r(80, 5),
    a4: r(60, 10),
    b1: r(null, 15),
    b2: r(null, 12),
    c1: r(null, null),
    d1: r(30, 5),
    // Cluster de trabalho feito em parte: só as etapas feitas contam.
    d2: r(null, null, { concluida: false, etapas: [etapa(1, 'FEITA', 50, 4), etapa(2, 'FEITA', 50, 3), etapa(3, 'NAO_REALIZADA', null, null)] }),
    d3: r(25, 10),
  };
  const de = (uid: string) => registros[uid];

  it('TODAS explícito segue igual: todas as marcadas contam; sem a metodologia o volume e as séries também (não há papel para excluir)', () => {
    expect(seriesMarcadas(sessao, de)).toBe(10);
    expect(seriesMarcadas(sessao, de, metodologia, 'TODAS')).toBe(10);
    const todas = 240 + 200 + 400 + 600 + 150 + 350 + 250;
    expect(volumeDaSessao(sessao, de)).toEqual({ valor: todas, completo: true });
    expect(volumeDaSessao(sessao, de, metodologia, 'TODAS')).toEqual({ valor: todas, completo: true });
  });

  // Reunião de 08/12 (Gustavo): o padrão do volume e da contagem de séries marcadas tira feeder e aquecimento (antes somava tudo).
  it('com a metodologia, sem passar a opção, o volume e as séries tiram aquecimento e preparação; top set, back off, cluster e descarga ficam', () => {
    expect(volumeDaSessao(sessao, de, metodologia)).toEqual({ valor: 400 + 600 + 350 + 250, completo: true });
    expect(seriesMarcadas(sessao, de, metodologia)).toBe(6);
  });

  it('aquecimento e preparação (feeder, reconhecimento) saem da contagem e do volume; top set, back off, cluster parcial e descarga ficam', () => {
    // Fora: a1, a2, b1, d1. Dentro: a3, a4, b2 (sem carga), c1 (cardio), d2 (parcial), d3.
    expect(seriesMarcadas(sessao, de, metodologia, 'SO_TRABALHO')).toBe(6);
    expect(volumeDaSessao(sessao, de, metodologia, 'SO_TRABALHO')).toEqual({ valor: 400 + 600 + 350 + 250, completo: true });
  });

  it('sem a metodologia não há papel para excluir: igual a TODAS', () => {
    expect(seriesMarcadas(sessao, de, null, 'SO_TRABALHO')).toBe(10);
    expect(volumeDaSessao(sessao, de, undefined, 'SO_TRABALHO')).toEqual(volumeDaSessao(sessao, de));
  });
});

describe('volume: feeder e aquecimento fora (D de 08/12)', () => {
  const metodologia = { ...CONFIGURACAO_PADRAO, tipos: [...CATALOGO_DE_TIPOS] };
  const sessao = { exercicios: [exercicio('a', { series: [
    serie('f', { tipo: 'FEEDER' }), serie('w', { tipo: 'WARM_UP' }), serie('t', { tipo: 'WORKING' }), serie('p', { tipo: 'TOP_SET' }), serie('b', { tipo: 'BACK_OFF' }),
  ] })] };
  const regs: Record<string, RegistroDoVolume> = { f: r(null, 10), w: r(20, 12), t: r(80, 8), p: r(90, 5), b: r(60, 10) };
  const de = (uid: string) => regs[uid];

  it('feeder (mesmo sem carga) e aquecimento não somam; working, top set e back off somam', () => {
    expect(volumeDaSessao(sessao, de, metodologia)).toEqual({ valor: 640 + 450 + 600, completo: true });
  });
  it('só feeder e aquecimento marcados: sem volume (—)', () => {
    expect(volumeDaSessao(sessao, (uid) => (uid === 'f' || uid === 'w' ? regs[uid] : undefined), metodologia)).toBeNull();
  });
  it('tipo próprio do treinador com papel de aquecimento ou preparação também fica fora', () => {
    const propria = { ...metodologia, tipos: [...metodologia.tipos, { ...metodologia.tipos[0], codigo: 'ATIVACAO', papel: 'AQUECIMENTO' as const }] };
    const s = { exercicios: [exercicio('a', { series: [serie('x', { tipo: 'ATIVACAO' }), serie('t', { tipo: 'WORKING' })] })] };
    expect(volumeDaSessao(s, (uid) => (uid === 'x' ? r(30, 10) : uid === 't' ? r(80, 8) : undefined), propria)).toEqual({ valor: 640, completo: true });
  });
});
