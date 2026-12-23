import type { DiaDeTreino, NotaDoExercicioParaTreinador, SessaoConcluidaDoServidor, TrocaDeExercicio } from '../api/tipos';
import { comparacaoDaMedia, esforcoEDuracao, mediaDeMinutos, textoDoEsforcoInformado } from './treinoConcluidoEvolucao';
import {
  comRecorde, deveMarcarNotasVistas, duracaoDoVideo, exerciciosDoTreino, metadadosDaLinha, nomeRegistrado, rotuloDaFoto, separarMidias,
  selosDasSeriesFeitas, SEM_PERMISSAO_PARA_O_TEXTO, temObservacaoDoAluno, textoDasMidias, textoDaRegraNotaNoTreino, textoDaSerieFeita, textoDoEsforco, textoDoInicio, tituloDoTreino,
} from './treinoConcluidoNaFicha';

// Dados fictícios.
const sessao = (parcial: Partial<SessaoConcluidaDoServidor> = {}): SessaoConcluidaDoServidor => ({
  id: 's1', planoVersaoId: 'v1', sessaoUid: 'sa', sessaoNome: 'Treino A', data: '2026-11-29', concluida: true,
  resultado: 'COMPLETA', duracaoSegundos: 3120, comentario: null, ...parcial,
});
const nota = (parcial: Partial<NotaDoExercicioParaTreinador>): NotaDoExercicioParaTreinador => ({
  id: 'n1', sessaoUid: 'sa', exercicioUid: 'e1', exercicioId: 'x1', exercicioNome: 'Supino', data: '2026-11-29', texto: 'Doeu o ombro.', ...parcial,
});
const serie = { id: 's', serieUid: 'su', tipo: 'WS', trabalho: true, carga: 60, unidade: 'kg', repeticoes: 10, concluida: true, observacao: null } as DiaDeTreino['sessoes'][number]['exercicios'][number]['series'][number];
const DIAS: DiaDeTreino[] = [{
  data: '2026-11-29',
  sessoes: [{
    sessaoUid: 'sa', sessao: 'Treino A', planoVersaoId: 'v1',
    exercicios: [
      { exercicioUid: 'e1', exercicioId: 'x1', nome: 'Supino', series: [serie] },
      { exercicioUid: 'e2', exercicioId: 'x2', nome: 'Remada', series: [serie] },
    ],
  }, { sessaoUid: 'sa', sessao: 'Treino A', planoVersaoId: 'v0', exercicios: [{ exercicioUid: 'e9', exercicioId: 'x9', nome: 'De outra versão', series: [serie] }] }],
}];

describe('linha da lista', () => {
  it('esforço só de 0 a 10, inteiro; ausente não vira zero', () => {
    expect(textoDoEsforco(7)).toBe('Esforço 7/10');
    expect(textoDoEsforco(0)).toBe('Esforço 0/10');
    expect(textoDoEsforco(null)).toBeNull();
    expect(textoDoEsforco(undefined)).toBeNull();
    expect(textoDoEsforco(11)).toBeNull();
    expect(textoDoEsforco(6.5)).toBeNull();
  });

  it('metadados juntam resultado, duração, esforço e mídias; o que falta some', () => {
    expect(metadadosDaLinha(sessao({ esforco: 7, midias: 2 }))).toBe('Fiz tudo · 52 min · Esforço 7/10 · 2 fotos e vídeos');
    expect(metadadosDaLinha(sessao({ midias: 1 }))).toBe('Fiz tudo · 52 min · 1 foto ou vídeo');
    expect(metadadosDaLinha(sessao({ resultado: null, duracaoSegundos: null }))).toBe('');
    expect(textoDasMidias(0)).toBeNull();
  });

  it('nome registrado só quando difere do da sessão', () => {
    expect(nomeRegistrado(sessao({ nome: 'Pernas pesado' }))).toBe('Pernas pesado');
    expect(nomeRegistrado(sessao({ nome: ' Treino A ' }))).toBeNull();
    expect(nomeRegistrado(sessao({ nome: '  ' }))).toBeNull();
    expect(tituloDoTreino(sessao({ nome: null }))).toBe('Treino A');
    expect(tituloDoTreino(sessao({ nome: null, sessaoNome: null }))).toBe('Treino');
  });

  it('início em Brasília; começado na véspera leva a data', () => {
    expect(textoDoInicio(sessao({ inicioEm: '2026-11-29T10:32:00Z' }))).toBe('07:32');
    expect(textoDoInicio(sessao({ inicioEm: '2026-11-29T02:50:00Z' }))).toBe('28/11 23:50');
    expect(textoDoInicio(sessao({ inicioEm: null }))).toBeNull();
    expect(textoDoInicio(sessao({ inicioEm: 'lixo' }))).toBeNull();
  });
});

describe('exercícios com nota', () => {
  it('nota embaixo do exercício da mesma sessão e dia; outra versão do mesmo dia não entra', () => {
    const lista = exerciciosDoTreino(DIAS, sessao(), [nota({}), nota({ id: 'n2', data: '2026-11-28' }), nota({ id: 'n3', sessaoUid: 'sb' })]);
    expect(lista.map((e) => [e.nome, e.nota?.texto ?? null])).toEqual([['Supino', 'Doeu o ombro.'], ['Remada', null]]);
    expect(lista[1].nota).toBeNull();
  });

  it('sem permissão o texto vem nulo: fica a nota sem texto (o "Com nota")', () => {
    const [supino] = exerciciosDoTreino(DIAS, sessao(), [nota({ texto: null })]);
    expect(supino.nota).toEqual({ texto: null });
  });

  it('nota de exercício sem série marcada entra no fim, com o nome da API', () => {
    const lista = exerciciosDoTreino(DIAS, sessao(), [nota({ exercicioUid: 'e5', exercicioNome: 'Prancha' }), nota({ id: 'n6', exercicioUid: 'e6', exercicioNome: null })]);
    expect(lista.map((e) => e.nome)).toEqual(['Supino', 'Remada', 'Prancha', 'Exercício']);
    expect(lista[2].series).toEqual([]);
  });

  it('sem execuções no dia, só as notas', () => {
    expect(exerciciosDoTreino([], sessao(), [nota({})]).map((e) => e.nome)).toEqual(['Supino']);
  });

  it('a troca "só hoje" deste treino vira a frase no nome; de outro dia ou outra versão, não', () => {
    const troca = (parcial: Partial<TrocaDeExercicio>): TrocaDeExercicio => ({
      data: '2026-11-29', planoVersaoId: 'v1', sessaoUid: 'sa', sessao: 'Treino A', exercicioUid: 'e2',
      principal: { exercicioId: 'x0', nome: 'Leg press' }, alternativa: { exercicioId: 'x2', nome: 'Hack' }, series: 1, vistoEm: null, ...parcial,
    });
    const lista = exerciciosDoTreino(DIAS, sessao(), [], [troca({}), troca({ exercicioUid: 'e1', data: '2026-11-28' }), troca({ exercicioUid: 'e1', planoVersaoId: 'v0' })]);
    expect(lista.map((e) => e.nome)).toEqual(['Supino', 'Trocou Leg press por Hack (só hoje)']);
  });
});

describe('série no resumo do treinador', () => {
  it('em placas: as placas e o kg estimado; sem placas ou com etapas, o texto de sempre', () => {
    expect(textoDaSerieFeita({ ...serie, carga: 30, placas: 6, pesoDaPlacaKg: 5 }, 'kg')).toBe('WS 6 placas (≈ 30 kg, estimado) × 10');
    expect(textoDaSerieFeita({ ...serie, carga: 30, placas: 6, pesoDaPlacaKg: 5, repeticoes: null }, 'kg')).toBe('WS 6 placas (≈ 30 kg, estimado) × sem repetições');
    expect(textoDaSerieFeita(serie, 'kg')).toBe('WS 60 kg × 10');
  });
});

describe('mídias', () => {
  it('fotos e vídeo separados na ordem; duração do vídeo e rótulo da foto', () => {
    const { fotos, videos } = separarMidias([
      { id: 'b', tipo: 'FOTO', ordem: 2, tamanho: 1 }, { id: 'v', tipo: 'VIDEO', ordem: 1, tamanho: 1, duracaoSegundos: 12 }, { id: 'a', tipo: 'FOTO', ordem: 0, tamanho: 1 },
    ]);
    expect(fotos.map((f) => f.id)).toEqual(['a', 'b']);
    expect(videos.map((v) => v.id)).toEqual(['v']);
    expect(duracaoDoVideo(12)).toBe('0:12');
    expect(duracaoDoVideo(75.4)).toBe('1:15');
    expect(duracaoDoVideo(null)).toBeNull();
    expect(rotuloDaFoto(1, 4)).toBe('Foto 2 de 4');
  });
});

describe('esforço e duração por treino (Evolução)', () => {
  it('treino sem esforço fica fora da série (nunca zero) e aparece "—" na tabela', () => {
    const r = esforcoEDuracao([
      sessao({ id: 'b', data: '2026-11-28', esforco: null, duracaoSegundos: null }),
      sessao({ id: 'a', data: '2026-11-20', esforco: 6 }),
      sessao({ id: 'c', data: '2026-11-29', esforco: 8, duracaoSegundos: 1800, nome: 'Pernas' }),
      sessao({ id: 'r', data: '2026-11-27', concluida: false, esforco: 9 }),
    ]);
    expect(r.esforco.map((p) => [p.data, p.valor])).toEqual([['2026-11-20', 6], ['2026-11-29', 8]]);
    expect(r.duracao.map((p) => [p.data, p.valor])).toEqual([['2026-11-20', 52], ['2026-11-29', 30]]);
    expect(r.linhas.map((l) => [l.data, l.nome, l.esforco, l.duracao])).toEqual([
      ['2026-11-29', 'Pernas', '8/10', '30 min'], ['2026-11-28', 'Treino A', '—', '—'], ['2026-11-20', 'Treino A', '6/10', '52 min'],
    ]);
  });

  it('a barra guarda a sessão do plano (cor) e se foi feito em parte', () => {
    const { duracao } = esforcoEDuracao([sessao({ nome: 'Pernas pesado', resultado: 'PARCIAL' })]);
    expect(duracao[0]).toMatchObject({ sessao: 'Treino A', nome: 'Pernas pesado', parcial: true, valor: 52 });
  });

  it('diz em quantos treinos o esforço foi informado; com todos (3 ou mais), nada', () => {
    expect(textoDoEsforcoInformado(1, 5)).toBe('O aluno informou o esforço em 1 de 5 treinos.');
    expect(textoDoEsforcoInformado(1, 1)).toBe('O aluno informou o esforço em 1 de 1 treino.');
    expect(textoDoEsforcoInformado(0, 5)).toBe('O aluno não informou o esforço em nenhum treino deste período.');
    expect(textoDoEsforcoInformado(5, 5)).toBeNull();
  });

  it('média e comparação com o período anterior são conta dos valores', () => {
    const { duracao } = esforcoEDuracao([sessao({ id: 'a', duracaoSegundos: 3600 }), sessao({ id: 'b', duracaoSegundos: 4200 }), sessao({ id: 'c', duracaoSegundos: null })]);
    expect(mediaDeMinutos(duracao)).toBe(65);
    expect(mediaDeMinutos([])).toBeNull();
    expect(comparacaoDaMedia(65, 60)).toBe('5 min a mais que no período anterior (60 min)');
    expect(comparacaoDaMedia(55, 60)).toBe('5 min a menos que no período anterior (60 min)');
    expect(comparacaoDaMedia(60, 60)).toBe('igual ao período anterior (60 min)');
    expect(comparacaoDaMedia(60, null)).toBeNull();
  });
});

describe('modo restrito e "Visto" da nota (decisão de 30/11)', () => {
  it('na Evolução, esforço escondido é restrito (não "sem esforço") e a duração continua', () => {
    const r = esforcoEDuracao([sessao({ restrito: true, esforco: null }), sessao({ id: 's2', data: '2026-11-28', restrito: true, esforco: null })]);
    expect(r.restrito).toBe(true);
    expect(r.esforco).toEqual([]);
    expect(r.duracao).toHaveLength(2);
    expect(esforcoEDuracao([sessao({ esforco: 7 })]).restrito).toBe(false);
  });

  it('o texto no lugar do conteúdo restrito é o combinado', () => {
    expect(SEM_PERMISSAO_PARA_O_TEXTO).toBe('Conteúdo restrito à sua permissão');
  });

  it('a linha restrita (sem esforço nem mídias da API) não inventa esforço nem fotos', () => {
    expect(metadadosDaLinha(sessao({ restrito: true, esforco: null, midias: 0 }))).toBe(metadadosDaLinha(sessao()));
  });

  it('marca o "Visto" só fora do modo restrito, com nota e com a sessão no servidor', () => {
    expect(deveMarcarNotasVistas(sessao({ comNota: true }))).toBe(true);
    expect(deveMarcarNotasVistas(sessao({ comNota: true, restrito: true }))).toBe(false);
    expect(deveMarcarNotasVistas(sessao({ comNota: false }))).toBe(false);
    expect(deveMarcarNotasVistas(sessao({ comNota: true, id: undefined }))).toBe(false);
  });

  it('observação do aluno (D15): nota ou comentário geral com texto; restrito, só a nota conta', () => {
    expect(temObservacaoDoAluno(sessao())).toBe(false);
    expect(temObservacaoDoAluno(sessao({ comNota: true }))).toBe(true);
    expect(temObservacaoDoAluno(sessao({ comentario: 'Rendeu bem' }))).toBe(true);
    expect(temObservacaoDoAluno(sessao({ comentario: '   ' }))).toBe(false);
    expect(temObservacaoDoAluno(sessao({ comentario: 'Rendeu bem', restrito: true }))).toBe(false);
    expect(temObservacaoDoAluno(sessao({ comNota: true, restrito: true }))).toBe(true);
  });

  it('a linha da regra "Nota no treino": ligada, desligada ou some sem a informação', () => {
    expect(textoDaRegraNotaNoTreino(true)).toContain('ligada');
    expect(textoDaRegraNotaNoTreino(false)).toContain('desligada');
    expect(textoDaRegraNotaNoTreino(null)).toBeNull();
    expect(textoDaRegraNotaNoTreino(undefined)).toBeNull();
  });
});

describe('selos das séries feitas (registro aberto da lista de treinos concluídos, 11/12)', () => {
  it('texto do registro e cor pelo papel: Feeder azul, Working índigo, Back off magenta; rest-pause com o total', () => {
    const etapa = (posicao: number, repeticoes: number) => ({ posicao, repeticoes, carga: 48, situacao: 'FEITA' as const });
    const selos = selosDasSeriesFeitas([
      { ...serie, id: 'a', tipo: 'Feeder', papel: 'PREPARACAO', carga: 33.5, repeticoes: 5 },
      { ...serie, id: 'b', tipo: 'Working', papel: 'TRABALHO', carga: 48, repeticoes: 11, etapas: [etapa(1, 7), etapa(2, 4)] },
      { ...serie, id: 'c', tipo: 'Back off', papel: 'POS_TRABALHO', carga: 25, repeticoes: 8 },
    ], 'kg');
    expect(selos.map((s) => [s.texto, s.cor])).toEqual([
      ['Feeder 33,5 kg × 5', 'AZUL'],
      ['Working 48 kg × 7+4 = 11', 'INDIGO'],
      ['Back off 25 kg × 8', 'MAGENTA'],
    ]);
    // A dica (leitor de tela e dica do mouse) é o mesmo texto inteiro; a chave é a da série.
    expect(selos.map((s) => [s.chave, s.dica === s.texto])).toEqual([['a', true], ['b', true], ['c', true]]);
  });

  it('sem papel (cardio, histórico antigo) ou papel "Outro": selo neutro', () => {
    expect(selosDasSeriesFeitas([serie, { ...serie, id: 'o', papel: 'OUTRO' }], 'kg').map((s) => s.cor)).toEqual([null, null]);
  });
});

it('recorde no exercício: pelo exercício da biblioteca; sem ele, nunca', () => {
  const [supino, remada] = exerciciosDoTreino(DIAS, sessao(), []);
  const recordes = [{ exercicioId: 'x1' }];
  expect([comRecorde(supino, recordes), comRecorde(remada, recordes), comRecorde({ exercicioId: null }, recordes)]).toEqual([true, false, false]);
});
