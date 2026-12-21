import type { Carga, ConteudoDieta, Serie } from '../api/tipos';
import { PALETA_DALTONICA } from './coresDeSerie';
import { somar } from './dieta';
import { CONFIGURACAO_PADRAO } from './metodologiaPadrao';
import {
  abasDoPrescrito, contagemDaAba, descricaoDoPrescrito, dietaDoPrescrito, dietaLida, diaNoComecoDoNome, medicacaoDoPrescrito,
  nomesDosTiposNoSelo, selosDasSeries, SEM_MOMENTO, suplementosDoPrescrito, tituloDoPrescrito, treinoDoPrescrito,
} from './prescritoDaAtualizacao';

describe('abasDoPrescrito', () => {
  const com = (...codigos: string[]) => (c: string) => codigos.includes(c);
  it('cada aba só com a permissão que mostra aquele dado; sem ela, some', () => {
    expect(abasDoPrescrito(com('TREINO_LER', 'DIETA_LER', 'ERGOGENICO_LER'))).toEqual(['treino', 'dieta', 'suplementos', 'medicacao']);
    expect(abasDoPrescrito(com('TREINO_LER'))).toEqual(['treino']);
    expect(abasDoPrescrito(com('DIETA_LER'))).toEqual(['dieta', 'suplementos']);
    expect(abasDoPrescrito(com('ERGOGENICO_LER'))).toEqual([]);
  });
});

describe('título e explicação', () => {
  it('com envio, a do envio; aguardando, a de agora', () => {
    expect(tituloDoPrescrito('2026-11-20T12:00:00Z')).toBe('Prescrição no envio');
    expect(tituloDoPrescrito(null)).toBe('Prescrição atual');
  });
  it('a data do envio é o dia em Brasília, sem o ano corrente', () => {
    expect(descricaoDoPrescrito('2026-11-20T12:00:00Z', '2026-12-10')).toBe('O que o aluno tinha quando enviou esta atualização · enviada em 20/11');
    // 01:30 UTC do dia 21 ainda é 20 em Brasília.
    expect(descricaoDoPrescrito('2026-11-21T01:30:00Z', '2026-12-10')).toContain('enviada em 20/11');
    expect(descricaoDoPrescrito('2025-11-20T12:00:00Z', '2026-12-10')).toContain('enviada em 20/11/2025');
    expect(descricaoDoPrescrito(null)).not.toContain('enviada em');
  });
});

const serie = (uid: string, tipo: string | null, min: number | null, max: number | null, extra: Partial<Serie> = {}): Serie => ({
  uid, tipo, repsMin: min, repsMax: max, carga: null, esforco: null, descansoSegundos: null, ...extra,
});
const pct = (min: number, max: number | null = null): Carga => ({ modo: 'PERCENTUAL_WS', percentualMin: min, percentualMax: max });

describe('selosDasSeries', () => {
  const piramide = [
    serie('a', 'WARM_UP', 10, 15),
    serie('f1', 'FEEDER', 3, 5, { carga: pct(50) }), serie('f2', 'FEEDER', 3, 5, { carga: pct(70) }), serie('f3', 'FEEDER', 3, 5, { carga: pct(85, 90) }),
    serie('w1', 'WORKING', 6, 8, { esforco: { rir: 1, rpe: null } }), serie('w2', 'WORKING', 6, 8, { esforco: { rir: 1, rpe: null } }),
    serie('b', 'BACK_OFF', 6, 8, { carga: pct(85) }),
  ];

  it('um selo por grupo, curto, na cor do tipo, com o texto inteiro na dica', () => {
    const selos = selosDasSeries(piramide, null, true);
    expect(selos.map((s) => s.texto)).toEqual([
      '1× 10–15 · Aquec.',
      '3× 3–5 · FS 50% · 70% · 85–90% WS',
      '2× 6–8 · WS · 1 RIR',
      '1× 6–8 · Back off 85% WS',
    ]);
    expect(selos.map((s) => s.cor)).toEqual(['CIANO', 'AZUL', 'INDIGO', 'MAGENTA']);
    expect(selos[0].dica).toBe('1x10 a 15 - Aquecimento');
    expect(selos[1].dica).toBe('3x3 a 5 - FS 50% · 70% · 85% a 90% da WS');
  });

  it('a cor do tipo é a do treinador (HEX) e, no modo daltônico, a da paleta distinguível', () => {
    const cfg = { ...CONFIGURACAO_PADRAO, tipos: CONFIGURACAO_PADRAO.tipos.map((t) => (t.codigo === 'WORKING' ? { ...t, cor: '#C2410C' } : t)) };
    expect(selosDasSeries(piramide, cfg, true)[2].cor).toBe('#C2410C');
    expect(selosDasSeries(piramide, cfg, true, { modoDaltonico: true })[2].cor).toBe(PALETA_DALTONICA.INDIGO);
  });

  it('no PC, o nome configurado inteiro (na padrão, FS e WS já são o nome)', () => {
    expect(selosDasSeries(piramide, null, false).map((s) => s.texto)).toEqual([
      '1× 10–15 · Aquecimento',
      '3× 3–5 · FS 50% · 70% · 85–90% WS',
      '2× 6–8 · WS · 1 RIR',
      '1× 6–8 · Back off 85% WS',
    ]);
  });

  it('não perde técnica, blocos, AMRAP, carga fixa, RPE, cardio nem a observação', () => {
    const [rest, cluster, amrap, fixa, cardio] = selosDasSeries([
      serie('r', 'WORKING', 8, 8, { tecnica: { tipo: 'REST_PAUSE', pausaSegundos: 20, pausas: 1 } }),
      serie('c', 'WORKING', 9, 9, { tecnica: { tipo: 'CLUSTER', pausaSegundos: 15, blocos: [3, 3, 3] } }),
      serie('m', 'BACK_OFF', null, null, { amrap: true }),
      serie('k', null, 10, 12, { carga: { modo: 'CARGA_FIXA', percentualMin: null, percentualMax: null, valorKg: 12 }, esforco: { rir: null, rpe: 8 }, alvoExtra: 'faça 3 a 4 pausas' }),
      serie('x', null, null, null, { cardio: { duracaoMin: 50 } as Serie['cardio'] }),
    ], null, true);
    expect(rest.texto).toMatch(/^1× 8 · WS \+ Rest pause/);
    expect(cluster.texto).toMatch(/^1× 9 \(3×3\) · WS com Cluster/);
    expect(amrap.texto).toBe('1× AMRAP · Back off');
    // A observação do treinador fica como ele escreveu (sem travessão).
    expect(fixa.texto).toBe('1× 10–12 · Série · 12 kg · RPE 8 · faça 3 a 4 pausas');
    expect(fixa.cor).toBeNull();
    expect(cardio).toMatchObject({ texto: '1× 50 min', cor: null });
  });

  it('tipo da metodologia do plano, abreviado como no editor', () => {
    const cfg = { tipos: [{ codigo: 'W', nome: 'Aquecimento específico', papel: 'AQUECIMENTO', repeticoes: { min: 1, max: 1 }, cargaPadrao: null, esforcoPadrao: null, regraPercentuais: null, explicacao: '' }], tecnicas: [] };
    const [s] = selosDasSeries([serie('a', 'W', 12, 12)], cfg as never, true);
    expect(s).toMatchObject({ texto: '1× 12 · Aquec.', dica: '1x12 - Aquecimento específico', cor: 'CIANO' });
  });

  it('"Feeder set" e "Working set": por extenso no PC, FS e WS no celular, com o nome inteiro na dica (Gustavo, 11/12)', () => {
    const tipo = (codigo: string, nome: string, papel: string) => ({ codigo, nome, papel, repeticoes: { min: 1, max: 1 }, cargaPadrao: null, esforcoPadrao: null, regraPercentuais: null, explicacao: '' });
    const cfg = { tipos: [tipo('FEEDER', 'Feeder set', 'PREPARACAO'), tipo('WORKING', 'Working set', 'TRABALHO')], tecnicas: [] };
    const series = [serie('f', 'FEEDER', 3, 5, { carga: pct(85, 90) })];
    const [pc] = selosDasSeries(series, cfg as never, false);
    const [celular] = selosDasSeries(series, cfg as never, true);
    expect(pc.texto).toBe('1× 3–5 · Feeder set 85–90% Working set');
    expect(celular.texto).toBe('1× 3–5 · FS 85–90% WS');
    expect(celular.dica).toBe(pc.dica);
    expect(celular.dica).toContain('Feeder set');
  });
});

describe('nomesDosTiposNoSelo', () => {
  it('celular: a sigla da padrão pelo nome por extenso (sem caixa); o resto como no editor', () => {
    expect(nomesDosTiposNoSelo(['Aquecimento', ' feeder SET ', 'Working set', 'Back off', 'Top set', 'FS'], true))
      .toEqual(['Aquec.', 'FS', 'WS', 'Back off', 'Top set', 'FS']);
  });

  it('PC: o nome configurado, só sem os espaços das pontas', () => {
    expect(nomesDosTiposNoSelo(['Aquecimento', ' Feeder set '], false)).toEqual(['Aquecimento', 'Feeder set']);
  });
});

const sessao = (uid: string, dia: number | null, nome: string, tipo: string, exercicios: unknown[]) => ({
  uid, nome, diaSemana: dia, tipo, frequenciaSemanal: null, observacao: null, cardio: null, grupos: [], exercicios,
});
const exercicio = (uid: string, nome: string, series: Serie[], modalidade: string | null = null) => ({
  uid, exercicioId: null, nome, modalidade, videoUrl: null, observacao: null, progressao: false, unidade: 'kg', series,
});

describe('treinoDoPrescrito', () => {
  const treino = { objetivo: null, orientacoes: null, sessoes: [
    sessao('s1', 1, 'Segunda - Inferiores', 'TREINO', [
      exercicio('e1', 'Agachamento livre', [serie('1', 'WARM_UP', 10, 15), serie('2', 'WORKING', 6, 8), serie('3', 'WORKING', 6, 8)]),
      exercicio('e2', ' ', []),
    ]),
    sessao('s6', 6, 'Sábado - Off', 'DESCANSO_ATIVO', [exercicio('c1', 'Cardio', [serie('x', null, null, null, { cardio: { duracaoMin: 50 } as Serie['cardio'] })], 'CARDIO')]),
    sessao('s7', 7, 'Domingo', 'DESCANSO', []),
    sessao('s3', 3, 'Quarta - Mobilidade', 'DESCANSO_ATIVO', [exercicio('m1', 'Prancha', [serie('p', null, 30, 30)])]),
  ] };

  it('um dia por sessão: título com o dia, atalho curto e totais', () => {
    const [seg] = treinoDoPrescrito(treino, true);
    expect(seg).toMatchObject({ titulo: 'Segunda · Inferiores', atalho: 'Seg', folga: false, totais: '2 exercícios · 3 séries', linhaDaFolga: null });
    expect(seg.exercicios.map((e) => e.nome)).toEqual(['Agachamento livre', 'Exercício']);
    expect(seg.exercicios[0].selos.map((s) => s.texto)).toEqual(['1× 10–15 · Aquec.', '2× 6–8 · WS']);
  });

  it('folga numa linha: descanso, ou descanso ativo só com cardio; com musculação continua bloco', () => {
    const [, sab, dom, qua] = treinoDoPrescrito(treino, true);
    expect(sab).toMatchObject({ folga: true, atalho: 'Sáb', linhaDaFolga: 'Sábado · Off · Cardio 1× 50 min' });
    expect(dom).toMatchObject({ folga: true, linhaDaFolga: 'Domingo · Descanso' });
    expect(qua.folga).toBe(false);
  });

  it('sem dia fixo, o nome vira título e atalho (o dia do começo do nome, curto); a contagem conta as sessões', () => {
    const semDia = { ...treino, sessoes: [sessao('a', null, 'Treino A', 'TREINO', []), sessao('b', null, '', 'TREINO', []), sessao('c', null, 'Quinta - Inferiores', 'TREINO', [])] };
    expect(treinoDoPrescrito(semDia, true).map((d) => [d.titulo, d.atalho])).toEqual([['Treino A', 'Treino A'], ['Sessão 2', 'Sessão 2'], ['Quinta - Inferiores', 'Qui']]);
    expect(contagemDaAba('treino', semDia)).toEqual({ numero: 3, vazia: false });
    expect(contagemDaAba('treino', treino)).toEqual({ numero: 4, vazia: false });
    expect(contagemDaAba('treino', { ...treino, sessoes: [] })).toEqual({ numero: 0, vazia: true });
  });

  it('dia no começo do nome: com ou sem acento e "-feira"; palavra que só começa igual não conta', () => {
    expect(['Quinta - Inferiores', 'segunda-feira', 'TERCA superiores', 'Sábado', 'Domingo: off'].map(diaNoComecoDoNome)).toEqual(['Qui', 'Seg', 'Ter', 'Sáb', 'Dom']);
    expect(['Quintal', 'Treino de quinta', ''].map(diaNoComecoDoNome)).toEqual([null, null, null]);
  });
});

describe('dieta, suplementos e medicação', () => {
  const item = (uid: string, nome: string, quantidade: number | null, kcal: number | null = 100) => ({ uid, alimentoId: null, nome, quantidade, unidade: 'g' as const, kcal, proteina: 1, carboidrato: 1, gordura: 1, manual: true });
  const dieta: ConteudoDieta = dietaLida({
    objetivo: null, dataInicio: null, profissional: null, orientacoes: [], observacoes: null, aguaLitros: 3, variacoes: [],
    refeicoes: [{ uid: 'r1', nome: 'Almoço', horario: '12:00', observacao: null, opcoes: [
      { uid: 'o1', rotulo: 'A', itens: [item('i1', 'Arroz branco', 100), item('i2', 'Salada', null, null)] },
      { uid: 'o2', rotulo: 'B', itens: [item('i3', 'Macarrão', 80)] }] }],
    suplementacao: [
      { uid: 's1', nome: 'Creatina', dose: '5 g', horario: 'Primeira refeição', observacao: '', link: null },
      { uid: 's2', nome: 'Ômega 3', dose: '', horario: '', observacao: '', link: null },
      { uid: 's3', nome: 'Whey', dose: '30 g', horario: 'primeira refeição ', observacao: '', link: null },
      { uid: 's4', nome: ' ', dose: '', horario: '', observacao: '', link: null }],
    ergogenicos: [{ uid: 'g1', nome: 'Item fictício', principioAtivo: '', concentracao: '10 mg', dose: '1', horario: 'manhã', observacao: '', prescricao: '' },
      { uid: 'g2', nome: '', principioAtivo: '', concentracao: '', dose: '', horario: '', observacao: '', prescricao: '' }],
  });

  it('refeições com os itens da primeira opção, quantidade ausente nula e a kcal da opção A', () => {
    const [secao] = dietaDoPrescrito(dieta);
    expect(secao.rotulo).toBeNull();
    expect(secao.refeicoes[0]).toMatchObject({ nome: 'Almoço', horario: '12:00', outrasOpcoes: 1, atalho: 'R1', tituloDoAtalho: 'Almoço' });
    expect(secao.refeicoes[0].itens.map((i) => [i.nome, i.detalhe])).toEqual([['Arroz branco', '100 g'], ['Salada', null]]);
    // Só a opção A (sem o Macarrão da B), com a mesma soma do editor.
    expect(secao.refeicoes[0].totais).toEqual(somar(dieta.refeicoes[0].opcoes[0].itens));
  });

  it('variações viram seções com o rótulo e os dias, e a aba conta variações', () => {
    const comVariacoes = { ...dieta, refeicoes: [], variacoes: [
      { uid: 'v1', rotulo: 'Dia de treino', dias: [1, 3, 5], refeicoes: dieta.refeicoes },
      { uid: 'v2', rotulo: 'Descanso', dias: [2, 4], refeicoes: dieta.refeicoes }] };
    const [treino, descanso] = dietaDoPrescrito(comVariacoes);
    expect(treino.rotulo).toBe('Dia de treino · Seg, Qua e Sex');
    // O mesmo "R1" nas duas variações seria ambíguo no atalho: vai a variação na frente.
    expect([treino.refeicoes[0], descanso.refeicoes[0]].map((r) => [r.atalho, r.tituloDoAtalho])).toEqual([['V1 R1', 'Dia de treino · Almoço'], ['V2 R1', 'Descanso · Almoço']]);
    expect(contagemDaAba('dieta', comVariacoes)).toEqual({ numero: 2, vazia: false });
    expect(contagemDaAba('dieta', dieta)).toEqual({ numero: 1, vazia: false });
  });

  it('suplementos agrupados pelo momento, na ordem, sem horário por último', () => {
    expect(suplementosDoPrescrito(dieta)).toEqual([
      { chave: 'primeira refeição', momento: 'Primeira refeição', itens: [{ chave: 's1', nome: 'Creatina', detalhe: '5 g' }, { chave: 's3', nome: 'Whey', detalhe: '30 g' }] },
      { chave: '-', momento: SEM_MOMENTO, itens: [{ chave: 's2', nome: 'Ômega 3', detalhe: null }] },
    ]);
    expect(contagemDaAba('suplementos', dieta)).toEqual({ numero: 3, vazia: false });
  });

  it('medicação só com o que foi escrito; o horário vira o grupo', () => {
    expect(medicacaoDoPrescrito(dieta)).toEqual([{ chave: 'manhã', momento: 'manhã', itens: [{ chave: 'g1', nome: 'Item fictício', detalhe: '10 mg · 1' }] }]);
    expect(medicacaoDoPrescrito({ ...dieta, ergogenicos: null })).toEqual([]);
    expect(contagemDaAba('medicacao', { ...dieta, ergogenicos: null })).toEqual({ numero: 0, vazia: true });
  });

  it('contagem: buscando não tem número; nada publicado fica apagada', () => {
    expect(contagemDaAba('dieta', undefined)).toBeNull();
    expect(contagemDaAba('dieta', null)).toEqual({ numero: null, vazia: true });
  });
});
