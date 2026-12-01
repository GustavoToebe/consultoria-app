import type { RegistroLocal } from '../offline/repositorioLocal';
import { seriesParaDesmarcar } from './descartarTreino';

const treino = { planoVersaoId: 'v1', sessaoUid: 's1', data: '2026-11-30' };

const registro = (serieUid: string, extra: Partial<RegistroLocal> = {}): RegistroLocal => ({
  id: `id-${serieUid}`,
  planoVersaoId: 'v1',
  sessaoUid: 's1',
  exercicioUid: 'e1',
  serieUid,
  exercicioId: 'x1',
  trabalho: true,
  data: '2026-11-30',
  carga: 60,
  repeticoes: 10,
  concluida: true,
  observacao: null,
  etapas: null,
  referenciaCarga: null,
  referenciaOrigem: null,
  alteradoEm: '2026-11-30T12:00:00.000Z',
  situacao: 'ENVIADO',
  motivo: null,
  ...extra,
});

describe('seriesParaDesmarcar ("Descartar treino")', () => {
  it('desmarca só as séries marcadas do treino: voltam a não feitas, sem carga nem repetições', () => {
    const lista = seriesParaDesmarcar([registro('a'), registro('b', { concluida: false }), registro('c')], treino);
    expect(lista.map((s) => s.serieUid)).toEqual(['a', 'c']);
    expect(lista[0]).toMatchObject({ concluida: false, carga: null, repeticoes: null, etapas: null, referenciaCarga: null, referenciaOrigem: null, exercicioId: 'x1' });
    // O que é do registro (id, situação, instante) não vai: quem grava de novo cria o instante novo.
    expect(lista[0]).not.toHaveProperty('alteradoEm');
  });

  it('não toca em outro dia, outra sessão ou outra versão do plano', () => {
    const outros = [registro('d', { data: '2026-11-29' }), registro('e', { sessaoUid: 's2' }), registro('f', { planoVersaoId: 'v0' })];
    expect(seriesParaDesmarcar(outros, treino)).toEqual([]);
  });

  it('série por etapa vai com a lista vazia (a API exige a lista nessas séries) e conta mesmo sem estar concluída', () => {
    const porEtapa = registro('g', {
      concluida: false,
      etapas: [{ posicao: 1, repeticoes: 5, carga: 40, situacao: 'FEITA' }],
    });
    const soNaoFeitas = registro('h', { concluida: false, etapas: [{ posicao: 1, repeticoes: null, carga: null, situacao: 'NAO_REALIZADA' }] });
    const lista = seriesParaDesmarcar([porEtapa, soNaoFeitas, registro('i', { concluida: true, etapas: [{ posicao: 1, repeticoes: 5, carga: 40, situacao: 'FEITA' }] })], treino);
    expect(lista.map((s) => s.serieUid)).toEqual(['g', 'i']);
    expect(lista.every((s) => Array.isArray(s.etapas) && s.etapas.length === 0)).toBe(true);
  });
});
