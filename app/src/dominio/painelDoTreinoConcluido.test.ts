import type { ComparacaoDoTreino, SerieFeita, SessaoConcluidaDoServidor } from '../api/tipos';
import {
  exerciciosDoPainel, falaDeDor, gruposDeSeries, NAO_FEZ, quandoFoi, rotuloDoVisto, seloDoResultado, SEM_REGISTRO, textoDoAnterior, textoDosMarcados, treinosParaVer,
} from './painelDoTreinoConcluido';
import type { ExercicioDoTreino } from './treinoConcluidoNaFicha';

// Dados fictícios.
const HOJE = '2026-12-22';
const sessao = (p: Partial<SessaoConcluidaDoServidor> = {}): SessaoConcluidaDoServidor => ({
  id: 's1', planoVersaoId: 'v1', sessaoUid: 'sa', sessaoNome: 'Pernas', data: '2026-12-21', concluida: true, resultado: 'PARCIAL', duracaoSegundos: 1800, comentario: null, ...p,
});
const serie = (p: Partial<SerieFeita> = {}): SerieFeita => ({
  id: 's', serieUid: 'u', tipo: 'Working', trabalho: true, carga: 35, unidade: 'kg', repeticoes: 12, concluida: true, observacao: null, ...p,
});
const feito = (chave: string, exercicioId: string, nome: string, series = [serie()]): ExercicioDoTreino => ({ chave, exercicioId, nome, feito: nome, series, nota: null });
const plano = (uid: string, id: string, nome: string, pedeRegistro = true) => ({ exercicioUid: uid, exercicioId: id, nome, pedeRegistro });

describe('selos e textos do cartão', () => {
  it('resultado: verde ou âmbar com as séries; sem o previsto, sem inventar', () => {
    expect(seloDoResultado(sessao({ resultado: 'COMPLETA', seriesFeitas: 21, seriesPrevistas: 21 }))).toEqual({ texto: 'Fiz tudo', tipo: 'sucesso' });
    expect(seloDoResultado(sessao({ seriesFeitas: 3, seriesPrevistas: 21 }))).toEqual({ texto: 'Em parte · 3 de 21 séries', tipo: 'atencao' });
    expect(seloDoResultado(sessao({ seriesFeitas: 3, seriesPrevistas: null }))?.texto).toBe('Em parte');
    expect(seloDoResultado(sessao({ resultado: null }))).toBeNull();
  });

  it('quando: relativo com a data e a hora; longe, a data uma vez só', () => {
    expect(quandoFoi(sessao({ inicioEm: '2026-12-22T00:03:00Z' }), HOJE)).toBe('ontem, 21/12 · 21:03');
    expect(quandoFoi(sessao(), HOJE)).toBe('ontem, 21/12');
    expect(quandoFoi(sessao({ data: '2026-12-05' }), HOJE)).toBe('05/12');
  });

  it('visto: quem e quando, no dia de Brasília', () => {
    expect(rotuloDoVisto('Saraiva', '2026-12-23T01:00:00Z', HOJE)).toBe('Visto por Saraiva · hoje');
    expect(rotuloDoVisto(null, '2026-12-21T12:00:00Z', HOJE)).toBe('Visto · ontem');
  });

  it('marcar todos deixa os de dor (no comentário ou numa nota)', () => {
    const lista = [sessao({ id: 'a' }), sessao({ id: 'b', comentarioComDor: true }), sessao({ id: 'c', notaComDor: true }), sessao({ id: 'd', vistoEm: '2026-12-22T10:00:00Z' })];
    const r = treinosParaVer(lista);
    expect(r.paraVer.map((s) => s.id)).toEqual(['a', 'b', 'c']);
    expect(r.marcaveis.map((s) => s.id)).toEqual(['a']);
    // Sem a permissão a API manda nulo: nada é revelado.
    expect(falaDeDor(sessao({ comentarioComDor: null, notaComDor: null }))).toBe(false);
    expect(textoDosMarcados(3, 1)).toBe('3 treinos marcados como vistos. 1 com dor continua para ver.');
    expect(textoDosMarcados(1, 0)).toBe('1 treino marcado como visto.');
    expect(textoDosMarcados(0, 2)).toBe('Nenhum treino marcado. 2 com dor continuam para ver.');
  });
});

describe('gruposDeSeries', () => {
  const linhas = (series: SerieFeita[]) => gruposDeSeries(series, 'kg').map((g) => `${g.tipo} · ${g.valor}`);

  it('iguais juntas; carga, repetições ou tipo diferente separa, na ordem', () => {
    expect(linhas([serie(), serie(), serie()])).toEqual(['Working 3× · 35 kg × 12']);
    expect(linhas([serie({ tipo: 'Feeder', carga: 20 }), serie(), serie(), serie({ repeticoes: 10 }), serie()]))
      .toEqual(['Feeder · 20 kg × 12', 'Working 2× · 35 kg × 12', 'Working · 35 kg × 10', 'Working · 35 kg × 12']);
  });

  it('sem tipo e em placas', () => {
    expect(linhas([serie({ tipo: '' })])).toEqual(['Série · 35 kg × 12']);
    expect(linhas([serie({ placas: 7, pesoDaPlacaKg: 5 }), serie({ placas: 7, pesoDaPlacaKg: 5 })])).toEqual(['Working 2× · 7 placas (≈ 35 kg, estimado) × 12']);
  });

  it('a carga anterior', () => {
    expect(textoDoAnterior({ carga: 32.5, repeticoes: 12, data: '2026-12-14' }, 'kg')).toBe('antes: 32,5 kg × 12');
    expect(textoDoAnterior(undefined, 'kg')).toBeNull();
    expect(textoDoAnterior({ carga: null, repeticoes: 12, data: '2026-12-14' }, 'kg')).toBeNull();
  });
});

describe('exerciciosDoPainel', () => {
  const comparacao: ComparacaoDoTreino = {
    plano: [plano('e0', 'x0', 'Mobilidade guiada', false), plano('e1', 'x1', 'Agachamento'), plano('e2', 'x2', 'Elevação lateral'), plano('e3', 'x3', 'Panturrilha')],
    anteriores: { e1: { carga: 32.5, repeticoes: 12, data: '2026-12-14' } }, recordes: ['e1'],
  };

  it('em parte: todos os do plano, na ordem, com o não feito, a troca, o anterior e o recorde', () => {
    const r = exerciciosDoPainel([feito('e2', 'x9', 'Elevação na máquina'), feito('e1', 'x1', 'Agachamento')], comparacao, 'PARCIAL');
    expect(r.map((e) => [e.nome, e.trocouPor, e.semSerie, e.recorde])).toEqual([
      ['Mobilidade guiada', null, SEM_REGISTRO, false],
      ['Agachamento', null, null, true],
      ['Elevação lateral', 'Elevação na máquina', null, false],
      ['Panturrilha', null, NAO_FEZ, false],
    ]);
    expect(r[1].anterior?.carga).toBe(32.5);
  });

  it('série sem marcar não conta como feita; a nota do não feito continua', () => {
    const r = exerciciosDoPainel([{ ...feito('e3', 'x3', 'Panturrilha', [serie({ concluida: false })]), nota: { texto: 'Pulei.' } }], comparacao, 'PARCIAL');
    expect(r[3]).toMatchObject({ semSerie: NAO_FEZ, series: [], nota: { texto: 'Pulei.' } });
  });

  it('treino completo nunca diz "Não fez"', () => {
    expect(exerciciosDoPainel([feito('e1', 'x1', 'Agachamento')], comparacao, 'COMPLETA').some((e) => e.semSerie === NAO_FEZ)).toBe(false);
  });

  it('sem o plano, só os registrados; o que saiu da versão entra no fim', () => {
    const antigo = feito('e9', 'x9', 'Trocou Leg press por Hack (só hoje)');
    expect(exerciciosDoPainel([antigo], undefined, 'PARCIAL').map((e) => e.nome)).toEqual(['Trocou Leg press por Hack (só hoje)']);
    expect(exerciciosDoPainel([antigo], comparacao, 'PARCIAL').map((e) => e.chave)).toEqual(['e0', 'e1', 'e2', 'e3', 'e9']);
  });
});
