import type { TreinoConcluidoDaLista } from '../api/tipos';
import { enderecoDosConcluidos } from './painelDoInicio';
import {
  consultaDosConcluidos, duracaoDaLinha, faladoDaLinha, filtrando, lerEnderecoDosConcluidos, quandoConcluiu, resumoDosConcluidos, seloDeRecorde,
  chaveDaLinha, segmentosDoEsforco, seriesDoQuadro, sessaoDaLinha, seriesDaLinha, situacaoDasSeries, temObservacaoNaLinha, textoDasNotasDoAluno, tomDoResultado,
} from './treinosConcluidos';

const ID = '11111111-2222-4333-8444-555555555555';
const TAG = '99999999-8888-4777-8666-555555555555';

function treino(extra: Partial<TreinoConcluidoDaLista> = {}, sessao: Partial<TreinoConcluidoDaLista['sessao']> = {}): TreinoConcluidoDaLista {
  return {
    aluno: { id: ID, nome: 'Aluno Fictício' },
    sessao: {
      id: 's1', planoVersaoId: 'v1', sessaoUid: 'u1', sessaoNome: 'Costas', data: '2026-12-10', concluida: true, resultado: 'COMPLETA',
      duracaoSegundos: 3120, comentario: null, inicioEm: '2026-12-10T10:00:00Z', comNota: false, ...sessao,
    },
    sessaoDiaSemana: 1, seriesFeitas: 8, seriesPrevistas: 9, recordes: [], comObservacao: false, ...extra,
  };
}

describe('treinos concluídos', () => {
  it('o quadro "Concluídos" leva à lista no mesmo escopo, com o Meus/Todos explícito', () => {
    expect(enderecoDosConcluidos(false)).toBe('/treinador/treinos-concluidos?meus=false');
    expect(enderecoDosConcluidos(true)).toBe('/treinador/treinos-concluidos?meus=true');
  });

  it('lê os filtros do endereço e descarta o que vem fora do formato', () => {
    expect(lerEnderecoDosConcluidos({ meus: 'true', aluno: ID, tag: TAG, recorde: '1', observacao: '1', pagina: '3' }))
      .toEqual({ meus: true, alunoId: ID, tagId: TAG, comRecorde: true, comObservacao: true, pagina: 3 });
    expect(lerEnderecoDosConcluidos({ aluno: 'x; drop', tag: '../', recorde: 'sim', pagina: '-2' }))
      .toEqual({ meus: false, alunoId: null, tagId: null, comRecorde: false, comObservacao: false, pagina: 1 });
  });

  it('monta a consulta da API com a página a partir de 0 e só os filtros ligados', () => {
    const f = lerEnderecoDosConcluidos({ meus: 'false', pagina: '2' });
    expect(consultaDosConcluidos(f, 20)).toBe('meus=false&pagina=1&tamanho=20');
    expect(filtrando(f)).toBe(false);
    const g = lerEnderecoDosConcluidos({ meus: 'true', aluno: ID, tag: TAG, recorde: '1', observacao: '1' });
    expect(consultaDosConcluidos(g, 20)).toBe(`meus=true&alunoId=${ID}&tagId=${TAG}&comRecorde=true&comObservacao=true&pagina=0&tamanho=20`);
    expect(filtrando(g)).toBe(true);
  });

  it('o resumo sem filtro é o número do cartão; filtrando diz quantos de quantos', () => {
    const semFiltro = lerEnderecoDosConcluidos({});
    expect(resumoDosConcluidos({ total: 16, totalDoPeriodo: 16 }, semFiltro)).toBe('16 treinos concluídos');
    expect(resumoDosConcluidos({ total: 1, totalDoPeriodo: 1 }, semFiltro)).toBe('1 treino concluído');
    expect(resumoDosConcluidos({ total: 3, totalDoPeriodo: 16 }, lerEnderecoDosConcluidos({ meus: 'true', recorde: '1' })))
      .toBe('3 de 16 treinos concluídos · Só os meus alunos');
  });

  it('textos da linha: sessão com o dia, fim do treino em Brasília, duração e séries', () => {
    const t = treino();
    expect(sessaoDaLinha(t)).toBe('Segunda · Costas');
    expect(sessaoDaLinha(treino({ sessaoDiaSemana: null }))).toBe('Costas');
    expect(sessaoDaLinha(treino({}, { sessaoNome: 'Segunda - Costas' }))).toBe('Segunda - Costas');
    expect(sessaoDaLinha(treino({}, { sessaoNome: null, nome: 'Treino livre' }))).toBe('Treino livre');
    // 10:00Z = 07:00 em Brasília; + 52 min.
    expect(quandoConcluiu(t)).toEqual({ texto: '10/12 · 07:52', hora: '07:52' });
    expect(quandoConcluiu(treino({}, { inicioEm: null }))).toEqual({ texto: '10/12', hora: null });
    expect(quandoConcluiu(treino({}, { duracaoSegundos: null }))).toEqual({ texto: '10/12', hora: null });
    // Começou às 23:30 da véspera e passou da meia-noite: vale o dia em que terminou.
    expect(quandoConcluiu(treino({}, { inicioEm: '2026-12-10T02:30:00Z', duracaoSegundos: 3600 })).texto).toBe('10/12 · 00:30');
    expect(duracaoDaLinha(t)).toBe('52 min');
    expect(duracaoDaLinha(treino({}, { duracaoSegundos: null }))).toBe('—');
    expect(seriesDaLinha(t)).toBe('8 de 9 séries');
    expect(seriesDaLinha(treino({ seriesFeitas: 1, seriesPrevistas: null }))).toBe('1 série');
  });

  it('selos e o nome acessível da linha', () => {
    const recorde = { exercicioId: 'e', exercicioNome: 'Remada', recordes: [{ tipo: 'MAIOR_CARGA' as const, carga: 65, repeticoes: 10, valor: 65 }] };
    expect(seloDeRecorde(treino())).toBeNull();
    expect(seloDeRecorde(treino({ recordes: [recorde] }))).toBe('1 recorde');
    expect(seloDeRecorde(treino({ recordes: [recorde, recorde] }))).toBe('2 recordes');
    expect(faladoDaLinha(treino({ recordes: [recorde], comObservacao: true })))
      .toBe('Aluno Fictício, Segunda · Costas, concluído em 10/12 às 07:52, duração 52 min, 8 de 9 séries, 1 recorde, com observação. Abrir o registro');
  });

  it('selo "Observação" (D15): a nota da API ou o comentário geral; só espaços ou restrito não contam', () => {
    expect(temObservacaoNaLinha(treino())).toBe(false);
    expect(temObservacaoNaLinha(treino({ comObservacao: true }))).toBe(true);
    expect(temObservacaoNaLinha(treino({}, { comentario: 'Rendeu bem' }))).toBe(true);
    expect(temObservacaoNaLinha(treino({}, { comentario: '  ' }))).toBe(false);
    expect(temObservacaoNaLinha(treino({}, { comentario: 'Rendeu bem', restrito: true }))).toBe(false);
    expect(faladoDaLinha(treino({}, { comentario: 'Rendeu bem' }))).toContain(', com observação.');
  });
});

describe('cores do registro aberto (11/12)', () => {
  it('séries: completas (feitas ≥ previstas) verdes, incompletas âmbar, sem previsto neutras', () => {
    expect(situacaoDasSeries({ seriesFeitas: 18, seriesPrevistas: 18 })).toBe('completas');
    expect(situacaoDasSeries({ seriesFeitas: 14, seriesPrevistas: 23 })).toBe('incompletas');
    expect(situacaoDasSeries({ seriesFeitas: 8, seriesPrevistas: null })).toBeNull();
    expect([seriesDoQuadro({ seriesFeitas: 18, seriesPrevistas: 18 }), seriesDoQuadro({ seriesFeitas: 8, seriesPrevistas: null })]).toEqual(['18 de 18', '8']);
  });

  it('resultado: "Fiz tudo" sucesso, "Fiz em parte" atenção, sem resultado nada', () => {
    expect(tomDoResultado('COMPLETA')).toBe('sucesso');
    expect(tomDoResultado('PARCIAL')).toBe('atencao');
    expect(tomDoResultado(null)).toBeNull();
  });

  it('esforço: 10 segmentos do verde ao vermelho, acesos até o valor; fora de 0 a 10 nada', () => {
    expect(segmentosDoEsforco(9)).toEqual(['sucesso', 'sucesso', 'sucesso', 'sucesso', 'atencao', 'atencao', 'atencao', 'perigo', 'perigo', null]);
    expect(segmentosDoEsforco(0)).toEqual(Array(10).fill(null));
    expect(segmentosDoEsforco(10)?.at(-1)).toBe('perigo');
    for (const fora of [null, undefined, -1, 11, 7.5]) expect(segmentosDoEsforco(fora)).toBeNull();
  });

  it('chip das notas e chave da linha', () => {
    expect(textoDasNotasDoAluno(0)).toBeNull();
    expect(textoDasNotasDoAluno(1)).toBe('1 nota do aluno');
    expect(textoDasNotasDoAluno(2)).toBe('2 notas do aluno');
    expect(chaveDaLinha(treino())).toBe('s1');
    expect(chaveDaLinha(treino({}, { id: undefined }))).toBe(`${ID}:2026-12-10:u1`);
  });
});
