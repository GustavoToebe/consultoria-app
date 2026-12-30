import type { DiaDeTreino, EtapaRegistrada, SerieFeita, Sessao } from '../api/tipos';
import { textoCarga, textoReps } from '../pdf/pdfCargas';
import { dataCurta, diaDaSemanaIso } from './formatos';
import { cargasPorDivisao, filtrarPorSessoes, intervaloDeRegistros, opcoesDeProgresso, partesDaDivisao, periodoMisturaVersoes, TEXTO_PERIODO_MISTURA_VERSOES, TEXTO_SEM_PROGRESSO_NO_PERIODO, textoDoHistoricoVazio, totalDeRegistros, ultimoRegistroDaDivisao, versoesDoPlanoNoPeriodo } from './relatorio';
import { marcasDoEixo } from './grafico';
import { datasDaSessao, nomeComDia, podeRegistrarEm } from './semana';

const serie = (extra: Partial<SerieFeita>): SerieFeita => ({
  id: Math.random().toString(36),
  serieUid: 's',
  tipo: 'WS',
  trabalho: true,
  carga: 30,
  unidade: 'kg',
  repeticoes: 6,
  concluida: true,
  observacao: null,
  ...extra,
});

const dia = (data: string, sessao: string, sessaoUid: string, exercicios: DiaDeTreino['sessoes'][0]['exercicios']): DiaDeTreino => ({
  data,
  sessoes: [{ sessaoUid, sessao, planoVersaoId: 'v', exercicios }],
});

const sessao = (uid: string, nome: string, diaSemana: number | null): Sessao => ({
  uid,
  nome,
  diaSemana,
  tipo: 'TREINO',
  frequenciaSemanal: null,
  observacao: null,
  cardio: null,
  exercicios: [],
  grupos: [],
});

describe('datas da semana', () => {
  it('dia da semana de uma data ISO (07/10/2026 é quarta)', () => {
    expect(diaDaSemanaIso('2026-10-07')).toBe(3);
    expect(diaDaSemanaIso('2026-10-11')).toBe(7);
    expect(dataCurta('2026-10-07')).toBe('07/10');
  });

  it('datas da sessão dentro do período do plano', () => {
    const quarta = sessao('q', 'Pernas', 3);
    expect(datasDaSessao(quarta, '2026-10-05', '2026-10-20', '2026-10-07')).toEqual(['2026-10-07', '2026-10-14']);
    expect(datasDaSessao(sessao('s', 'Costas', 1), '2026-10-05', '2026-10-20', '2026-10-07')).toEqual([
      '2026-10-05',
      '2026-10-12',
      '2026-10-19',
    ]);
  });

  it('sessão sem dia fixo não tem datas; período longo vira janela em volta de hoje', () => {
    expect(datasDaSessao(sessao('a', 'Acessórios', null), '2026-10-05', '2026-10-20', '2026-10-07')).toEqual([]);
    const datas = datasDaSessao(sessao('s', 'Costas', 1), '2026-01-05', '2026-12-28', '2026-10-07', 6);
    expect(datas).toHaveLength(6);
    expect(datas).toContain('2026-10-05');
    expect(datas).toContain('2026-10-12');
  });

  it('registra hoje e no passado (até 60 dias), nunca no futuro', () => {
    expect(podeRegistrarEm('2026-10-07', '2026-10-07')).toBe(true);
    expect(podeRegistrarEm('2026-10-05', '2026-10-07')).toBe(true);
    expect(podeRegistrarEm('2026-10-08', '2026-10-07')).toBe(false);
    expect(podeRegistrarEm('2026-12-07', '2026-10-07')).toBe(false);
    expect(podeRegistrarEm('2026-07-01', '2026-10-07')).toBe(false);
  });
});

describe('cargas por divisão', () => {
  const dias: DiaDeTreino[] = [
    dia('2026-10-07', 'Pernas', 'p', [
      {
        exercicioUid: 'e1',
        exercicioId: 'mesa',
        nome: 'Mesa flexora',
        series: [serie({ tipo: 'FS', trabalho: false, carga: 45 }), serie({ carga: 90, observacao: 'Falhei na última' })],
      },
    ]),
    dia('2026-10-05', 'Costas', 'c', [
      { exercicioUid: 'e2', exercicioId: 'remada', nome: 'Remada baixa', series: [serie({ carga: 75 })] },
    ]),
    dia('2026-10-12', 'Costas', 'c', [
      { exercicioUid: 'e2', exercicioId: 'remada', nome: 'Remada baixa', series: [serie({ carga: 77.5, repeticoes: 5 })] },
      { exercicioUid: 'e3', exercicioId: null, nome: 'Prancha', series: [serie({ trabalho: false, carga: null, unidade: 'nenhuma', repeticoes: null })] },
      { exercicioUid: 'e4', exercicioId: 'x', nome: 'Não feito', series: [serie({ concluida: false })] },
    ]),
  ];

  it('agrupa por divisão na ordem da semana, com a carga de trabalho de cada dia', () => {
    const r = cargasPorDivisao(dias);
    expect(r.map((d) => d.nome)).toEqual(['Costas', 'Pernas']);
    expect(r[0].exercicios.map((e) => e.nome)).toEqual(['Remada baixa', 'Prancha']);
    expect(r[0].exercicios[0].linhas.map((l) => [l.data, l.carga, l.repeticoes])).toEqual([
      ['2026-10-05', 75, 6],
      ['2026-10-12', 77.5, 5],
    ]);
    expect(r[1].exercicios[0].linhas[0]).toMatchObject({ carga: 90, series: 2, observacoes: ['Falhei na última'] });
    expect(totalDeRegistros(r)).toBe(4);
  });

  it('sem série de trabalho a carga fica vazia (nunca presumida)', () => {
    const prancha = cargasPorDivisao(dias)[0].exercicios[1].linhas[0];
    expect(prancha).toMatchObject({ carga: null, repeticoes: null, semCarga: true, series: 1 });
  });

  it('com o plano, a divisão leva o dia ("Quarta - Pernas")', () => {
    const plano = new Map([['p', sessao('p', 'Pernas', 3)], ['c', sessao('c', 'Costas', 1)]]);
    expect(cargasPorDivisao(dias, plano).map((d) => d.nome)).toEqual(['Segunda - Costas', 'Quarta - Pernas']);
  });
});

describe('cargas por divisão com séries por etapa', () => {
  const etapa = (posicao: number, repeticoes: number | null, carga: number | null): EtapaRegistrada => ({ posicao, repeticoes, carga, situacao: 'FEITA' });
  const naoFeita = (posicao: number): EtapaRegistrada => ({ posicao, repeticoes: null, carga: null, situacao: 'NAO_REALIZADA' });
  const linhaDe = (...series: SerieFeita[]) =>
    cargasPorDivisao([dia('2026-10-07', 'Costas', 'c', [{ exercicioUid: 'e', exercicioId: 'remada', nome: 'Remada', series }])])[0].exercicios[0].linhas[0];

  it('carga comum: a carga, os blocos com o total do servidor e o volume do histórico', () => {
    const l = linhaDe(serie({ tipo: 'Cluster', carga: 40, repeticoes: 14, etapas: [etapa(1, 4, 40), etapa(2, 4, 40), etapa(3, 4, 40), etapa(4, 2, 40)] }));
    expect(l).toMatchObject({ carga: 40, cargaVariavel: false, etapas: '4+4+4+2 = 14', repeticoes: 14, series: 1, volume: { valor: 560, completo: true } });
  });

  it('carga variável: sem carga única (nunca a maior nem a última) e com os blocos', () => {
    const l = linhaDe(serie({ carga: null, repeticoes: 8, etapas: [etapa(1, 4, 40), etapa(2, 4, 42.5)] }));
    expect(l).toMatchObject({ carga: null, cargaVariavel: true, etapas: '4+4 = 8', repeticoes: 8, volume: { valor: 330, completo: true } });
  });

  it('parcial: a execução incompleta entra, sem total e escrita como parcial', () => {
    const l = linhaDe(serie({ carga: 40, repeticoes: null, concluida: false, etapas: [etapa(1, 4, 40), etapa(2, 4, 40)] }));
    expect(l).toMatchObject({ carga: 40, cargaVariavel: false, etapas: '4+4 (parcial)', repeticoes: null, series: 1 });
  });

  it('etapa feita sem carga: a carga fica "—" (não é variável) e os blocos aparecem', () => {
    const l = linhaDe(serie({ carga: null, repeticoes: 8, etapas: [etapa(1, 4, null), etapa(2, 4, null)] }));
    expect(l).toMatchObject({ carga: null, cargaVariavel: false, etapas: '4+4 = 8', semCarga: false });
  });

  it('etapa não feita fica na nota e fora da soma', () => {
    const l = linhaDe(serie({ carga: 40, repeticoes: 6, etapas: [etapa(1, 6, 40), naoFeita(2)] }));
    expect(l).toMatchObject({ carga: 40, etapas: '6 (1 etapa não feita)' });
  });

  it('série com todas as etapas "não feita" não conta como registrada', () => {
    const dias = [dia('2026-10-07', 'Costas', 'c', [{ exercicioUid: 'e', exercicioId: 'r', nome: 'Remada', series: [serie({ carga: null, repeticoes: null, concluida: true, etapas: [naoFeita(1), naoFeita(2)] })] }])];
    expect(cargasPorDivisao(dias)).toEqual([]);
  });

  it('a série de carga única do dia vale mais que a variável', () => {
    const l = linhaDe(serie({ carga: 75, repeticoes: 6 }), serie({ carga: null, repeticoes: 8, etapas: [etapa(1, 4, 40), etapa(2, 4, 42.5)] }));
    expect(l).toMatchObject({ carga: 75, repeticoes: 6, etapas: null, cargaVariavel: false, series: 2 });
  });

  it('exercício sem carga (barra fixa) com Rest-pause: em carga de trabalho mostra os blocos; em outro modo, não', () => {
    const rp = [etapa(1, 4, null), etapa(2, 4, null), etapa(3, 4, null), etapa(4, 2, null)];
    const deTrabalho = linhaDe(serie({ tipo: 'Rest-pause', unidade: 'nenhuma', carga: null, repeticoes: 14, etapas: rp }));
    expect(deTrabalho).toMatchObject({ carga: null, cargaVariavel: false, semCarga: true, etapas: '4+4+4+2 = 14', repeticoes: 14, volume: null });
    expect(textoCarga(deTrabalho)).toBe('Sem carga');
    const deOutroModo = linhaDe(serie({ trabalho: false, tipo: 'Rest-pause', unidade: 'nenhuma', carga: null, repeticoes: 14, etapas: rp }));
    expect(deOutroModo).toMatchObject({ carga: null, cargaVariavel: false, semCarga: true, etapas: null, repeticoes: null, volume: null });
    expect(textoCarga(deOutroModo)).toBe('Sem carga');
  });

  it('série sem etapas e registro antigo seguem como antes, com o volume do exercício', () => {
    const l = linhaDe(serie({ carga: 75, repeticoes: 6 }));
    expect(l).toMatchObject({ carga: 75, repeticoes: 6, etapas: null, cargaVariavel: false, volume: { valor: 450, completo: true } });
    expect(linhaDe(serie({ trabalho: false, carga: null, unidade: 'nenhuma', repeticoes: null }))).toMatchObject({ etapas: null, volume: null, semCarga: true });
  });
});

describe('cargas por divisão: o volume do exercício tira aquecimento e feeder (reunião de 08/12)', () => {
  const linhaDe = (...series: SerieFeita[]) =>
    cargasPorDivisao([dia('2026-10-07', 'Costas', 'c', [{ exercicioUid: 'e', exercicioId: 'remada', nome: 'Remada', series }])])[0].exercicios[0].linhas[0];
  const aquecimento = serie({ tipo: 'WARM_UP', papel: 'AQUECIMENTO', trabalho: false, carga: 20, repeticoes: 12 });
  const feeder = serie({ tipo: 'FEEDER', papel: 'PREPARACAO', trabalho: false, carga: 40, repeticoes: 6 });
  const trabalho = serie({ tipo: 'WORKING', papel: 'TRABALHO', trabalho: true, carga: 60, repeticoes: 8 });

  it('só as séries de trabalho entram no volume da linha; a contagem de séries da linha segue a de sempre', () => {
    const l = linhaDe(aquecimento, feeder, trabalho);
    expect(l.volume).toEqual({ valor: 480, completo: true });
    expect(l.series).toBe(3);
  });

  it('só aquecimento e feeder feitos: linha sem volume (nunca zero)', () => {
    expect(linhaDe(aquecimento, feeder).volume).toBeNull();
  });

  it('registro de cache antigo, sem papel: a série conta (o histórico não inventa papel)', () => {
    const semPapel = (s: SerieFeita): SerieFeita => { const { papel: _papel, ...resto } = s; return resto; };
    expect(linhaDe(semPapel(aquecimento), semPapel(trabalho)).volume).toEqual({ valor: 240 + 480, completo: true });
  });
});

describe('tabela "Por divisão": "Feito, sem carga" é a única exceção ao "—" (D4)', () => {
  const linhaDe = (...series: SerieFeita[]) =>
    cargasPorDivisao([dia('2026-10-07', 'Costas', 'c', [{ exercicioUid: 'e', exercicioId: 'remada', nome: 'Remada', series }])])[0].exercicios[0].linhas[0];

  it('WS feita sem carga e sem repetições: carga "Feito, sem carga" e repetições "—"', () => {
    const l = linhaDe(serie({ carga: null, repeticoes: null }));
    expect(l).toMatchObject({ carga: null, repeticoes: null, feitoSemCarga: true, semCarga: false });
    expect(textoCarga(l)).toBe('Feito, sem carga');
    expect(textoReps(l)).toBe('—');
  });

  it('WS feita sem carga mas com repetições: as repetições aparecem junto', () => {
    const l = linhaDe(serie({ carga: null, repeticoes: 7 }));
    expect(textoCarga(l)).toBe('Feito, sem carga');
    expect(textoReps(l)).toBe('7 reps');
  });

  it('com carga e sem repetições: a carga e "—" nas repetições (nada de "sem repetições" na tabela)', () => {
    const l = linhaDe(serie({ carga: 60, repeticoes: null }));
    expect(l.feitoSemCarga).toBe(false);
    expect(textoCarga(l)).toBe('60 kg');
    expect(textoReps(l)).toBe('—');
  });

  it('outra série do dia com carga vale mais; só aquecimento feito sem carga não vira "Feito, sem carga"', () => {
    expect(linhaDe(serie({ carga: null, repeticoes: null }), serie({ carga: 60, repeticoes: 6 }))).toMatchObject({ carga: 60, repeticoes: 6, feitoSemCarga: false });
    const soAquecimento = linhaDe(serie({ trabalho: false, carga: null, repeticoes: null }));
    expect(soAquecimento.feitoSemCarga).toBe(false);
    expect(textoCarga(soAquecimento)).toBe('—');
    expect(textoReps(soAquecimento)).toBe('—');
  });

  it('série NÃO marcada sem carga nunca vira "Feito, sem carga": o exercício nem entra na tabela (ausência é "—")', () => {
    const dias = [dia('2026-10-07', 'Costas', 'c', [{ exercicioUid: 'e', exercicioId: 'remada', nome: 'Remada', series: [serie({ carga: null, repeticoes: null, concluida: false })] }])];
    expect(cargasPorDivisao(dias)).toEqual([]);
    // Marcada e não marcada no mesmo exercício: só a marcada dá a linha.
    expect(linhaDe(serie({ carga: null, repeticoes: null, concluida: false }), serie({ carga: null, repeticoes: null }))).toMatchObject({ feitoSemCarga: true });
  });

  it('exercício sem carga (barra fixa) segue "Sem carga"', () => {
    const l = linhaDe(serie({ unidade: 'nenhuma', carga: null, repeticoes: 10 }));
    expect(l.feitoSemCarga).toBe(false);
    expect(textoCarga(l)).toBe('Sem carga');
  });
});

describe('nome com o dia', () => {
  it('não repete o dia quando o nome já começa com ele', () => {
    expect(nomeComDia(sessao('a', 'Quarta - Pernas', 3))).toBe('Quarta - Pernas');
    expect(nomeComDia(sessao('a', 'Terca - Peito', 2))).toBe('Terca - Peito');
    expect(nomeComDia(sessao('a', 'Pernas', 3))).toBe('Quarta · Pernas');
    expect(nomeComDia(sessao('a', 'Acessórios', null))).toBe('Acessórios');
  });
});

describe('filtro por plano e eixo do gráfico', () => {
  const dia = (data: string, ...uids: string[]): DiaDeTreino => ({
    data,
    sessoes: uids.map((u) => ({ sessaoUid: u, sessao: u, planoVersaoId: 'v', exercicios: [] })),
  });
  it('mantém só as sessões do plano e descarta dias vazios', () => {
    const dias = [dia('2026-10-01', 'a', 'b'), dia('2026-10-02', 'b')];
    const r = filtrarPorSessoes(dias, new Set(['a']));
    expect(r).toHaveLength(1);
    expect(r[0].sessoes.map((x) => x.sessaoUid)).toEqual(['a']);
    expect(filtrarPorSessoes(dias, null)).toBe(dias);
  });
  it('marcas do eixo ficam dentro da faixa', () => {
    const m = marcasDoEixo(80.2, 82.6);
    expect(m.length).toBeGreaterThan(1);
    expect(Math.min(...m)).toBeGreaterThanOrEqual(80.2);
    expect(Math.max(...m)).toBeLessThanOrEqual(82.6);
  });
});

describe('intervalo dos registros', () => {
  it('na ficha usa os últimos N dias; dentro da pasta, exatamente o período da pasta', () => {
    expect(intervaloDeRegistros('2026-10-09', 14)).toEqual({ de: '2026-09-26', ate: '2026-10-09' });
    expect(intervaloDeRegistros('2026-10-09', 14, { inicio: '2026-10-05', fim: '2026-10-12' })).toEqual({ de: '2026-10-05', ate: '2026-10-12' });
  });
});

describe('progresso: grupo muscular e exercício', () => {
  const serie = (trabalho: boolean) => ({ trabalho } as unknown as SerieFeita);
  const ex = (id: string, nome: string, grupoMuscular: string | null, trabalho = true) =>
    ({ exercicioUid: id, exercicioId: id, nome, grupoMuscular, series: [serie(trabalho)] });
  const dias = [{ data: '2026-10-01', sessoes: [{ sessaoUid: 's', sessao: 'S', planoVersaoId: 'v', exercicios: [
    ex('e1', 'Remada', 'Costas'), ex('e2', 'Puxada', 'Costas'), ex('e3', 'Supino', 'Peito'),
    ex('e4', 'Prancha', null), ex('e5', 'Só aquecimento', 'Peito', false)] }] }] as unknown as DiaDeTreino[];
  it('lista os grupos (em ordem) e os exercícios com série de trabalho', () => {
    const o = opcoesDeProgresso(dias, null);
    expect(o.grupos).toEqual(['Costas', 'Peito', 'Sem grupo']);
    expect(o.exercicios.map(e => e.valor)).toEqual(['e1', 'e2', 'e3', 'e4']);
  });
  it('escolher um grupo mostra só os exercícios dele', () => {
    expect(opcoesDeProgresso(dias, 'Costas').exercicios.map(e => e.rotulo)).toEqual(['Remada', 'Puxada']);
    expect(opcoesDeProgresso(dias, 'Sem grupo').exercicios.map(e => e.rotulo)).toEqual(['Prancha']);
  });
});

describe('faixa da divisão', () => {
  it('separa o dia do nome sem mudar o texto do treinador', () => {
    expect(partesDaDivisao('Terça - Peito+Ombros')).toEqual({ dia: 'Terça', titulo: 'Peito+Ombros' });
    expect(partesDaDivisao('TERCA · Peito')).toEqual({ dia: 'Terça', titulo: 'Peito' });
    expect(partesDaDivisao('Segunda-feira: Costas')).toEqual({ dia: 'Segunda', titulo: 'Costas' });
    expect(partesDaDivisao('Treino A')).toEqual({ dia: null, titulo: 'Treino A' });
    expect(partesDaDivisao('Sábado')).toEqual({ dia: null, titulo: 'Sábado' });
  });

  it('último registro é a data mais recente entre os exercícios', () => {
    const linha = (data: string) => ({ data, carga: null, repeticoes: null, etapas: null, cargaVariavel: false, volume: null, semCarga: false, series: 1, observacoes: [] });
    const d = { chave: 'a', nome: 'A', exercicios: [
      { chave: 'x', nome: 'X', linhas: [linha('2026-10-01'), linha('2026-10-07')] },
      { chave: 'y', nome: 'Y', linhas: [linha('2026-10-05')] },
    ] } as unknown as Parameters<typeof ultimoRegistroDaDivisao>[0];
    expect(ultimoRegistroDaDivisao(d)).toBe('2026-10-07');
    expect(ultimoRegistroDaDivisao({ chave: 'b', nome: 'B', exercicios: [] })).toBeNull();
  });
});

describe('histórico: versões do plano e estado vazio (B6)', () => {
  const diaDaVersao = (data: string, versao: string, comSerie = true): DiaDeTreino => ({
    data,
    sessoes: [{ sessaoUid: 's', sessao: 'A', planoVersaoId: versao, exercicios: [{ exercicioUid: 'e', exercicioId: null, nome: 'Remada', series: comSerie ? [serie({})] : [] }] }],
  });

  it('uma versão só, ou nenhum registro: não mistura', () => {
    expect(versoesDoPlanoNoPeriodo([])).toBe(0);
    expect(periodoMisturaVersoes([])).toBe(false);
    const umaVersao = [diaDaVersao('2026-10-01', 'v1'), diaDaVersao('2026-10-08', 'v1')];
    expect(versoesDoPlanoNoPeriodo(umaVersao)).toBe(1);
    expect(periodoMisturaVersoes(umaVersao)).toBe(false);
  });

  it('duas versões no período: mistura (também no mesmo dia, em sessões diferentes)', () => {
    expect(periodoMisturaVersoes([diaDaVersao('2026-10-01', 'v1'), diaDaVersao('2026-10-15', 'v2')])).toBe(true);
    const mesmoDia: DiaDeTreino = { data: '2026-10-20', sessoes: [diaDaVersao('2026-10-20', 'v1').sessoes[0], diaDaVersao('2026-10-20', 'v2').sessoes[0]] };
    expect(versoesDoPlanoNoPeriodo([mesmoDia])).toBe(2);
  });

  it('sessão sem série registrada não conta como versão executada', () => {
    expect(periodoMisturaVersoes([diaDaVersao('2026-10-01', 'v1'), diaDaVersao('2026-10-15', 'v2', false)])).toBe(false);
  });

  it('estado vazio: sem registros diz que o período está vazio; com registros e gráficos desligados diz onde ligar; ligados, nada', () => {
    expect(textoDoHistoricoVazio({ temRegistros: false, graficosLigados: true })).toBe('Nenhum registro neste período.');
    expect(textoDoHistoricoVazio({ temRegistros: false, graficosLigados: false })).toBe('Nenhum registro neste período.');
    expect(textoDoHistoricoVazio({ temRegistros: true, graficosLigados: false })).toBe('Os gráficos estão desligados em Perfil › Preferências.');
    expect(textoDoHistoricoVazio({ temRegistros: true, graficosLigados: true })).toBeNull();
  });

  it('N4: com registro mas sem série completa, o texto diz o motivo; sem registro, continua "Nenhum registro"', () => {
    expect(textoDoHistoricoVazio({ temRegistros: true, graficosLigados: true, semProgresso: true })).toBe('Nenhuma série completa, com carga e repetições, neste período.');
    expect(textoDoHistoricoVazio({ temRegistros: false, graficosLigados: true, semProgresso: true })).toBe('Nenhum registro neste período.');
    expect(TEXTO_SEM_PROGRESSO_NO_PERIODO).toContain('Nenhuma série completa');
  });

  it('o caminho para ligar os gráficos depende do papel: aluno na Conta, treinador no Perfil', () => {
    expect(textoDoHistoricoVazio({ temRegistros: true, graficosLigados: false, papel: 'ALUNO' })).toBe('Os gráficos estão desligados em Conta › Aparência e preferências.');
    expect(textoDoHistoricoVazio({ temRegistros: true, graficosLigados: false, papel: 'TREINADOR' })).toBe('Os gráficos estão desligados em Perfil › Preferências.');
    expect(textoDoHistoricoVazio({ temRegistros: false, graficosLigados: false, papel: 'ALUNO' })).toBe('Nenhum registro neste período.');
    expect(textoDoHistoricoVazio({ temRegistros: true, graficosLigados: true, papel: 'ALUNO' })).toBeNull();
    expect(TEXTO_PERIODO_MISTURA_VERSOES).toBe('Este período tem registros de mais de uma versão do plano; as divisões podem ter mudado.');
  });
});

describe('cargas por divisão: o aparelho do dia', () => {
  it('a linha leva as séries só quando alguma guardou a montagem', () => {
    const linha = (...series: SerieFeita[]) =>
      cargasPorDivisao([dia('2026-10-07', 'Peito', 'p', [{ exercicioUid: 'e', exercicioId: 'supino', nome: 'Supino', series }])])[0].exercicios[0].linhas[0];
    const montada = serie({ montagem: { aparelhoId: 'a', apelido: 'Máquina 1', ajustes: [], esquerdo: [], direito: [] } });
    expect(linha(montada, serie({})).montadas).toHaveLength(2);
    expect(linha(serie({})).montadas).toBeUndefined();
  });
});
