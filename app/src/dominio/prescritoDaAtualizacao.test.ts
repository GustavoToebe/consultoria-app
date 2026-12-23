import type { Carga, ConteudoDieta, ItemDieta, Serie } from '../api/tipos';
import { PALETA_DALTONICA } from './coresDeSerie';
import { somar, totalDoDia } from './dieta';
import { CONFIGURACAO_PADRAO } from './metodologiaPadrao';
import {
  abasDoPrescrito, colunasDoPrescrito, contagemDaAba, descricaoDoPrescrito, dietaDoPrescrito, dietaLida, diaNoComecoDoNome,
  medicacaoDoPrescrito, mobilidadeDoPrescrito, nomesDosTiposNoSelo, selosDasSeries, SEM_MOMENTO, suplementosDoPrescrito,
  tituloDoPrescrito, treinoDoPrescrito, versaoMudouDepoisDoEnvio,
} from './prescritoDaAtualizacao';

describe('abasDoPrescrito', () => {
  const com = (...codigos: string[]) => (c: string) => codigos.includes(c);
  it('cada aba só com a permissão que mostra aquele dado; sem ela, some', () => {
    expect(abasDoPrescrito(com('TREINO_LER', 'DIETA_LER', 'ERGOGENICO_LER'))).toEqual(['treino', 'dieta', 'suplementos', 'medicacao']);
    expect(abasDoPrescrito(com('TREINO_LER'))).toEqual(['treino']);
    expect(abasDoPrescrito(com('DIETA_LER'))).toEqual(['dieta', 'suplementos']);
    expect(abasDoPrescrito(com('ERGOGENICO_LER'))).toEqual([]);
  });
  it('mobilidade: com TREINO_LER e a funcionalidade no plano da consultoria', () => {
    expect(abasDoPrescrito(com('TREINO_LER', 'DIETA_LER'), true)).toEqual(['treino', 'dieta', 'suplementos', 'mobilidade']);
    expect(abasDoPrescrito(com('DIETA_LER'), true)).toEqual(['dieta', 'suplementos']);
  });
});

describe('título e explicação', () => {
  it('com envio, a do envio; aguardando, a de agora', () => {
    expect(tituloDoPrescrito('2026-11-20T12:00:00Z')).toBe('Prescrição no envio');
    expect(tituloDoPrescrito(null)).toBe('Prescrição atual');
  });
  it('prevista e enviada, com o tempo relativo e o dia do envio em Brasília, sem o ano corrente', () => {
    const de = (enviadaEm: string | null, hoje: string, dataAtualizacao: string | null = '2026-12-21') => descricaoDoPrescrito({ dataAtualizacao, enviadaEm }, hoje);
    expect(de('2026-12-22T12:00:00Z', '2026-12-22')).toBe('Prevista para 21/12 · enviada hoje');
    expect(de('2026-12-22T12:00:00Z', '2026-12-23')).toBe('Prevista para 21/12 · enviada ontem');
    expect(de('2026-12-22T12:00:00Z', '2026-12-25')).toBe('Prevista para 21/12 · enviada há 3 dias');
    // 01:30 UTC do dia 21 ainda é 20 em Brasília.
    expect(de('2026-11-21T01:30:00Z', '2026-12-10', '2026-11-20')).toBe('Prevista para 20/11 · enviada em 20/11');
    expect(de('2025-11-20T12:00:00Z', '2026-12-10', null)).toBe('Enviada em 20/11/2025');
    expect(de(null, '2026-12-10')).not.toContain('nviada em');
  });
});

describe('versaoMudouDepoisDoEnvio', () => {
  const versao = { planoId: 'p1', numero: 1 } as never;
  const envio = '2026-12-22T12:00:00Z';
  it('avisa quando a de agora é outro número, outro plano ou a primeira publicada', () => {
    expect(versaoMudouDepoisDoEnvio(envio, { versao, atual: { planoId: 'p1', numero: 2 } })).toEqual({ planoId: 'p1', numero: 2 });
    expect(versaoMudouDepoisDoEnvio(envio, { versao, atual: { planoId: 'p2', numero: 1 } })).toEqual({ planoId: 'p2', numero: 1 });
    expect(versaoMudouDepoisDoEnvio(envio, { versao: null, atual: { planoId: 'p2', numero: 1 } })).not.toBeNull();
  });
  it('não avisa: a mesma versão, sem envio, sem o campo ou nada publicado agora', () => {
    expect(versaoMudouDepoisDoEnvio(envio, { versao, atual: { planoId: 'p1', numero: 1 } })).toBeNull();
    expect(versaoMudouDepoisDoEnvio(null, { versao, atual: { planoId: 'p1', numero: 2 } })).toBeNull();
    expect(versaoMudouDepoisDoEnvio(envio, { versao })).toBeNull();
    expect(versaoMudouDepoisDoEnvio(envio, { versao, atual: null })).toBeNull();
    expect(versaoMudouDepoisDoEnvio(envio, undefined)).toBeNull();
  });
});

describe('colunasDoPrescrito', () => {
  it('1 no celular, 2, 3 e 4 conforme a largura; nunca mais colunas que cartões', () => {
    expect([326, 558, 835, 1159, 1990, 2540].map((l) => colunasDoPrescrito(l, 7))).toEqual([1, 2, 2, 3, 3, 4]);
    expect(colunasDoPrescrito(2540, 3)).toBe(3);
    expect(colunasDoPrescrito(2540, 0)).toBe(1);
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
      'Aquec. 1× 10–15',
      'FS 3× 3–5 · 50/70/85–90%',
      'WS 2× 6–8 · 1 RIR',
      'Back off 1× 6–8 · 85%',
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
      'Aquecimento 1× 10–15',
      'FS 3× 3–5 · 50/70/85–90%',
      'WS 2× 6–8 · 1 RIR',
      'Back off 1× 6–8 · 85%',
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
    expect(rest.texto).toMatch(/^WS 1× 8 · Rest pause/);
    expect(cluster.texto).toMatch(/^WS 1× 9 \(3×3\) · Cluster/);
    expect(amrap.texto).toBe('Back off 1× AMRAP');
    // A observação do treinador fica como ele escreveu (sem travessão).
    expect(fixa.texto).toBe('Série 1× 10–12 · 12 kg · RPE 8 · faça 3 a 4 pausas');
    expect(fixa.cor).toBeNull();
    expect(cardio).toMatchObject({ texto: '1× 50 min', cor: null });
  });

  it('tipo da metodologia do plano, abreviado como no editor', () => {
    const cfg = { tipos: [{ codigo: 'W', nome: 'Aquecimento específico', papel: 'AQUECIMENTO', repeticoes: { min: 1, max: 1 }, cargaPadrao: null, esforcoPadrao: null, regraPercentuais: null, explicacao: '' }], tecnicas: [] };
    const [s] = selosDasSeries([serie('a', 'W', 12, 12)], cfg as never, true);
    expect(s).toMatchObject({ texto: 'Aquec. 1× 12', dica: '1x12 - Aquecimento específico', cor: 'CIANO' });
  });

  it('"Feeder set" e "Working set": "Feeder" e "Working" no PC (22/12), FS e WS no celular, com o nome inteiro na dica', () => {
    const tipo = (codigo: string, nome: string, papel: string) => ({ codigo, nome, papel, repeticoes: { min: 1, max: 1 }, cargaPadrao: null, esforcoPadrao: null, regraPercentuais: null, explicacao: '' });
    const cfg = { tipos: [tipo('FEEDER', 'Feeder set', 'PREPARACAO'), tipo('WORKING', 'Working set', 'TRABALHO')], tecnicas: [] };
    const series = [serie('f', 'FEEDER', 3, 5, { carga: pct(85, 90) }), serie('w', 'WORKING', 8, 12, { esforco: { rir: 0, rpe: null } })];
    const [pc, working] = selosDasSeries(series, cfg as never, false);
    const [celular] = selosDasSeries(series, cfg as never, true);
    expect(pc.texto).toBe('Feeder 1× 3–5 · 85–90%');
    expect(working.texto).toBe('Working 1× 8–12 · falha');
    expect(working.dica).toContain('até a falha');
    expect(celular.texto).toBe('FS 1× 3–5 · 85–90%');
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
    const { dias: [seg] } = treinoDoPrescrito(treino, true);
    expect(seg).toMatchObject({ titulo: 'Segunda · Inferiores', atalho: 'Seg', totais: '2 exercícios · 3 séries' });
    expect(seg.exercicios.map((e) => e.nome)).toEqual(['Agachamento livre', 'Exercício']);
    expect(seg.exercicios[0].selos.map((s) => s.texto)).toEqual(['Aquec. 1× 10–15', 'WS 2× 6–8']);
  });

  it('folgas fora dos cartões, juntas por nome: descanso, ou descanso ativo só com cardio; com musculação é sessão', () => {
    const { dias, folgas } = treinoDoPrescrito(treino, true);
    expect(dias.map((d) => d.titulo)).toEqual(['Segunda · Inferiores', 'Quarta · Mobilidade']);
    expect(folgas).toEqual(['Off: sábado · Cardio 1× 50 min', 'Descanso: domingo']);
  });

  it('folgas iguais viram uma linha com os dias, também com o dia só no nome', () => {
    const comOff = { ...treino, sessoes: [
      sessao('a', 5, 'Sexta - Off ativo', 'DESCANSO_ATIVO', []), sessao('b', null, 'Domingo - Off ativo', 'DESCANSO_ATIVO', []), sessao('c', null, 'Off', 'DESCANSO', [])] };
    expect(treinoDoPrescrito(comOff, false)).toEqual({ dias: [], folgas: ['Off ativo: sexta e domingo', 'Off'] });
  });

  it.each([3, 5, 7])('%i sessões de treino e dois Off: a contagem da aba não conta os Off', (n) => {
    const sessoes = [...Array.from({ length: n }, (_, i) => sessao(`t${i}`, null, `Treino ${i + 1}`, 'TREINO', [])), sessao('o1', 5, 'Off', 'DESCANSO', []), sessao('o2', 7, 'Off', 'DESCANSO', [])];
    expect(contagemDaAba('treino', { ...treino, sessoes })).toEqual({ numero: n, vazia: false });
    expect(treinoDoPrescrito({ ...treino, sessoes }, false).dias).toHaveLength(n);
  });

  it('sem dia fixo, o nome vira título e atalho (o dia do começo do nome, curto); a contagem conta as sessões', () => {
    const semDia = { ...treino, sessoes: [sessao('a', null, 'Treino A', 'TREINO', []), sessao('b', null, '', 'TREINO', []), sessao('c', null, 'Quinta - Inferiores', 'TREINO', [])] };
    expect(treinoDoPrescrito(semDia, true).dias.map((d) => [d.titulo, d.atalho])).toEqual([['Treino A', 'Treino A'], ['Sessão 2', 'Sessão 2'], ['Quinta - Inferiores', 'Qui']]);
    expect(contagemDaAba('treino', semDia)).toEqual({ numero: 3, vazia: false });
    expect(contagemDaAba('treino', treino)).toEqual({ numero: 2, vazia: false });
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
      { uid: 'o1', rotulo: 'A', itens: [{ ...item('i1', 'Arroz branco', 100), substitutos: [{ ...item('b1', 'Batata', 120) } as never] } as ItemDieta, item('i2', 'Salada', null, null)] },
      { uid: 'o2', rotulo: 'B', itens: [item('i3', 'Macarrão', 80)] }] }],
    suplementacao: [
      { uid: 's1', nome: 'Creatina', dose: '5g', horario: 'Primeira refeição', observacao: 'Todo dia', link: null },
      { uid: 's2', nome: 'Ômega 3', dose: '', horario: '', observacao: '', link: null },
      { uid: 's3', nome: 'Vitamina D', dose: '10.000ui (2 caps)', horario: 'primeira refeição ', observacao: '', link: null },
      { uid: 's4', nome: ' ', dose: '', horario: '', observacao: '', link: null }],
    ergogenicos: [{ uid: 'g1', nome: 'Item fictício', principioAtivo: '', concentracao: '100mcg', dose: '1', horario: 'manhã', observacao: 'Com água', prescricao: 'Uso fictício' },
      { uid: 'g2', nome: '', principioAtivo: '', concentracao: '', dose: '', horario: '', observacao: '', prescricao: '' }],
  });

  it('refeições com todas as opções, quantidade ausente nula, substitutos e os valores de cada opção', () => {
    const [secao] = dietaDoPrescrito(dieta);
    expect(secao.rotulo).toBeNull();
    const [almoco] = secao.refeicoes;
    expect(almoco).toMatchObject({ nome: 'Almoço', horario: '12:00', atalho: 'R1' });
    expect(almoco.opcoes.map((o) => [o.rotulo, o.itens.map((i) => [i.nome, i.detalhe])])).toEqual([
      ['A', [['Arroz branco', '100 g'], ['Salada', null]]], ['B', [['Macarrão', '80 g']]]]);
    expect(almoco.opcoes[0].itens[0].substitutos).toEqual(['Batata · 120 g']);
    expect(almoco.opcoes.map((o) => o.totais)).toEqual(dieta.refeicoes[0].opcoes.map((o) => somar(o.itens)));
    // O total do dia é o do editor: a primeira opção de cada refeição.
    expect(totalDoDia(secao.paraOTotal)).toEqual(totalDoDia(dieta.refeicoes));
  });

  it('variações viram seções com o rótulo e os dias, cada uma com o total dela, e a aba conta variações', () => {
    const comVariacoes = { ...dieta, refeicoes: [], variacoes: [
      { uid: 'v1', rotulo: 'Dia de treino', dias: [1, 3, 5], refeicoes: dieta.refeicoes },
      { uid: 'v2', rotulo: ' ', dias: [2, 4], refeicoes: [...dieta.refeicoes, ...dieta.refeicoes] }] };
    const secoes = dietaDoPrescrito(comVariacoes);
    expect(secoes.map((s) => s.rotulo)).toEqual(['Dia de treino · Seg, Qua e Sex', 'Variação 2 · Ter e Qui']);
    // 100 do arroz e 17 da salada (kcal ausente sai dos macros, `normalizarDieta`), só da opção A.
    expect(secoes.map((s) => totalDoDia(s.paraOTotal).kcal)).toEqual([117, 234]);
    expect(contagemDaAba('dieta', comVariacoes)).toEqual({ numero: 2, vazia: false });
    expect(contagemDaAba('dieta', dieta)).toEqual({ numero: 1, vazia: false });
  });

  it('suplementos agrupados pelo momento, na ordem, sem horário por último', () => {
    expect(suplementosDoPrescrito(dieta)).toEqual([
      { chave: 'primeira refeição', momento: 'Primeira refeição', itens: [
        { chave: 's1', nome: 'Creatina', detalhe: '5 g', observacao: 'Todo dia' }, { chave: 's3', nome: 'Vitamina D', detalhe: '10.000 UI (2 cápsulas)', observacao: null }] },
      { chave: '-', momento: SEM_MOMENTO, itens: [{ chave: 's2', nome: 'Ômega 3', detalhe: null, observacao: null }] },
    ]);
    expect(contagemDaAba('suplementos', dieta)).toEqual({ numero: 3, vazia: false });
  });

  it('medicação só com o que foi escrito; o horário vira o grupo', () => {
    expect(medicacaoDoPrescrito(dieta)).toEqual([{ chave: 'manhã', momento: 'manhã', itens: [{ chave: 'g1', nome: 'Item fictício', detalhe: '100 mcg · 1', observacao: 'Uso fictício · Com água' }] }]);
    expect(medicacaoDoPrescrito({ ...dieta, ergogenicos: null })).toEqual([]);
    expect(contagemDaAba('medicacao', { ...dieta, ergogenicos: null })).toEqual({ numero: 0, vazia: true });
  });

  it('contagem: buscando não tem número; nada publicado fica apagada', () => {
    expect(contagemDaAba('dieta', undefined)).toBeNull();
    expect(contagemDaAba('dieta', null)).toEqual({ numero: null, vazia: true });
  });
});

describe('mobilidadeDoPrescrito', () => {
  const m = { orientacoes: null, secoes: [
    { uid: 'q', titulo: 'Quadril', itens: [{ uid: '1', nome: 'Alongamento fictício', prescricao: '2x30 s', videoUrl: null, observacao: 'Sem dor' }, { uid: '2', nome: 'Giro', prescricao: null, videoUrl: null, observacao: null }] },
    { uid: 't', titulo: null, itens: [{ uid: '3', nome: 'Rotação', prescricao: null, videoUrl: null, observacao: null }] }] };
  it('um cartão por seção, com a prescrição e a observação de cada item', () => {
    const [quadril, sem] = mobilidadeDoPrescrito(m);
    expect(quadril).toMatchObject({ titulo: 'Quadril', totais: '2 itens' });
    expect(quadril.exercicios.map((e) => [e.nome, e.textos])).toEqual([['Alongamento fictício', ['2x30 s', 'Sem dor']], ['Giro', []]]);
    expect(sem).toMatchObject({ titulo: 'Seção 2', totais: '1 item' });
    expect(contagemDaAba('mobilidade', m)).toEqual({ numero: 2, vazia: false });
  });
  it('plano vazio: nenhum cartão', () => {
    expect(mobilidadeDoPrescrito({ orientacoes: 'x', secoes: [] })).toEqual([]);
    expect(contagemDaAba('mobilidade', { secoes: [] })).toEqual({ numero: 0, vazia: true });
  });
});
