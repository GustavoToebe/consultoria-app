import {
  AGUA_MAXIMA_ML,
  coposDe,
  diasDaAgua,
  fundirAgua,
  litrosParaTela,
  metaEmMl,
  graficoDaAgua,
  resumoDaAgua,
  textoDaAguaDoDia,
  lerVolume,
  motivoParaNaoSomar,
  removerAgua,
  resumoDosRegistros,
  somarAgua,
  textoDoVolume,
  ultimosDiasDeAgua,
  validarOutroValor,
  volumeDeAgua,
} from './aguaDoDia';

describe('água do dia', () => {
  it('conta copos cheios (ficha do treinador)', () => {
    expect(coposDe(1600)).toBe(6);
  });

  it('volume do aluno: ml abaixo de 1.000 e litros com 2 casas a partir dele (18/12)', () => {
    expect(volumeDeAgua(0)).toBe('0 ml');
    expect(volumeDeAgua(750)).toBe('750 ml');
    expect(volumeDeAgua(999)).toBe('999 ml');
    expect(volumeDeAgua(1000)).toBe('1,00 L');
    expect(volumeDeAgua(1750)).toBe('1,75 L');
    expect(volumeDeAgua(20_000)).toBe('20,00 L');
    expect(textoDoVolume(750, 2000)).toBe('750 ml de 2,00 L');
    expect(textoDoVolume(1250, null)).toBe('1,25 L');
  });

  it('somar e remover marcações regravam a lista inteira e o total é a soma', () => {
    const m1 = { id: 'm1', hora: '2026-12-18T14:03:00.000Z', ml: 250 };
    const m2 = { id: 'm2', hora: '2026-12-18T16:40:00.000Z', ml: 500 };
    const um = somarAgua(undefined, '2026-12-18', m1);
    expect(um).toEqual({ aguaMl: 250, registros: [m1] });
    const dois = somarAgua(um, '2026-12-18', m2);
    expect(dois).toEqual({ aguaMl: 750, registros: [m1, m2] });
    expect(removerAgua(dois, '2026-12-18', 'm1')).toEqual({ aguaMl: 500, registros: [m2] });
    // O último que sai deixa o dia com zero (e a lista vazia, que zera no servidor).
    expect(removerAgua({ aguaMl: 250, registros: [m1] }, '2026-12-18', 'm1')).toEqual({ aguaMl: 0, registros: [] });
  });

  it('o que o dia tinha sem detalhar (aparelho antigo) vira marcação à 00:00 de Brasília e não some', () => {
    const m = { id: 'm9', hora: '2026-12-18T15:00:00.000Z', ml: 250 };
    const r = somarAgua({ aguaMl: 6000, registros: [] }, '2026-12-18', m);
    expect(r.aguaMl).toBe(6250);
    expect(r.registros).toEqual([
      { id: 'm9-anterior-0', hora: '2026-12-18T03:00:00.000Z', ml: 5000 },
      { id: 'm9-anterior-1', hora: '2026-12-18T03:00:00.000Z', ml: 1000 },
      m,
    ]);
    // Remover uma marcação detalhada também guarda o resto.
    const d = { aguaMl: 1000, registros: [{ id: 'a', hora: '2026-12-18T12:00:00.000Z', ml: 250 }] };
    expect(removerAgua(d, '2026-12-18', 'a')).toEqual({ aguaMl: 750, registros: [{ id: 'a-anterior-0', hora: '2026-12-18T03:00:00.000Z', ml: 750 }] });
  });

  it('resumo dos registros recolhidos: singular, plural, último (hora de Brasília), vazio e sem horário', () => {
    const r = (id: string, hora: string) => ({ id, hora, ml: 250 });
    const cinco = ['10:00', '12:30', '18:54', '15:54', '09:00'].map((h, i) => r(`m${i}`, `2026-12-18T${h}:00.000Z`));
    // 18:54Z = 15:54 em Brasília.
    expect(resumoDosRegistros(cinco)).toBe('5 registros · último às 15:54');
    expect(resumoDosRegistros([cinco[0]])).toBe('1 registro · último às 07:00');
    expect(resumoDosRegistros([])).toBe('Nenhum registro');
    expect(resumoDosRegistros([], true)).toBe('1 registro · sem horário');
    expect(resumoDosRegistros([cinco[1]], true)).toBe('2 registros · último às 09:30');
  });

  it('não deixa passar de 20 L nem de 100 marcações no dia', () => {
    expect(motivoParaNaoSomar(undefined, 250)).toBeNull();
    expect(motivoParaNaoSomar({ aguaMl: AGUA_MAXIMA_ML - 250, registros: [] }, 250)).toBeNull();
    expect(motivoParaNaoSomar({ aguaMl: AGUA_MAXIMA_ML - 249, registros: [] }, 250)).toMatch(/20 L/);
    const cem = Array.from({ length: 100 }, (_, i) => ({ id: `m${i}`, hora: '2026-12-18T12:00:00.000Z', ml: 10 }));
    expect(motivoParaNaoSomar({ aguaMl: 1000, registros: cem }, 10)).toMatch(/100 registros/);
  });

  it('"Outro valor" em ml ou L, com entrada tolerante', () => {
    expect(lerVolume('300', 'ml')).toBe(300);
    expect(lerVolume(' 300 ml ', 'L')).toBe(300);
    expect(lerVolume('1.500', 'ml')).toBe(1500);
    expect(lerVolume('0,5', 'L')).toBe(500);
    expect(lerVolume('1.5 L', 'ml')).toBe(1500);
    expect(lerVolume('1,75l', 'ml')).toBe(1750);
    expect(lerVolume('abc', 'ml')).toBeNull();
    expect(validarOutroValor('350', 'ml')).toEqual({ ml: 350 });
    expect(validarOutroValor('0,75', 'L')).toEqual({ ml: 750 });
    expect(validarOutroValor('', 'ml')).toEqual({ erro: 'Digite quanto você tomou.' });
    expect(validarOutroValor('0', 'ml')).toEqual({ erro: 'Digite um valor maior que zero.' });
    expect(validarOutroValor('6', 'L')).toEqual({ erro: 'Cada registro vai até 5 L. Para mais, registre em partes.' });
    expect(validarOutroValor('dois', 'L')).toEqual({ erro: 'Use só números, como 0,5 ou 1,5.' });
  });

  it('litros com vírgula, uma casa quando basta e duas quando o copo pede', () => {
    expect(litrosParaTela(0)).toBe('0,0 L');
    expect(litrosParaTela(250)).toBe('0,25 L');
    expect(litrosParaTela(500)).toBe('0,5 L');
    expect(litrosParaTela(1500)).toBe('1,5 L');
    expect(litrosParaTela(1750)).toBe('1,75 L');
    expect(litrosParaTela(3000)).toBe('3,0 L');
  });

  it('"1,5 L de 3,0 L"; sem meta só o que tomou; sem registro "—" (nunca zero)', () => {
    expect(textoDaAguaDoDia(1500, 3)).toBe('1,5 L de 3,0 L');
    expect(textoDaAguaDoDia(0, 2.5)).toBe('0,0 L de 2,5 L');
    expect(textoDaAguaDoDia(750, null)).toBe('0,75 L');
    expect(textoDaAguaDoDia(null, 3)).toBe('—');
  });

  it('a meta da dieta em mililitros; sem meta (ou inválida) nada aparece', () => {
    expect(metaEmMl(3)).toBe(3000);
    expect(metaEmMl(2.5)).toBe(2500);
    expect(metaEmMl(null)).toBeNull();
    expect(metaEmMl(undefined)).toBeNull();
    expect(metaEmMl(0)).toBeNull();
    expect(metaEmMl(Number.NaN)).toBeNull();
  });

  it('o aparelho ganha do servidor no mesmo dia; o que falhou não vale', () => {
    const fundida = fundirAgua(
      [
        { data: '2026-10-30', aguaMl: 750, situacao: 'LOCAL' },
        { data: '2026-10-29', aguaMl: 2000, situacao: 'FALHOU' },
        { data: '2026-10-27', aguaMl: 0, situacao: 'ENVIADO' },
      ],
      [
        { data: '2026-10-30', aguaMl: 500, registros: [{ id: 's1', hora: '2026-10-30T12:00:00Z', ml: 500 }] },
        { data: '2026-10-29', aguaMl: 1000 },
        { data: '2026-10-28', aguaMl: 1250 },
      ],
    );
    expect(fundida.get('2026-10-30')).toEqual({ aguaMl: 750, registros: [] });
    expect(fundida.get('2026-10-29')).toEqual({ aguaMl: 1000, registros: [] });
    expect(fundida.get('2026-10-28')).toEqual({ aguaMl: 1250, registros: [] });
    expect(fundida.get('2026-10-27')).toEqual({ aguaMl: 0, registros: [] });
    expect(fundida.has('2026-10-26')).toBe(false);
    // Com marcações (do aparelho ou do servidor), o dia leva a lista; servidor antigo sem o campo = lista vazia.
    const m = { id: 'm1', hora: '2026-10-30T13:00:00Z', ml: 250 };
    expect(fundirAgua([{ data: '2026-10-30', aguaMl: 250, registros: [m], situacao: 'LOCAL' }], []).get('2026-10-30')).toEqual({ aguaMl: 250, registros: [m] });
    expect(fundirAgua([], [{ data: '2026-10-30', aguaMl: 500, registros: [m] }]).get('2026-10-30')).toEqual({ aguaMl: 500, registros: [m] });
  });

  it('dias da tela: hoje e os 6 anteriores, do mais antigo ao de hoje (virada de mês)', () => {
    expect(diasDaAgua('2026-11-02')).toEqual([
      '2026-10-27', '2026-10-28', '2026-10-29', '2026-10-30', '2026-10-31', '2026-11-01', '2026-11-02',
    ]);
  });

  it('ficha do treinador: do mais antigo a hoje, nulo sem registro e o zero conta como registro', () => {
    const dias = ultimosDiasDeAgua(
      [{ data: '2026-10-30', aguaMl: 1500 }, { data: '2026-10-28', aguaMl: 0 }, { data: '2026-10-20', aguaMl: 3000 }],
      '2026-10-30',
    );
    expect(dias.map((d) => d.data)).toEqual([
      '2026-10-24', '2026-10-25', '2026-10-26', '2026-10-27', '2026-10-28', '2026-10-29', '2026-10-30',
    ]);
    expect(dias.map((d) => d.aguaMl)).toEqual([null, null, null, null, 0, null, 1500]);
    expect(resumoDaAgua(dias, 5)).toBe('Registrou 2 de 7 dias · média 0,8 L por dia · meta 5,0 L');
    expect(resumoDaAgua(dias, null)).toBe('Registrou 2 de 7 dias · média 0,8 L por dia');
    expect(resumoDaAgua(ultimosDiasDeAgua([{ data: '2026-10-30', aguaMl: 0 }], '2026-10-30'), 5)).toBe('Registrou 1 de 7 dias · média 0,0 L por dia · meta 5,0 L');
    expect(resumoDaAgua(ultimosDiasDeAgua([], '2026-10-30'), 2.5)).toBe('Nenhum registro nos últimos 7 dias · meta 2,5 L');
    expect(resumoDaAgua(ultimosDiasDeAgua([], '2026-10-30'), null)).toBe('Nenhum registro nos últimos 7 dias');
  });

  it('gráfico: escala do maior entre meta e registro, rótulo "Hoje" no fim e o texto de cada dia', () => {
    const dias = ultimosDiasDeAgua([{ data: '2026-11-24', aguaMl: 2500 }, { data: '2026-11-18', aguaMl: 0 }], '2026-11-24');
    const g = graficoDaAgua(dias, '2026-11-24', 5);
    expect(g.metaFracao).toBe(1);
    expect(g.colunas.map((c) => c.rotulo)).toEqual(['18/11', '19/11', '20/11', '21/11', '22/11', '23/11', 'Hoje']);
    expect(g.colunas.map((c) => c.fracao)).toEqual([0, null, null, null, null, null, 0.5]);
    expect(g.colunas[0].texto).toBe('18/11: 0,0 L de 5,0 L');
    expect(g.colunas[1].texto).toBe('19/11: sem registro');
    expect(g.colunas[6].texto).toBe('24/11: 2,5 L de 5,0 L');
    // Registro acima da meta: a escala é o registro e a meta fica abaixo do topo.
    expect(graficoDaAgua(ultimosDiasDeAgua([{ data: '2026-11-24', aguaMl: 4000 }], '2026-11-24'), '2026-11-24', 2).metaFracao).toBe(0.5);
    // Sem meta: sem linha e o texto só com os litros.
    const sem = graficoDaAgua(dias, '2026-11-24', null);
    expect(sem.metaFracao).toBeNull();
    expect(sem.colunas[6]).toMatchObject({ fracao: 1, texto: '24/11: 2,5 L' });
    // Tudo zero: sem divisão por zero.
    expect(graficoDaAgua(ultimosDiasDeAgua([{ data: '2026-11-24', aguaMl: 0 }], '2026-11-24'), '2026-11-24', null).colunas[6].fracao).toBe(0);
  });
});
