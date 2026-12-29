import {
  ANILHAS_SUGERIDAS,
  cargasPossiveis,
  cargasPossiveisDoExercicio,
  faixaDosHalteres,
  halteresDaFaixa,
  faltaNaAcademia,
  normalizarAcademia,
  normalizarTiposDosExercicios,
  opcoesDeEquipamento,
  sugerirTipoDeEquipamento,
  tipoDoExercicio,
  type Academia,
} from './cargasPossiveis';

const academia = (parcial: Omit<Partial<Academia>, 'pilha'> & { pilha?: Partial<Academia['pilha']> } = {}): Academia => ({
  anilhasKg: [20, 10, 5, 2.5],
  halteresKg: [],
  ...parcial,
  pilha: { passoKg: null, maximoKg: null, auxiliaresKg: [], ...parcial.pilha },
});

describe('anilhas por lado (barra e placas por lado)', () => {
  const barra = cargasPossiveis('BARRA', academia())!;

  it('conta só as anilhas, dos dois lados: 20 + 5 + 2,5 por lado = 55', () => {
    expect(barra.contem(55)).toBe(true);
    expect(barra.contem(52.5)).toBe(false); // 26,25 por lado não se monta com 20/10/5/2,5
    expect(barra.contem(5)).toBe(true); // 2,5 por lado
    expect(barra.contem(0)).toBe(false);
  });

  it('77 kg × 70% = 53,9 vira 55 (a mais próxima; 50 fica a 3,9) e mostra as vizinhas 50 e 60', () => {
    expect(barra.maisProxima(77 * 0.7)).toBe(55);
    expect(barra.vizinhas(55)).toEqual({ abaixo: 50, acima: 60 });
    expect(barra.vizinhas(53.9)).toEqual({ abaixo: 50, acima: 55 });
  });

  it('empate vai para a menor', () => {
    expect(barra.maisProxima(52.5)).toBe(50);
    expect(barra.maisProxima(57.5)).toBe(55);
  });

  it('leg press de 400 kg = 200 por lado: 400 é montável', () => {
    expect(barra.contem(400)).toBe(true);
    expect(barra.maisProxima(398)).toBe(400);
  });

  it('a progressão sobe para a próxima carga que existe, não para 52,5', () => {
    expect(barra.proximaAcima(50)).toBe(55);
    expect(barra.proximaAcima(52.5)).toBe(55);
    expect(barra.proximaAcimaOuIgual(50)).toBe(50);
    expect(barra.proximaAcimaOuIgual(50.01)).toBe(55);
  });

  it('anilhas sem limite de quantidade: 100 por lado (5 de 20) existe', () => {
    expect(barra.contem(200)).toBe(true);
  });

  it('não é guloso: com anilhas 15 e 10 o total por lado 25 existe e 20 também', () => {
    const c = cargasPossiveis('PLACAS_POR_LADO', academia({ anilhasKg: [15, 10] }))!;
    expect(c.contem(40)).toBe(true); // 20 por lado = 10 + 10 (o guloso pegaria 15 e travaria)
    expect(c.contem(30)).toBe(true); // 15 por lado
    expect(c.contem(20)).toBe(true); // 10 por lado
    expect(c.contem(10)).toBe(false); // 5 por lado não existe
    expect(c.contem(50)).toBe(true); // 25 por lado = 15 + 10
    expect(c.contem(70)).toBe(true); // 35 por lado = 15 + 10 + 10
  });

  it('sem anilhas cadastradas não há inventário', () => {
    expect(cargasPossiveis('BARRA', academia({ anilhasKg: [] }))).toBeNull();
    expect(faltaNaAcademia('BARRA', academia({ anilhasKg: [] }))).toMatch(/anilhas/);
  });
});

describe('pilha e pilha com pesos auxiliares', () => {
  it('pilha de 5 em 5: 40 existe, 42 não', () => {
    const p = cargasPossiveis('PILHA', academia({ pilha: { passoKg: 5 } }))!;
    expect(p.contem(40)).toBe(true);
    expect(p.contem(42)).toBe(false);
    expect(p.maisProxima(42)).toBe(40);
    expect(p.maisProxima(42.5)).toBe(40); // empate vai para a menor
    expect(p.proximaAcima(40)).toBe(45);
  });

  it('o máximo da pilha corta o que passa dele', () => {
    const p = cargasPossiveis('PILHA', academia({ pilha: { passoKg: 5, maximoKg: 50 } }))!;
    expect(p.contem(50)).toBe(true);
    expect(p.contem(55)).toBe(false);
    expect(p.proximaAcima(50)).toBeNull();
    expect(p.maisProxima(80)).toBe(50);
  });

  it('com auxiliares 1 e 2,5, cada um no máximo uma vez: 40, 41, 42,5 e 43,5', () => {
    const p = cargasPossiveis('PILHA_COM_AUXILIARES', academia({ pilha: { passoKg: 5, auxiliaresKg: [1, 2.5] } }))!;
    expect([40, 41, 42.5, 43.5].every((v) => p.contem(v))).toBe(true);
    expect(p.contem(42)).toBe(false);
    expect(p.contem(45)).toBe(true);
    expect(p.contem(44)).toBe(false); // 40 + 1 + 2,5 = 43,5; 44 exigiria auxiliar repetido
    expect(p.vizinhas(42.5)).toEqual({ abaixo: 41, acima: 43.5 });
  });

  it('o tipo "pilha" ignora os auxiliares; "com auxiliares" sem nenhum vale como pilha', () => {
    const a = academia({ pilha: { passoKg: 5, auxiliaresKg: [1] } });
    expect(cargasPossiveis('PILHA', a)!.contem(41)).toBe(false);
    expect(cargasPossiveis('PILHA_COM_AUXILIARES', academia({ pilha: { passoKg: 5 } }))!.contem(45)).toBe(true);
  });

  it('sem o passo da pilha não há inventário', () => {
    expect(cargasPossiveis('PILHA', academia())).toBeNull();
    expect(faltaNaAcademia('PILHA_COM_AUXILIARES', academia())).toMatch(/passo/);
  });
});

describe('halteres', () => {
  const h = cargasPossiveis('HALTER', academia({ halteresKg: [2, 4, 6, 8, 10, 12, 14, 16, 20] }))!;

  it('só os pesos que existem, por halter', () => {
    expect(h.contem(14)).toBe(true);
    expect(h.contem(15)).toBe(false);
    expect(h.maisProxima(15)).toBe(14);
    expect(h.maisProxima(18)).toBe(16); // empate vai para a menor
    expect(h.proximaAcima(16)).toBe(20);
    expect(h.proximaAcima(20)).toBeNull();
  });
});

describe('normalizarAcademia', () => {
  it('lixo, vazio e valor inválido viram sem academia', () => {
    expect(normalizarAcademia(null)).toBeNull();
    expect(normalizarAcademia('x')).toBeNull();
    expect(normalizarAcademia({})).toBeNull();
    expect(normalizarAcademia({ anilhasKg: [0, -1, 'a', 1001, 2.505] })).toBeNull();
  });

  it('ordena, tira repetidos e limita; a pilha vazia fica nula', () => {
    const a = normalizarAcademia({ anilhasKg: [2.5, 20, 20, 10], halteresKg: [10, 2], pilha: { passoKg: 5, auxiliaresKg: [2.5, 1, 1] } })!;
    expect(a.anilhasKg).toEqual([20, 10, 2.5]);
    expect(a.halteresKg).toEqual([2, 10]);
    expect(a.pilha).toEqual({ passoKg: 5, maximoKg: null, auxiliaresKg: [1, 2.5] });
  });

  it('as anilhas sugeridas são as citadas na gravação', () => {
    expect(ANILHAS_SUGERIDAS).toEqual([20, 10, 5, 2.5]);
  });
});

describe('tipo de equipamento por exercício', () => {
  it('sugere pelo campo Equipamento da biblioteca só quando não há dúvida', () => {
    expect(sugerirTipoDeEquipamento('Halteres')).toBe('HALTER');
    expect(sugerirTipoDeEquipamento('Barra')).toBe('BARRA');
    expect(sugerirTipoDeEquipamento('Smith')).toBe('BARRA');
    expect(sugerirTipoDeEquipamento('Polia')).toBe('PILHA');
    expect(sugerirTipoDeEquipamento('Máquina')).toBeNull();
    expect(sugerirTipoDeEquipamento('Peso corporal', 'PESO_CORPORAL')).toBeNull();
    expect(sugerirTipoDeEquipamento('Barra', 'CARDIO')).toBeNull();
    expect(sugerirTipoDeEquipamento(null)).toBeNull();
  });

  it('a escolha do aluno vale mais que a sugestão', () => {
    const escolhas = { ex1: 'PLACAS_POR_LADO' as const };
    expect(tipoDoExercicio(escolhas, { exercicioId: 'ex1', equipamento: 'Barra' })).toBe('PLACAS_POR_LADO');
    expect(tipoDoExercicio(escolhas, { exercicioId: 'ex2', equipamento: 'Barra' })).toBe('BARRA');
    expect(tipoDoExercicio(escolhas, { exercicioId: null, equipamento: 'Máquina' })).toBeNull();
  });

  it('as escolhas salvas só guardam tipo conhecido', () => {
    expect(normalizarTiposDosExercicios({ a: 'HALTER', b: 'XYZ', c: 3 })).toEqual({ a: 'HALTER' });
    expect(normalizarTiposDosExercicios([1])).toEqual({});
  });
});

describe('halteres por faixa', () => {
  it('gera a lista do menor ao maior pelo passo e volta à faixa', () => {
    expect(halteresDaFaixa(2, 10, 2)).toEqual([2, 4, 6, 8, 10]);
    expect(halteresDaFaixa(1, 2.5, 0.5)).toEqual([1, 1.5, 2, 2.5]);
    expect(faixaDosHalteres([2, 4, 6, 8, 10])).toEqual({ menorKg: 2, maiorKg: 10, passoKg: 2 });
    expect(faixaDosHalteres([8])).toEqual({ menorKg: 8, maiorKg: 8, passoKg: 8 });
  });

  it('recusa faixa invertida, peso inválido, lista longa demais e lista irregular', () => {
    expect(halteresDaFaixa(10, 2, 2)).toBeNull();
    expect(halteresDaFaixa(2, 10, 0)).toBeNull();
    expect(halteresDaFaixa(null, 10, 2)).toBeNull();
    expect(halteresDaFaixa(1, 100, 1)).toBeNull(); // 100 pesos > 60
    expect(faixaDosHalteres([2, 4, 10])).toBeNull();
    expect(faixaDosHalteres([])).toBeNull();
  });
});

describe('cargas possíveis do exercício na tela', () => {
  const prefs = { academia: academia(), tipoDeEquipamentoPorExercicio: { x1: 'BARRA' as const } };

  it('vale com academia e tipo; a escolha do aluno vence a sugestão', () => {
    expect(cargasPossiveisDoExercicio(prefs, { exercicioId: 'x1', equipamento: 'Halteres', modalidade: 'PESO_LIVRE' })?.maisProxima(53.9)).toBe(55);
    expect(cargasPossiveisDoExercicio(prefs, { exercicioId: 'x2', equipamento: 'Barra', modalidade: 'PESO_LIVRE' })?.contem(55)).toBe(true);
  });

  it('sem academia, sem tipo, sem carga ou em placas: nada muda', () => {
    expect(cargasPossiveisDoExercicio({ ...prefs, academia: null }, { exercicioId: 'x1' })).toBeNull();
    expect(cargasPossiveisDoExercicio(prefs, { exercicioId: 'x9', equipamento: 'Máquina', modalidade: 'MAQUINA' })).toBeNull();
    expect(cargasPossiveisDoExercicio(prefs, { exercicioId: 'x1', unidade: 'nenhuma' })).toBeNull();
    expect(cargasPossiveisDoExercicio(prefs, { exercicioId: 'x1' }, true)).toBeNull();
    // Halteres sem halteres cadastrados: falta o inventário do tipo.
    expect(cargasPossiveisDoExercicio({ ...prefs, tipoDeEquipamentoPorExercicio: { x1: 'HALTER' } }, { exercicioId: 'x1' })).toBeNull();
  });
});

it('pesos soltos só entram na escolha do equipamento para quem os informou ou já os escolheu', () => {
  const valores = (a: Academia | null, atual: Parameters<typeof opcoesDeEquipamento>[1] = null) => opcoesDeEquipamento(a, atual).map((o) => o.valor);
  expect(valores(null)).toEqual(['PILHA', 'PLACAS_POR_LADO', 'BARRA', 'HALTER']);
  expect(valores(academia({ pilha: { auxiliaresKg: [1, 2.5] } }))).toContain('PILHA_COM_AUXILIARES');
  expect(valores(null, 'PILHA_COM_AUXILIARES')).toContain('PILHA_COM_AUXILIARES');
});
