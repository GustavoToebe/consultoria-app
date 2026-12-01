import { exercicio, serie } from './exemplosDeTreino.apoioTeste';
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
