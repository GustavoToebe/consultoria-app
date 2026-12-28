import type { AvaliacaoFisica, CampoDaMedida, MedidasCorporais } from '../api/avaliacaoFisicaTipos';
import { MEDIDAS, medidasVazias } from './avaliacaoFisica';
import {
  agruparMedidas, compararAvaliacoes, diferencaEntre, GRUPOS_DO_HISTORICO, gruposDoHistorico, linhaDoHistorico, formatadorDeDatas, GRUPOS_DE_MEDIDAS, idsDasDuasUltimas,
  linhaDoPeso, maisRecentesPrimeiro, PARES_DIREITA_ESQUERDA, resumoDaMedida, seriesDoPar, type ComparacaoDeAvaliacoes, type LinhaComparada,
} from './comparacaoDeAvaliacoes';

function av(id: string, data: string, parcial: Partial<MedidasCorporais>): AvaliacaoFisica {
  return { id, data, medidas: { ...medidasVazias(), ...parcial }, observacao: null, pesoKg: null, versao: 0, criadoEm: '', alteradoEm: '' };
}

function ok(c: ComparacaoDeAvaliacoes) {
  if (c.estado !== 'ok') throw new Error(`esperava ok, veio ${c.motivo}`);
  return c;
}

function linha(c: ComparacaoDeAvaliacoes, chave: CampoDaMedida): LinhaComparada {
  const l = ok(c).grupos.flatMap((g) => g.itens).find((i) => i.chave === chave);
  if (!l) throw new Error(`sem linha ${chave}`);
  return l;
}

describe('grupos', () => {
  it('ordem fixa: Tronco, Braços, Pernas, com as medidas na ordem do grupo (não a da entrada)', () => {
    expect(GRUPOS_DE_MEDIDAS.map((g) => g.titulo)).toEqual(['Tronco', 'Braços', 'Pernas']);
    expect(GRUPOS_DE_MEDIDAS[0].campos).toEqual(['pescoco', 'ombro', 'peitoral', 'cintura', 'abdomen', 'quadril']);
    const itens = [...MEDIDAS].reverse().map((m) => ({ chave: m.campo }));
    const { grupos, semGrupo } = agruparMedidas(itens);
    expect(semGrupo).toEqual([]);
    expect(grupos.map((g) => g.id)).toEqual(['tronco', 'bracos', 'pernas']);
    expect(grupos[2].itens.map((i) => i.chave)).toEqual(['coxaDireita', 'coxaEsquerda', 'panturrilhaDireita', 'panturrilhaEsquerda', 'tornozeloDireito', 'tornozeloEsquerdo']);
  });

  it('toda medida do código está em exatamente um grupo', () => {
    const todas = GRUPOS_DE_MEDIDAS.flatMap((g) => g.campos);
    expect([...todas].sort()).toEqual(MEDIDAS.map((m) => m.campo).sort());
  });

  it('chave desconhecida não some: vai em semGrupo; grupo vazio não aparece', () => {
    const { grupos, semGrupo } = agruparMedidas([{ chave: 'peso' }, { chave: 'cintura' }, { chave: 'altura' }]);
    expect(grupos.map((g) => g.id)).toEqual(['tronco']);
    expect(semGrupo.map((i) => i.chave)).toEqual(['peso', 'altura']);
    expect(agruparMedidas([])).toEqual({ grupos: [], semGrupo: [] });
  });
});

describe('comparação de 2 a 5 datas', () => {
  const a = av('a', '2026-11-01', { cintura: 90, peitoral: 100, bracoDireito: 34.4 });
  const b = av('b', '2026-11-05', { cintura: 88, peitoral: 101 });
  const c = av('c', '2026-11-09', { cintura: 89.5, peitoral: 100 });
  const d = av('d', '2026-11-13', { cintura: 87, peitoral: 102, bracoDireito: 35.2 });
  const todas = [c, a, d, b];

  it('2 datas fora de ordem: colunas cronológicas, valores e frase simples', () => {
    const r = ok(compararAvaliacoes(todas, ['d', 'a']));
    expect(r.colunas.map((x) => x.dataTexto)).toEqual(['01/11', '13/11']);
    expect(r.referencia).toBe('Variação = 13/11 menos 01/11.');
    const cintura = linha(r, 'cintura');
    expect(cintura.celulas.map((x) => x.texto)).toEqual(['90,0 cm', '87,0 cm']);
    expect(cintura.variacao).toEqual({ valor: -3, direcao: 'reducao', texto: '−3,0 cm' });
  });

  it('3 e 4 datas fora de ordem: variação usa a primeira e a última, e a frase diz isso', () => {
    const tres = ok(compararAvaliacoes(todas, ['c', 'a', 'b']));
    expect(tres.colunas.map((x) => x.id)).toEqual(['a', 'b', 'c']);
    expect(tres.referencia).toBe('Variação = 09/11 menos 01/11 (primeira e última datas selecionadas).');
    expect(linha(tres, 'cintura').variacao.texto).toBe('−0,5 cm');
    const quatro = ok(compararAvaliacoes(todas, ['d', 'b', 'a', 'c']));
    expect(quatro.colunas.map((x) => x.id)).toEqual(['a', 'b', 'c', 'd']);
    expect(quatro.referencia).toBe('Variação = 13/11 menos 01/11 (primeira e última datas selecionadas).');
    expect(linha(quatro, 'cintura')).toMatchObject({ celulas: [{ valor: 90 }, { valor: 88 }, { valor: 89.5 }, { valor: 87 }], variacao: { texto: '−3,0 cm' } });
  });

  it('aumento, redução e igual (sem sinal), só como direção', () => {
    const r = compararAvaliacoes(todas, ['a', 'd']);
    expect(linha(r, 'peitoral').variacao).toEqual({ valor: 2, direcao: 'aumento', texto: '+2,0 cm' });
    expect(linha(compararAvaliacoes(todas, ['a', 'c']), 'peitoral').variacao).toEqual({ valor: 0, direcao: 'igual', texto: '0,0 cm' });
  });

  it('arredondamento: 35,2 − 34,4 = +0,8 (sem 0,7999)', () => {
    const v = linha(compararAvaliacoes(todas, ['a', 'd']), 'bracoDireito').variacao;
    expect(v).toEqual({ valor: 0.8, direcao: 'aumento', texto: '+0,8 cm' });
    expect(linha(compararAvaliacoes(todas, ['d', 'a']), 'bracoDireito').variacao.texto).toBe('+0,8 cm');
    const inverso = compararAvaliacoes([av('x', '2026-01-01', { cintura: 35.2 }), av('y', '2026-02-01', { cintura: 34.4 })], ['x', 'y']);
    expect(linha(inverso, 'cintura').variacao).toEqual({ valor: -0.8, direcao: 'reducao', texto: '−0,8 cm' });
  });

  it('medida ausente na primeira: "Não registrada" e variação "Indisponível" (nunca a partir de zero)', () => {
    const r = compararAvaliacoes([av('1', '2026-01-01', {}), av('2', '2026-02-01', { cintura: 80 })], ['1', '2']);
    expect(linha(r, 'cintura')).toMatchObject({
      celulas: [{ valor: null, texto: 'Não registrada' }, { valor: 80, texto: '80,0 cm' }],
      variacao: { valor: null, direcao: 'indisponivel', texto: 'Indisponível' },
    });
  });

  it('medida ausente na última e no meio', () => {
    const t = [av('1', '2026-01-01', { cintura: 80, quadril: 100 }), av('2', '2026-02-01', { cintura: 81 }), av('3', '2026-03-01', { quadril: 98 })];
    const r = compararAvaliacoes(t, ['1', '2', '3']);
    expect(linha(r, 'cintura')).toMatchObject({ celulas: [{ valor: 80 }, { valor: 81 }, { valor: null, texto: 'Não registrada' }], variacao: { texto: 'Indisponível' } });
    // Ausente só no meio: a variação usa as pontas, que existem.
    const meio = compararAvaliacoes([av('1', '2026-01-01', { quadril: 100 }), av('2', '2026-02-01', {}), av('3', '2026-03-01', { quadril: 98 })], ['1', '2', '3']);
    expect(linha(meio, 'quadril')).toMatchObject({ celulas: [{ valor: 100 }, { valor: null, texto: 'Não registrada' }, { valor: 98 }], variacao: { valor: -2, texto: '−2,0 cm' } });
  });

  it('valores extremos 0,1 e 300', () => {
    const t = [av('1', '2026-01-01', { cintura: 0.1 }), av('2', '2026-02-01', { cintura: 300 })];
    expect(linha(compararAvaliacoes(t, ['1', '2']), 'cintura')).toMatchObject({ celulas: [{ texto: '0,1 cm' }, { texto: '300,0 cm' }], variacao: { texto: '+299,9 cm' } });
    expect(linha(compararAvaliacoes(t, ['2', '1']), 'cintura').variacao.texto).toBe('+299,9 cm');
  });

  it('zero é valor real (0,0 cm), não ausência', () => {
    const t = [av('1', '2026-01-01', { cintura: 0 }), av('2', '2026-02-01', { cintura: 5 })];
    expect(linha(compararAvaliacoes(t, ['1', '2']), 'cintura')).toMatchObject({ celulas: [{ valor: 0, texto: '0,0 cm' }, { valor: 5 }], variacao: { texto: '+5,0 cm' } });
  });

  it('agrupa na ordem fixa, esconde grupo e medida sem valor, e deixa o peso fora', () => {
    const r = ok(compararAvaliacoes([{ ...a, pesoKg: 80 }, { ...d, pesoKg: 79 }], ['a', 'd']));
    expect(r.grupos.map((g) => g.titulo)).toEqual(['Tronco', 'Braços']);
    expect(r.grupos[0].itens.map((i) => i.chave)).toEqual(['peitoral', 'cintura']);
    expect(r.grupos.flatMap((g) => g.itens).some((i) => (i.chave as string) === 'peso')).toBe(false);
  });

  it('anos diferentes (2025 × 2026): colunas e frase em dd/mm/aaaa, nas 2, 3 e 4 datas', () => {
    const t = [av('a', '2025-11-01', { cintura: 90 }), av('b', '2026-03-10', { cintura: 89 }), av('c', '2026-11-01', { cintura: 88 })];
    const dois = ok(compararAvaliacoes(t, ['c', 'a']));
    expect(dois.colunas.map((x) => x.dataTexto)).toEqual(['01/11/2025', '01/11/2026']);
    expect(dois.referencia).toBe('Variação = 01/11/2026 menos 01/11/2025.');
    const tres = ok(compararAvaliacoes(t, ['a', 'b', 'c']));
    expect(tres.colunas.map((x) => x.dataTexto)).toEqual(['01/11/2025', '10/03/2026', '01/11/2026']);
    expect(tres.referencia).toBe('Variação = 01/11/2026 menos 01/11/2025 (primeira e última datas selecionadas).');
    // Só as duas do mesmo ano: volta ao dd/mm (a regra olha as datas ESCOLHIDAS, não todas as avaliações).
    const mesmo = ok(compararAvaliacoes(t, ['b', 'c']));
    expect(mesmo.colunas.map((x) => x.dataTexto)).toEqual(['10/03', '01/11']);
    expect(mesmo.referencia).toBe('Variação = 01/11 menos 10/03.');
  });

  it('mesmo ano: saída antiga preservada (dd/mm), inclusive na virada de 01/01 a 31/12', () => {
    const r = ok(compararAvaliacoes([av('a', '2026-01-01', { cintura: 90 }), av('b', '2026-12-31', { cintura: 88 })], ['a', 'b']));
    expect(r.colunas.map((x) => x.dataTexto)).toEqual(['01/01', '31/12']);
    expect(r.referencia).toBe('Variação = 31/12 menos 01/01.');
  });

  it('nenhuma medida com valor nas datas escolhidas: ok com grupos vazios (a tela decide o texto)', () => {
    const r = ok(compararAvaliacoes([av('a', '2026-01-01', {}), av('b', '2026-02-01', {})], ['a', 'b']));
    expect(r.grupos).toEqual([]);
    expect(r.colunas).toHaveLength(2);
  });

  it('uma data só, zero datas, mais de 4 e ids inexistentes ou repetidos: inválido, sem lançar', () => {
    expect(compararAvaliacoes(todas, ['a'])).toMatchObject({ estado: 'invalido', motivo: 'poucas' });
    expect(compararAvaliacoes(todas, [])).toMatchObject({ estado: 'invalido', motivo: 'poucas', mensagem: 'Escolha pelo menos 2 datas para comparar.' });
    expect(compararAvaliacoes([], ['a', 'b'])).toMatchObject({ estado: 'invalido', motivo: 'poucas' });
    expect(compararAvaliacoes(todas, ['a', 'a'])).toMatchObject({ estado: 'invalido', motivo: 'poucas' });
    expect(compararAvaliacoes(todas, ['a', 'zzz'])).toMatchObject({ estado: 'invalido', motivo: 'poucas' });
    const cinco = [...todas, av('e', '2026-11-14', { cintura: 86 })];
    expect(compararAvaliacoes([...cinco, av('f', '2026-11-30', { cintura: 80 })], ['a', 'b', 'c', 'd', 'e', 'f'])).toMatchObject({ estado: 'invalido', motivo: 'muitas', mensagem: 'Compare no máximo 5 datas.' });
  });
});

describe('resumo da evolução de uma medida', () => {
  const lista = [av('c', '2026-11-13', { cintura: 86.5 }), av('x', '2026-11-05', { quadril: 99 }), av('a', '2026-11-01', { cintura: 88 })];

  it('última medida, variação no período e "desde dd/mm", só com as datas que têm a medida', () => {
    expect(resumoDaMedida(lista, 'cintura')).toEqual({
      pontos: 2,
      ultima: { valor: 86.5, data: '2026-11-13', dataTexto: '13/11', dataCompleta: '13/11/2026', texto: '86,5 cm' },
      variacao: { valor: -1.5, direcao: 'reducao', texto: '−1,5 cm' },
      desde: 'desde 01/11',
    });
  });

  it('um ponto: só o valor, sem variação nem "desde"', () => {
    expect(resumoDaMedida(lista, 'quadril')).toEqual({
      pontos: 1, ultima: { valor: 99, data: '2026-11-05', dataTexto: '05/11', dataCompleta: '05/11/2026', texto: '99,0 cm' }, variacao: null, desde: null,
    });
  });

  it('anos diferentes (2025 × 2026): "desde" leva o ano; dataTexto da última continua dd/mm e dataCompleta traz o ano', () => {
    const r = resumoDaMedida([av('1', '2025-11-01', { cintura: 90 }), av('2', '2026-11-01', { cintura: 88 })], 'cintura');
    expect(r.desde).toBe('desde 01/11/2025');
    expect(r.ultima).toMatchObject({ dataTexto: '01/11', dataCompleta: '01/11/2026' });
    expect(r.variacao?.texto).toBe('−2,0 cm');
  });

  it('mesmo ano: "desde dd/mm" como antes (virada de ano dentro do mesmo ano civil não conta)', () => {
    const r = resumoDaMedida([av('1', '2026-01-02', { cintura: 90 }), av('2', '2026-12-31', { cintura: 88 })], 'cintura');
    expect(r.desde).toBe('desde 02/01');
    expect(r.ultima?.dataCompleta).toBe('31/12/2026');
  });

  it('nenhum ponto e lista vazia', () => {
    expect(resumoDaMedida(lista, 'coxaDireita')).toEqual({ pontos: 0, ultima: null, variacao: null, desde: null });
    expect(resumoDaMedida([], 'cintura')).toEqual({ pontos: 0, ultima: null, variacao: null, desde: null });
  });

  it('valores iguais e arredondamento', () => {
    expect(resumoDaMedida([av('1', '2026-01-01', { cintura: 80 }), av('2', '2026-02-01', { cintura: 80 })], 'cintura').variacao).toEqual({ valor: 0, direcao: 'igual', texto: '0,0 cm' });
    expect(resumoDaMedida([av('1', '2026-01-01', { cintura: 34.4 }), av('2', '2026-02-01', { cintura: 35.2 })], 'cintura').variacao?.texto).toBe('+0,8 cm');
  });
});

describe('regra única de data (D11)', () => {
  it('dd/mm no mesmo ano (inclusive 01/01 a 31/12); dd/mm/aaaa quando abrange mais de um ano, em qualquer ordem', () => {
    expect(formatadorDeDatas(['2026-01-01', '2026-12-31'])('2026-12-31')).toBe('31/12');
    expect(formatadorDeDatas(['2026-03-10'])('2026-03-10')).toBe('10/03');
    expect(formatadorDeDatas(['2026-02-01', '2025-11-01'])('2026-02-01')).toBe('01/02/2026');
    expect(formatadorDeDatas(['2025-11-01', '2026-02-01'])('2025-11-01')).toBe('01/11/2025');
    expect(formatadorDeDatas([])('2026-11-01')).toBe('01/11');
  });
});

describe('peso do dia', () => {
  const comPeso = (id: string, data: string, pesoKg: number | null): AvaliacaoFisica => ({ ...av(id, data, {}), pesoKg });
  const colunas = (...ids: string[]) => ids.map((id) => ({ id, data: '', dataTexto: '' }));

  it('células por coluna, variação com as duas pontas (kg, 2 casas, sinal escrito)', () => {
    const l = linhaDoPeso([comPeso('a', '2026-07-01', 82), comPeso('b', '2026-09-01', null), comPeso('c', '2026-11-01', 80.25)], colunas('a', 'b', 'c'));
    expect(l?.celulas).toEqual([{ valor: 82, texto: '82 kg' }, { valor: null, texto: '—' }, { valor: 80.25, texto: '80,25 kg' }]);
    expect(l?.variacao).toEqual({ valor: -1.75, direcao: 'reducao', texto: '−1,75 kg' });
    expect(linhaDoPeso([comPeso('a', '2026-07-01', 80), comPeso('b', '2026-09-01', 80)], colunas('a', 'b'))?.variacao).toMatchObject({ direcao: 'igual', texto: '0,0 kg' });
  });

  it('uma ponta sem peso: "Indisponível"; nenhuma data com peso: nulo', () => {
    const l = linhaDoPeso([comPeso('a', '2026-07-01', 82), comPeso('b', '2026-09-01', null)], colunas('a', 'b'));
    expect(l?.variacao).toEqual({ valor: null, direcao: 'indisponivel', texto: 'Indisponível' });
    expect(linhaDoPeso([comPeso('a', '2026-07-01', null), comPeso('b', '2026-09-01', null)], colunas('a', 'b'))).toBeNull();
  });
});

describe('seleção', () => {
  const lista = [av('b', '2026-11-05', {}), av('d', '2026-11-13', {}), av('a', '2026-11-01', {})];

  it('"Comparar as duas últimas": as 2 mais recentes (mais antiga primeiro); menos de 2, vazio', () => {
    expect(idsDasDuasUltimas(lista)).toEqual(['b', 'd']);
    expect(idsDasDuasUltimas([lista[0]])).toEqual([]);
    expect(idsDasDuasUltimas([])).toEqual([]);
    expect(idsDasDuasUltimas(lista.slice(0, 2))).toEqual(['b', 'd']);
  });

  it('"Mais recente" é o primeiro da ordem do histórico', () => {
    expect(maisRecentesPrimeiro(lista)[0].id).toBe('d');
    expect(maisRecentesPrimeiro([])[0]).toBeUndefined();
  });

  it('ordem do histórico: data desc, qualquer que seja a ordem da API, sem mexer na lista original', () => {
    const embaralhada = [av('a', '2026-11-01', {}), av('d', '2026-11-13', {}), av('x', '2025-12-31', {}), av('b', '2026-11-05', {})];
    expect(maisRecentesPrimeiro(embaralhada).map((x) => x.id)).toEqual(['d', 'b', 'a', 'x']);
    expect(embaralhada.map((x) => x.id)).toEqual(['a', 'd', 'x', 'b']);
  });
});

describe('pares direita × esquerda', () => {
  const lista = [
    av('c', '2026-11-13', { bracoDireito: 36, bracoEsquerdo: 35.5, coxaDireita: 60 }),
    av('a', '2026-11-01', { bracoDireito: 35, cintura: 80 }),
    av('b', '2026-11-05', { bracoEsquerdo: 35, bracoDireito: 35.5 }),
  ];

  it('só os membros são pares', () => {
    expect(PARES_DIREITA_ESQUERDA.map((p) => p.id)).toEqual(['braco', 'coxa', 'panturrilha', 'bracoContraido', 'antebraco', 'punho', 'tornozelo']);
    // @ts-expect-error cintura não é par
    expect(seriesDoPar(lista, 'cintura')).toBeNull();
  });

  it('duas séries com os pontos reais por data; data sem a medida fica fora', () => {
    const r = seriesDoPar(lista, 'braco');
    expect(r?.suficiente).toBe(true);
    expect(r?.direita.pontos).toEqual([{ data: '2026-11-01', valor: 35 }, { data: '2026-11-05', valor: 35.5 }, { data: '2026-11-13', valor: 36 }]);
    expect(r?.esquerda.pontos).toEqual([{ data: '2026-11-05', valor: 35 }, { data: '2026-11-13', valor: 35.5 }]);
    expect(r?.direita.rotulo).toBe('Braço direito');
    expect(r?.esquerda.rotulo).toBe('Braço esquerdo');
  });

  it('um lado ausente: série vazia, par insuficiente; nada some nem é inventado', () => {
    const coxa = seriesDoPar(lista, 'coxa');
    expect(coxa?.direita.pontos).toEqual([{ data: '2026-11-13', valor: 60 }]);
    expect(coxa?.esquerda.pontos).toEqual([]);
    expect(coxa?.suficiente).toBe(false);
    expect(seriesDoPar(lista, 'panturrilha')).toMatchObject({ suficiente: false, direita: { pontos: [] }, esquerda: { pontos: [] } });
    expect(seriesDoPar([], 'braco')?.suficiente).toBe(false);
  });
});

describe('histórico em tabela', () => {
  it('as colunas fixas são o peso e as 10 medidas de sempre, na ordem do pedido', () => {
    const chaves = GRUPOS_DO_HISTORICO.flatMap((g) => g.colunas.map((c) => c.chave));
    expect(chaves).toEqual(['peso', ...MEDIDAS.slice(0, 10).map((m) => m.campo)]);
    expect(GRUPOS_DO_HISTORICO.map((g) => g.titulo)).toEqual(['Peso', 'Braço (cm)', 'Tronco (cm)', 'Coxa (cm)', 'Panturrilha (cm)']);
  });

  it('cada célula traz o valor e a variação desde a anterior que mediu; sem anterior "Primeira", ausente "—", igual "0,0"', () => {
    const t1 = { ...av('t1', '2026-07-01', { cintura: 90, bracoDireito: 34 }), pesoKg: 82 };
    const t2 = av('t2', '2026-09-01', { bracoDireito: 35.2 });
    const t3 = { ...av('t3', '2026-11-01', { cintura: 87, bracoDireito: 34.4 }), pesoKg: 80 };
    const lista = [t3, t2, t1];
    const ultima = linhaDoHistorico(lista, t3, 'REDUZIR');
    expect(ultima.cintura).toEqual({ texto: '87,0', variacao: { tipo: 'mudou', texto: '▼ 3,0', tom: 'positivo', falado: 'desceu 3,0 cm, a favor da meta' } });
    expect(ultima.bracoDireito.variacao).toMatchObject({ texto: '▼ 0,8', tom: 'neutro' });
    expect(ultima.peso).toMatchObject({ texto: '80,0', variacao: { texto: '▼ 2,0', tom: 'positivo' } });
    expect(ultima.quadril).toEqual({ texto: '—', variacao: { tipo: 'semValor', texto: '—', tom: 'neutro', falado: '' } });
    expect(linhaDoHistorico(lista, t2, 'REDUZIR').cintura.texto).toBe('—');
    expect(linhaDoHistorico(lista, t1, 'REDUZIR').cintura.variacao).toEqual({ tipo: 'primeira', texto: 'Primeira', tom: 'neutro', falado: 'primeira medida' });
    const igual = av('t4', '2026-12-01', { cintura: 87 });
    expect(linhaDoHistorico([...lista, igual], igual, 'REDUZIR').cintura.variacao).toEqual({ tipo: 'igual', texto: '0,0', tom: 'neutro', falado: 'sem variação' });
  });

  it('comparar duas datas: mais nova − mais antiga em qualquer ordem, com a unidade, sem as colunas vazias nas duas', () => {
    const a = { ...av('a', '2026-07-01', { cintura: 90, bracoDireito: 34 }), pesoKg: 82 };
    const b = av('b', '2026-09-01', { cintura: 88.5, peitoral: 100 });
    const linhas = diferencaEntre([b, a], ['b', 'a'], 'AUMENTAR');
    expect(linhas.map((l) => l.chave)).toEqual(['peso', 'bracoDireito', 'peitoral', 'cintura']);
    expect(linhas.find((l) => l.chave === 'cintura')).toEqual({
      chave: 'cintura', nome: 'Cintura', unidade: 'cm', valores: '90,0 → 88,5', variacao:{ tipo: 'mudou', texto: '▼ 1,5 cm', tom: 'problema', falado: 'desceu 1,5 cm, contra a meta' },
    });
    expect(linhas.find((l) => l.chave === 'peso')).toMatchObject({ valores: '82,0 → —', variacao: { texto: '—' } });
    // A data mais antiga sem a medida: "—" (não "Primeira", que seria falso entre duas datas escolhidas).
    expect(linhas.find((l) => l.chave === 'peitoral')).toMatchObject({ valores: '— → 100,0', variacao: { tipo: 'semValor', texto: '—' } });
    const c = av('c', '2026-10-01', { cintura: 88.5 });
    expect(diferencaEntre([b, c], ['b', 'c'], null).find((l) => l.chave === 'cintura')?.variacao).toMatchObject({ tipo: 'igual', texto: '0,0 cm' });
    expect(diferencaEntre([a, b], ['a', 'a'], null)).toEqual([]);
    expect(diferencaEntre([a], ['a', 'x'], null)).toEqual([]);
  });

  it('comparar 3 e 4 datas: um valor por data em ordem cronológica e a diferença da última menos a primeira', () => {
    const todas = [
      av('c', '2026-09-01', { cintura: 88 }),
      av('a', '2026-07-01', { cintura: 90, peitoral: 99 }),
      av('d', '2026-10-01', { cintura: 87 }),
      av('b', '2026-08-01', { cintura: 93, bracoDireito: 34 }),
    ];
    const tres = diferencaEntre(todas, ['c', 'a', 'b'], null);
    expect(tres.find((l) => l.chave === 'cintura')).toMatchObject({ valores: '90,0 → 93,0 → 88,0', variacao: { texto: '▼ 2,0 cm' } });
    // Só a do meio mediu: a linha aparece, sem diferença inventada.
    expect(tres.find((l) => l.chave === 'bracoDireito')).toMatchObject({ valores: '— → 34,0 → —', variacao: { texto: '—' } });
    expect(diferencaEntre(todas, ['d', 'c', 'b', 'a'], null).find((l) => l.chave === 'cintura'))
      .toMatchObject({ valores: '90,0 → 93,0 → 88,0 → 87,0', variacao: { texto: '▼ 3,0 cm' } });
  });
});

describe('origem e unidade', () => {
  const profissional = av('p', '2026-11-01', { cintura: 90, pescoco: 38 });
  const doAluno: AvaliacaoFisica = { ...av('q', '2026-11-20', { cintura: 87 }), origem: 'ALUNO' };
  const emPolegadas: AvaliacaoFisica = { ...av('r', '2026-11-25', { cintura: 34 }), unidade: 'POL' };

  it('origens diferentes: os valores aparecem, a diferença não sai', () => {
    const r = ok(compararAvaliacoes([profissional, doAluno], ['p', 'q']));
    expect(linha(r, 'cintura').variacao.texto).toBe('Indisponível');
    expect(r.colunas.map((c) => !!c.doAluno)).toEqual([false, true]);
    const cintura = diferencaEntre([profissional, doAluno], ['p', 'q'], null).find((l) => l.chave === 'cintura')!;
    expect(cintura).toMatchObject({ valores: '90,0 → 87,0', variacao: { tipo: 'semValor' } });
  });

  it('unidades diferentes: uma linha por unidade, com lacuna e sem conversão', () => {
    const linhas = diferencaEntre([profissional, emPolegadas], ['p', 'r'], null).filter((l) => l.chave === 'cintura');
    expect(linhas.map((l) => [l.nome, l.valores, l.variacao.tipo])).toEqual([
      ['Cintura (cm)', '90,0 → —', 'semValor'],
      ['Cintura (pol)', '— → 34,0', 'semValor'],
    ]);
  });

  it('o histórico só compara com a anterior da mesma origem e unidade', () => {
    const depois: AvaliacaoFisica = { ...av('s', '2026-11-28', { cintura: 89 }) };
    expect(linhaDoHistorico([profissional, doAluno, emPolegadas, depois], depois, null).cintura.variacao.texto).toBe('▼ 1,0');
    expect(linhaDoHistorico([profissional, doAluno], doAluno, null).cintura.variacao.tipo).toBe('primeira');
  });

  it('colunas novas só quando há valor; unidade mista sai do título', () => {
    expect(gruposDoHistorico([profissional]).map((g) => g.titulo)).toEqual([...GRUPOS_DO_HISTORICO.map((g) => g.titulo), 'Pescoço e ombro (cm)']);
    expect(gruposDoHistorico([profissional, emPolegadas]).map((g) => g.titulo)).toContain('Tronco');
  });
});
