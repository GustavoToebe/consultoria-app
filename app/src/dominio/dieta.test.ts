import type { Alimento, ConteudoDieta, ItemDieta, Refeicao } from '../api/tipos';
import { aguaValida, passoDaAgua, algumItemComFibra, divisaoDasCalorias, itensSemValorPorCampo, percentuaisInteiros, textoDosItensSemValor, algumValorParcial, erroDaObservacaoDoItem, normalizarObservacaoDoItem, OBSERVACAO_DO_ITEM_MAXIMO, observacaoDoItemValida, anuncioDaOpcaoMovida, aplicarReceitaDeDieta, avisoDaNovaOpcaoA, ehRotuloPadrao, letraDaPosicao, moverOpcao, nomeDaOpcao, novaOpcao, opcaoNaFrase, reletrarOpcoes, restaurarOrdemDasOpcoes, comKcalDosMacros, comNomesPadrao, erroDaFibra, fibraValida, itensSemValorNoTotal, kcalPorRefeicao, MODO_DE_PREPARO_MAXIMO, modoDePreparoParaMostrar, modoDePreparoValido, novaRefeicao, textoEscolhaDasOpcoes, normalizarDieta, novoItem, recalcularItem, semConversao, somar, textoDaAgua, textoDoMacro, textoItensSemValor, itemSemValor, soFaltaFibra, linksDoAviso, textoDoChipSemValor, opcaoDoTotalDoDia, descricaoDoTotalDoDia, dietaDoPlanoAnterior, totalDaOpcao,totalDoDia, trocarAlimento, trocarAlimentoNasRefeicoes, moverAlimentoParaRefeicao } from './dieta';
import { dataDaTela, dataParaTela, mascaraData, numeroDaTela, numeroParaTela } from './formatos';

jest.mock('./uid', () => ({ novoUid: () => 'uid' }));

const pao: Alimento = {
  id: 'p',
  nome: 'Pão de forma (fictício)',
  baseQuantidade: 100,
  baseUnidade: 'g',
  kcal: 266,
  proteina: 8.4,
  carboidrato: 49.6,
  gordura: 3.2,
  gramasPorUnidade: 25,
  fonte: null,
  origem: 'MANUAL',
  fatorCorrecao: null,
  fatorCoccao: null,
  grupo: null,
};

describe('alimento criado só na montagem', () => {
  const local = { ...pao, id: '', nome: 'Pera fictícia', grupo: 'Frutas', kcal: 85, proteina: 1, carboidrato: 10, gordura: 0, fibra: 2 };
  it('mantém os valores declarados e o peso da porção de uma unidade', () => {
    const item = novoItem({ ...local, baseQuantidade: 1, baseUnidade: 'un', gramasPorUnidade: 125 });
    expect(item).toMatchObject({ alimentoId: null, manual: true, grupo: 'Frutas', kcal: 85, proteina: 1,
      carboidrato: 10, gordura: 0, fibra: 2, quantidade: 125, unidade: 'g', medidaCaseira: 'unidade', medidaCaseiraQtd: 1 });
  });
  it('troca pela nutrição do alimento local conservando quantidade e uid', () => {
    const original = { ...novoItem(pao), quantidade: 50 };
    expect(trocarAlimento(original, local)).toMatchObject({ uid: original.uid, alimentoId: null,
      manual: true, nome: 'Pera fictícia', quantidade: 50, kcal: 42.5, proteina: 0.5, carboidrato: 5, gordura: 0, fibra: 1 });
  });
});

describe('dieta', () => {
  it('valor do item é proporcional à quantidade na base', () => {
    const item = recalcularItem({ ...novoItem(pao), quantidade: 50 }, pao);
    expect(item).toMatchObject({ kcal: 133, proteina: 4.2, carboidrato: 24.8, gordura: 1.6 });
  });

  it('converte unidade para gramas quando o alimento informa gramas por unidade', () => {
    const item = recalcularItem({ ...novoItem(pao), quantidade: 2, unidade: 'un' }, pao);
    expect(item.kcal).toBe(133);
  });

  it('nutriente ausente não vira zero no item', () => {
    const semMacro = { ...pao, proteina: null, carboidrato: null, gordura: null };
    const item = recalcularItem({ ...novoItem(semMacro), quantidade: 50 }, semMacro);
    expect(item).toMatchObject({ kcal: 133, proteina: null, carboidrato: null, gordura: null });
  });

  it('sem como converter, o valor fica vazio (não inventa)', () => {
    const semGramas = { ...pao, gramasPorUnidade: null };
    const item = recalcularItem({ ...novoItem(semGramas), quantidade: 2, unidade: 'ml' }, semGramas);
    expect(item.kcal).toBeNull();
  });

  it('semConversao (C49): só item da biblioteca cuja unidade não converte para a base do alimento', () => {
    const semGramas = { ...pao, gramasPorUnidade: null };
    const item = (a: Alimento, unidade: ItemDieta['unidade']): ItemDieta => ({ ...novoItem(a), quantidade: 2, unidade });
    expect(semConversao(item(semGramas, 'un'), semGramas)).toBe(true);
    expect(semConversao(item(semGramas, 'ml'), semGramas)).toBe(true);
    expect(semConversao(item(semGramas, 'g'), semGramas)).toBe(false); // mesma unidade da base
    expect(semConversao(item(pao, 'un'), pao)).toBe(false); // gramas por unidade informadas
    expect(semConversao({ ...item(semGramas, 'un'), manual: true }, semGramas)).toBe(false);
    expect(semConversao(item(semGramas, 'un'), undefined)).toBe(false); // alimento fora da biblioteca: nada a dizer
  });

  it('item manual não é recalculado', () => {
    const manual: ItemDieta = { ...novoItem(), nome: 'Outro', quantidade: 10, kcal: 99, manual: true };
    expect(recalcularItem(manual, pao).kcal).toBe(99);
  });

  describe('kcal do item manual pelos macros (comKcalDosMacros, 03/12)', () => {
    const manual = (v: Partial<ItemDieta>): ItemDieta => ({ ...novoItem(), nome: 'Teste', quantidade: 1000, ...v });
    const macros = { proteina: 50, carboidrato: 50, gordura: 50 };

    it('P, C e G preenchidos e kcal vazia: 50 × 4 + 50 × 4 + 50 × 9 = 850; a fibra não entra', () => {
      const antes = manual({ proteina: 50, carboidrato: 50 });
      expect(comKcalDosMacros(antes, { ...antes, gordura: 50, fibra: 50 }).kcal).toBe(850);
    });

    it('a kcal digitada nunca é sobrescrita', () => {
      const digitada = manual({ ...macros, kcal: 99 });
      expect(comKcalDosMacros(digitada, { ...digitada, proteina: 60 }).kcal).toBe(99);
      const calculada = manual({ ...macros, kcal: 850 });
      expect(comKcalDosMacros(calculada, { ...calculada, kcal: 900 }).kcal).toBe(900);
    });

    it('a kcal que o app calculou acompanha os macros; incompletos, fica vazia', () => {
      const calculada = manual({ ...macros, kcal: 850 });
      expect(comKcalDosMacros(calculada, { ...calculada, proteina: 60 }).kcal).toBe(890);
      expect(comKcalDosMacros(calculada, { ...calculada, gordura: null }).kcal).toBeNull();
    });

    it('apagar a kcal deixa vazia (o campo não reenche no meio da digitação); o próximo macro a calcula; sem os três, continua vazia', () => {
      const digitada = manual({ ...macros, kcal: 99 });
      const apagada = comKcalDosMacros(digitada, { ...digitada, kcal: null });
      expect(apagada.kcal).toBeNull();
      expect(comKcalDosMacros(apagada, { ...apagada, proteina: 50 }).kcal).toBe(850);
      const semGordura = manual({ proteina: 50, carboidrato: 50 });
      expect(comKcalDosMacros(semGordura, { ...semGordura, fibra: 3 }).kcal).toBeNull();
    });

    it('item da biblioteca não muda', () => {
      const daBiblioteca = { ...novoItem(pao), kcal: null, ...macros };
      expect(comKcalDosMacros(null, daBiblioteca).kcal).toBeNull();
    });

    it('rascunho salvo com o manual sem kcal abre com a kcal dos macros; o com kcal fica como veio', () => {
      const { refeicoes } = normalizarDieta({ refeicoes: [{ opcoes: [{ itens: [
        { nome: 'a', manual: true, ...macros, kcal: null },
        { nome: 'b', manual: true, ...macros, kcal: 99 },
      ] }] }] });
      expect(refeicoes[0].opcoes[0].itens.map((i) => i.kcal)).toEqual([850, 99]);
      expect(totalDoDia(refeicoes).kcal).toBe(949);
    });
  });

  it('total do dia soma só a primeira opção de cada refeição', () => {
    const item = (kcal: number): ItemDieta => ({ ...novoItem(), kcal, proteina: 1, carboidrato: 1, gordura: 1 });
    const conteudo = {
      refeicoes: [
        { opcoes: [{ itens: [item(100)] }, { itens: [item(999)] }] },
        { opcoes: [{ itens: [item(50), item(0.4)] }] },
      ],
    } as unknown as ConteudoDieta;
    expect(totalDoDia(conteudo).kcal).toBeCloseTo(150.4);
  });

  it('item sem valor deixa aquele total vazio', () => {
    expect(somar([{ ...novoItem(), kcal: null }]).kcal).toBeNull();
  });

  describe('total parcial (hotfix de 01/12: a mesma regra da fibra)', () => {
    const com = (kcal: number | null, proteina: number | null) => ({ ...novoItem(), kcal, proteina, carboidrato: kcal === null ? null : 1, gordura: kcal === null ? null : 1 });
    it('todos com valor: soma e não é parcial', () => {
      const t = somar([com(100, 10), com(50, 5)]);
      expect(t).toMatchObject({ kcal: 150, proteina: 15 });
      expect(algumValorParcial(t)).toBe(false);
    });
    it('parte com valor: soma só o que tem e marca parcial; nunca zera', () => {
      const t = somar([com(100, 10), com(null, null), com(50, 5)]);
      expect(t).toMatchObject({ kcal: 150, proteina: 15, carboidrato: 2, gordura: 2 });
      expect(t.parcial).toEqual({ kcal: true, proteina: true, carboidrato: true, gordura: true });
      expect(algumValorParcial(t)).toBe(true);
    });
    it('só um macro faltando: só ele é parcial', () => {
      const t = somar([com(100, 10), com(50, null)]);
      expect(t.parcial).toEqual({ kcal: false, proteina: true, carboidrato: false, gordura: false });
    });
    it('nenhum com valor: "—" (nulo), sem parcial; opção vazia soma zero', () => {
      const t = somar([com(null, null), com(null, null)]);
      expect(t).toMatchObject({ kcal: null, proteina: null, carboidrato: null, gordura: null });
      expect(algumValorParcial(t)).toBe(false);
      expect(somar([])).toMatchObject({ kcal: 0, proteina: 0 });
    });
    it('Por refeição: a refeição com parte dos valores mostra a soma e a fração; só sem valor fica "—"', () => {
      const r = (uid: string, itens: ReturnType<typeof com>[]) => ({ uid, nome: uid, horario: null, observacao: null, modoDePreparo: null, opcoes: [{ uid: `o${uid}`, rotulo: 'A', itens }] }) as unknown as Refeicao;
      const linhas = kcalPorRefeicao([r('a', [com(300, 1), com(null, null)]), r('b', [com(100, 1)]), r('c', [com(null, null)])]);
      expect(linhas.map((l) => [l.kcal, l.parcial])).toEqual([[300, true], [100, false], [null, false]]);
      expect(linhas.every((l) => l.fracao === null)).toBe(true); // total do dia parcial: sem barra
    });
  });
});

describe('fibra (V089)', () => {
  const comFibra = { ...pao, fibra: 5.55 };
  const item = (fibra: number | null | undefined): ItemDieta => ({ ...novoItem(), kcal: 10, proteina: 1, carboidrato: 1, gordura: 1, fibra });

  it('o item leva a fibra do alimento proporcional à quantidade, com o mesmo arredondamento dos macros', () => {
    expect(recalcularItem({ ...novoItem(comFibra), quantidade: 50 }, comFibra).fibra).toBe(2.775);
    expect(recalcularItem({ ...novoItem(comFibra), quantidade: 2, unidade: 'un' }, comFibra).fibra).toBe(2.775); // 2 un × 25 g
    expect(recalcularItem({ ...novoItem(comFibra), quantidade: 33.3333 }, comFibra).fibra).toBe(1.85); // 3 casas
  });

  it('copiar o alimento para o item leva a fibra (novoItem e trocarAlimento)', () => {
    expect(novoItem(comFibra).fibra).toBe(5.55); // 100 g = a base
    expect(trocarAlimento(novoItem(pao), comFibra).fibra).toBe(5.55);
  });

  it('alimento sem fibra (nula ou ausente) deixa o item sem fibra, nunca zero', () => {
    expect(novoItem(pao).fibra).toBeNull();
    expect(novoItem({ ...pao, fibra: null }).fibra).toBeNull();
    expect(novoItem().fibra).toBeNull();
    expect(recalcularItem({ ...novoItem(comFibra), quantidade: 2, unidade: 'ml' }, comFibra).fibra).toBeNull(); // sem conversão
  });

  it('não entra na kcal nem nos macros', () => {
    const t = somar([item(7)]);
    expect(t).toMatchObject({ kcal: 10, proteina: 1, carboidrato: 1, gordura: 1, fibra: 7 });
    expect(somar([item(null)])).toMatchObject({ kcal: 10, proteina: 1 });
  });

  it('total nulo quando nenhum item tem fibra (nunca 0)', () => {
    expect(somar([item(null), item(undefined)])).toMatchObject({ fibra: null, fibraCompleta: false });
    expect(somar([])).toMatchObject({ fibra: null, fibraCompleta: false });
  });

  it('soma só os itens com fibra e marca o total parcial', () => {
    expect(somar([item(2), item(null), item(3.5)])).toMatchObject({ fibra: 5.5, fibraCompleta: false });
    expect(somar([item(0), item(null)])).toMatchObject({ fibra: 0, fibraCompleta: false }); // 0 digitado é valor
  });

  it('total completo quando todos têm fibra', () => {
    expect(somar([item(2), item(3.5)])).toMatchObject({ fibra: 5.5, fibraCompleta: true });
  });

  it('total do dia soma a primeira opção de cada refeição, com o mesmo critério de parcial', () => {
    const refeicoes = [
      { opcoes: [{ itens: [item(2)] }, { itens: [item(999)] }] },
      { opcoes: [{ itens: [item(null), item(1)] }] },
    ] as unknown as ConteudoDieta;
    expect(totalDoDia(refeicoes)).toMatchObject({ fibra: 3, fibraCompleta: false });
  });

  it('item sem fibra não vira "item sem valor" do total (fibra é opcional)', () => {
    expect(itensSemValorNoTotal([{ uid: 'r', opcoes: [{ itens: [item(null)] }] }] as unknown as Refeicao[])).toEqual([]);
  });

  it('normalizarDieta lê fibra ausente como nula e mantém a que veio', () => {
    const { refeicoes } = normalizarDieta({ refeicoes: [{ opcoes: [{ itens: [{ nome: 'a' }, { nome: 'b', fibra: 1.5 }] }] }] });
    expect(refeicoes[0].opcoes[0].itens.map((i) => i.fibra)).toEqual([null, 1.5]);
  });

  it('algumItemComFibra: olha raiz, variações e todas as opções; 0 conta, nula e ausente não', () => {
    const refeicao = (...opcoes: ItemDieta[][]) => ({ uid: 'r', opcoes: opcoes.map((itens) => ({ itens })) }) as unknown as Refeicao;
    const dieta = (refeicoes: Refeicao[], variacoes: Refeicao[][] = []) =>
      ({ refeicoes, variacoes: variacoes.map((rs, i) => ({ uid: `v${i}`, rotulo: '', dias: [], refeicoes: rs })) }) as unknown as ConteudoDieta;
    expect(algumItemComFibra(dieta([]))).toBe(false);
    expect(algumItemComFibra(dieta([refeicao([item(null), item(undefined)])]))).toBe(false);
    expect(algumItemComFibra(dieta([refeicao([item(0)])]))).toBe(true);
    expect(algumItemComFibra(dieta([refeicao([item(null)], [item(1.5)])]))).toBe(true); // só na opção B
    expect(algumItemComFibra(dieta([], [[refeicao([item(null)])], [refeicao([item(2)])]]))).toBe(true); // só numa variação
    expect(algumItemComFibra(dieta([], [[refeicao([item(null)])]]))).toBe(false);
  });

  it('faixa do formulário: 0 a 99.999, até 2 casas; vazio é permitido', () => {
    for (const v of [null, undefined, 0, 0.01, 12.5, 99999]) expect(fibraValida(v)).toBe(true);
    for (const v of [-0.01, 99999.01, 100000, 1.234, Number.NaN]) expect(fibraValida(v)).toBe(false);
    expect(erroDaFibra(null)).toBeNull();
    expect(erroDaFibra(1.234)).toBe('Use de 0 a 99.999, com até 2 casas.');
  });
});

describe('normalizarDieta: ergogenicos', () => {
  it('nulo continua nulo (sem acesso) e lista vira itens completos', () => {
    expect(normalizarDieta({}).ergogenicos).toBeNull();
    expect(normalizarDieta({ ergogenicos: null }).ergogenicos).toBeNull();
    expect(normalizarDieta({ ergogenicos: [] }).ergogenicos).toEqual([]);
    const [item] = normalizarDieta({ ergogenicos: [{ uid: 'u1', nome: 'Item de teste A' }] }).ergogenicos ?? [];
    expect(item).toEqual({
      uid: 'u1', nome: 'Item de teste A', principioAtivo: '', concentracao: '', dose: '', horario: '', observacao: '', prescricao: '',
    });
  });
});

describe('formatos', () => {
  it('datas DD/MM/AAAA ↔ ISO, recusando data impossível', () => {
    expect(dataParaTela('2026-10-11')).toBe('11/10/2026');
    expect(dataDaTela('11/10/2026')).toBe('2026-10-11');
    expect(dataDaTela('')).toBeNull();
    expect(dataDaTela('31/02/2026')).toBeUndefined();
    expect(dataDaTela('1/10/2026')).toBeUndefined();
    expect(mascaraData('11102026')).toBe('11/10/2026');
  });

  it('números com vírgula, sem parse de faixa', () => {
    expect(numeroDaTela('25,5')).toBe(25.5);
    expect(numeroDaTela('')).toBeNull();
    expect(numeroDaTela('3 a 6', true)).toBeUndefined();
    expect(numeroDaTela('2,5', true)).toBeUndefined();
    expect(numeroParaTela(28.8, 1)).toBe('28,8');
    expect(numeroParaTela(null)).toBe('—');
  });
});

test('faixa do plano anterior: só com a pasta da dieta concluída e fora da atual', () => {
  const concluida = '2026-10-12T15:00:00Z';
  expect(dietaDoPlanoAnterior({ pastaAtual: false, pastaConcluidaEm: concluida })).toBe(true);
  expect(dietaDoPlanoAnterior({ pastaAtual: false, pastaConcluidaEm: null })).toBe(false);
  expect(dietaDoPlanoAnterior({ pastaAtual: true, pastaConcluidaEm: concluida })).toBe(false);
  expect(dietaDoPlanoAnterior({})).toBe(false);
});

describe('água por dia (reunião de 17/10)', () => {
  it('vazia é válida e não aparece; preenchida mostra o número do treinador', () => {
    expect(aguaValida(null)).toBe(true);
    expect(textoDaAgua(null)).toBeNull();
    expect(textoDaAgua(3.5)).toBe('3,5 L por dia');
    expect(textoDaAgua(3)).toBe('3 L por dia');
  });

  it('mesma faixa do servidor: 0,1 a 20 L, até duas casas decimais', () => {
    expect([0.1, 2.25, 2.5, 20].map(aguaValida)).toEqual([true, true, true, true]);
    expect([0.05, 21, 2.125, -1].map(aguaValida)).toEqual([false, false, false, false]);
    expect(textoDaAgua(2.25)).toBe('2,25 L por dia');
  });

  it('o passo é de 0,25 L e para nas pontas da faixa; do vazio, só o + começa', () => {
    expect(passoDaAgua(2, 1)).toBe(2.25);
    expect(passoDaAgua(2.1, -1)).toBe(1.85);
    expect(passoDaAgua(20, 1)).toBe(20);
    expect(passoDaAgua(0.2, -1)).toBe(0.1);
    expect(passoDaAgua(null, 1)).toBe(0.25);
    expect(passoDaAgua(null, -1)).toBeNull();
  });
});

describe('total do dia incompleto', () => {
  // A regra única da marca "sem valor" (14/12): falta kcal, falta algum macro, falta só a fibra, item completo.
  describe('itemSemValor e soFaltaFibra', () => {
    const base = { kcal: 100, proteina: 5, carboidrato: 10, gordura: 2, fibra: 1 };
    it('falta a kcal: sem valor', () => {
      expect(itemSemValor({ ...base, kcal: null })).toBe(true);
      expect(soFaltaFibra({ ...base, kcal: null })).toBe(false);
    });
    it('falta algum macro (nulo ou ausente): sem valor', () => {
      expect(itemSemValor({ ...base, gordura: null })).toBe(true);
      expect(itemSemValor({ ...base, proteina: undefined } as unknown as typeof base)).toBe(true);
    });
    it('falta só a fibra: não é sem valor, é "só falta fibra"', () => {
      expect(itemSemValor({ ...base, fibra: null })).toBe(false);
      expect(soFaltaFibra({ ...base, fibra: null })).toBe(true);
      expect(soFaltaFibra({ ...base, fibra: 0 })).toBe(false);
    });
    it('item completo: nem uma nem outra', () => {
      expect(itemSemValor(base)).toBe(false);
      expect(soFaltaFibra(base)).toBe(false);
    });
  });

  it('links do aviso: refeição primeiro ("Almoço · Frutas"), a opção quando há várias, até 5 e "e mais N"; refeição sem nome vira "Refeição N"', () => {
    const sv = (n: number) => Array.from({ length: n }, (_, i) => ({ refeicaoUid: 'r', itemUid: `i${i}`, nome: i === 0 ? '' : `Frutas ${i}`, refeicao: 'Almoço', opcao: i === 2 ? 'opção A' : null }));
    expect(linksDoAviso(sv(3))).toMatchObject({ links: [
      { onde: 'Almoço', alimento: 'Item sem nome', texto: 'Almoço · Item sem nome' },
      { onde: 'Almoço', alimento: 'Frutas 1', texto: 'Almoço · Frutas 1' },
      { onde: 'Almoço · opção A', alimento: 'Frutas 2', texto: 'Almoço · opção A · Frutas 2' },
    ], mais: 0 });
    const sete = linksDoAviso(sv(7));
    expect(sete.links).toHaveLength(5);
    expect(sete.mais).toBe(2);
    const semNome = normalizarDieta({ refeicoes: [{ uid: 'r1', nome: '  ', opcoes: [{ uid: 'a', rotulo: 'A', itens: [{ ...novoItem(), uid: 'm', nome: 'Legumes' }] }] }] });
    expect(itensSemValorNoTotal(semNome.refeicoes)[0].refeicao).toBe('Refeição 1');
  });

  it('chip da refeição: "parcial · N itens sem valor"; sem nada somado, só a contagem', () => {
    expect(textoDoChipSemValor(1, true)).toBe('parcial · 1 item sem valor');
    expect(textoDoChipSemValor(3, true)).toBe('parcial · 3 itens sem valor');
    expect(textoDoChipSemValor(2, false)).toBe('2 itens sem valor');
  });

  it('aponta só os itens da opção A sem valor', () => {
    const manual = { ...novoItem(), uid: 'm', nome: 'Item manual' };
    const comValor = { ...recalcularItem({ ...novoItem(pao), uid: 'c', quantidade: 50, unidade: 'g' as const }, pao) };
    const c: ConteudoDieta = normalizarDieta({ refeicoes: [
      { uid: 'r1', nome: 'Café', opcoes: [{ uid: 'a', rotulo: 'A', itens: [comValor, manual] }, { uid: 'b', rotulo: 'B', itens: [{ ...manual, uid: 'x' }] }] },
    ] });
    expect(itensSemValorNoTotal(c)).toEqual([{ refeicaoUid: 'r1', itemUid: 'm', nome: 'Item manual', refeicao: 'Café', opcao: 'opção A' }]);
    expect(textoItensSemValor(1)).toBe('1 item da opção A sem kcal, proteína, carboidrato ou gordura');
    expect(textoItensSemValor(2)).toMatch(/^2 itens/);
  });
  it('valor ausente não leva unidade', () => {
    expect(textoDoMacro('Proteína', null, 'g')).toBe('Proteína —');
    expect(textoDoMacro('Proteína', 180.25, 'g')).toBe('Proteína 180,3 g');
  });
});

describe('kcal por refeição (Total do dia, 25/11)', () => {
  const comKcal = (uid: string, kcal: number | null): ItemDieta => ({ ...novoItem(), uid, nome: uid, kcal, proteina: 0, carboidrato: 0, gordura: 0 });
  const refeicao = (uid: string, a: ItemDieta[], b: ItemDieta[] = []): Refeicao => ({
    uid, nome: uid, horario: null, observacao: null, modoDePreparo: null,
    opcoes: [{ uid: `${uid}-a`, rotulo: 'A', itens: a }, ...(b.length ? [{ uid: `${uid}-b`, rotulo: 'B', itens: b }] : [])],
  });

  it('só a opção A, na ordem do dia, com a fração do total', () => {
    const linhas = kcalPorRefeicao([refeicao('cafe', [comKcal('p', 100)], [comKcal('x', 900)]), refeicao('almoco', [comKcal('a', 200), comKcal('f', 100)])]);
    expect(linhas).toMatchObject([{ uid: 'cafe', kcal: 100, fracao: 0.25, percentual: 25, parcial: false }, { uid: 'almoco', kcal: 300, fracao: 0.75, percentual: 75, parcial: false }]);
  });

  it('item sem kcal: a refeição só dele fica "—"; o total do dia é parcial, então nenhuma barra', () => {
    expect(kcalPorRefeicao([refeicao('cafe', [comKcal('p', 100)]), refeicao('almoco', [comKcal('m', null)])]))
      .toMatchObject([{ uid: 'cafe', kcal: 100, fracao: null, percentual: null, parcial: false }, { uid: 'almoco', kcal: null, fracao: null, percentual: null, parcial: false }]);
  });

  it('total 0 e refeição sem opção: sem fração', () => {
    expect(kcalPorRefeicao([refeicao('cafe', [comKcal('p', 0)]), { ...refeicao('vazia', []), opcoes: [] }]))
      .toMatchObject([{ uid: 'cafe', kcal: 0, fracao: null, percentual: null, parcial: false }, { uid: 'vazia', kcal: 0, fracao: null, percentual: null, parcial: false }]);
  });

  it('cada refeição traz os macros da opção A e a divisão das calorias (as partes da barra)', () => {
    const ovo: ItemDieta = { ...novoItem(), uid: 'o', nome: 'Ovo', kcal: 160, proteina: 10, carboidrato: 10, gordura: 8 };
    const [cafe] = kcalPorRefeicao([refeicao('cafe', [ovo]), refeicao('almoco', [comKcal('a', 340)])]);
    expect(cafe).toMatchObject({ kcal: 160, proteina: 10, carboidrato: 10, gordura: 8, percentual: 32 });
    // 40 + 40 + 72 = 152 kcal dos macros.
    expect(cafe.divisao?.proteina).toBeCloseTo(40 / 152);
    expect(cafe.divisao?.gordura).toBeCloseTo(72 / 152);
    expect(cafe.divisao?.parcial).toBe(false);
  });
});

describe('divisão das calorias (P e C × 4, G × 9)', () => {
  const total = (p: number | null, c: number | null, g: number | null, parcial: Partial<Record<'proteina' | 'carboidrato' | 'gordura', boolean>> = {}) =>
    ({ proteina: p, carboidrato: c, gordura: g, parcial: { kcal: false, proteina: false, carboidrato: false, gordura: false, ...parcial } });

  it('todos com valor: as partes somam 1 e não é parcial', () => {
    const d = divisaoDasCalorias(total(24, 47.1, 17.3))!;
    expect(d.proteina + d.carboidrato + d.gordura).toBeCloseTo(1);
    expect(percentuaisInteiros(d)).toEqual({ proteina: 22, carboidrato: 43, gordura: 35 });
    expect(d.parcial).toBe(false);
  });

  it('parte dos itens sem um macro, ou um macro sem nenhum valor: parcial', () => {
    expect(divisaoDasCalorias(total(10, 10, 5, { gordura: true }))?.parcial).toBe(true);
    const semGordura = divisaoDasCalorias(total(10, 30, null))!;
    expect(semGordura).toMatchObject({ proteina: 0.25, carboidrato: 0.75, gordura: 0, parcial: true });
  });

  it('nenhum macro com valor, ou todos 0: sem divisão', () => {
    expect(divisaoDasCalorias(total(null, null, null))).toBeNull();
    expect(divisaoDasCalorias(total(0, 0, 0))).toBeNull();
  });

  it('percentuais inteiros sempre somam 100 (maior resto)', () => {
    expect(percentuaisInteiros({ proteina: 1 / 3, carboidrato: 1 / 3, gordura: 1 / 3 })).toEqual({ proteina: 34, carboidrato: 33, gordura: 33 });
    expect(percentuaisInteiros({ proteina: 0.29, carboidrato: 0.355, gordura: 0.355 })).toEqual({ proteina: 29, carboidrato: 36, gordura: 35 });
    expect(percentuaisInteiros({ proteina: 0, carboidrato: 1, gordura: 0 })).toEqual({ proteina: 0, carboidrato: 100, gordura: 0 });
  });
});

describe('itens sem valor por campo (o "parcial" do Total da opção)', () => {
  const it_ = (nome: string, v: [number | null, number | null, number | null, number | null], fibra: number | null): ItemDieta =>
    ({ ...novoItem(), uid: nome, nome, kcal: v[0], proteina: v[1], carboidrato: v[2], gordura: v[3], fibra });

  it('todos com valor: nada', () => {
    expect(itensSemValorPorCampo([it_('Arroz', [130, 2.5, 28, 0.2], 1.6)])).toEqual([]);
    expect(textoDosItensSemValor([])).toBe('');
  });

  it('parte: os itens sem o mesmo conjunto de valores ficam juntos, na ordem, e o texto diz quais', () => {
    const grupos = itensSemValorPorCampo([
      it_('Queijo', [100, 7, 1, 8], null), it_('Frutas', [null, null, null, null], null), it_('Arroz', [130, 2.5, 28, 0.2], 1.6), it_('Banana', [90, 1, 23, 0.3], null),
    ]);
    expect(grupos).toEqual([
      { nomes: ['Queijo', 'Banana'], campos: ['fibra'] },
      { nomes: ['Frutas'], campos: ['kcal', 'proteina', 'carboidrato', 'gordura', 'fibra'] },
    ]);
    expect(textoDosItensSemValor(grupos)).toBe('Queijo e Banana sem fibra. Frutas sem kcal, proteína, carboidrato, gordura e fibra.');
  });

  it('nenhum com valor e item sem nome ("Item N")', () => {
    const grupos = itensSemValorPorCampo([it_('', [null, null, null, null], null), it_('Legumes', [null, null, null, null], null), it_('Chá', [null, null, null, null], null)]);
    expect(textoDosItensSemValor(grupos)).toBe('Item 1, Legumes e Chá sem kcal, proteína, carboidrato, gordura e fibra.');
  });
});

describe('modo de preparo da refeição (28/10)', () => {
  it('é opcional, vai até 2000 caracteres e o que só tem espaços não aparece', () => {
    expect(MODO_DE_PREPARO_MAXIMO).toBe(2000);
    expect(modoDePreparoValido(null)).toBe(true);
    expect(modoDePreparoValido('x'.repeat(2000))).toBe(true);
    expect(modoDePreparoValido('x'.repeat(2001))).toBe(false);
    expect(modoDePreparoParaMostrar('  \n ')).toBeNull();
    expect(modoDePreparoParaMostrar(undefined)).toBeNull();
    expect(modoDePreparoParaMostrar('Cozinhe.\nSirva.')).toBe('Cozinhe.\nSirva.');
  });

  it('a normalização guarda o texto com as quebras e preenche nulo quando falta', () => {
    const c = normalizarDieta({ refeicoes: [{ nome: 'Almoço', modoDePreparo: 'Linha 1\nLinha 2', opcoes: [] }, { nome: 'Jantar', opcoes: [] }] });
    expect(c.refeicoes[0].modoDePreparo).toBe('Linha 1\nLinha 2');
    expect(c.refeicoes[1].modoDePreparo).toBeNull();
    expect(novaRefeicao('Ceia').modoDePreparo).toBeNull();
  });

  it('a refeição pronta (receita) leva o modo de preparo para o plano', () => {
    const atual = normalizarDieta({ refeicoes: [] });
    const receita = { refeicoes: [{ uid: 'r', nome: 'Almoço', modoDePreparo: 'Asse por 20 min.', opcoes: [{ uid: 'o', rotulo: 'A', itens: [] }] }] };
    expect(aplicarReceitaDeDieta(atual, receita).refeicoes[0].modoDePreparo).toBe('Asse por 20 min.');
  });
});

describe('opções da refeição: só apresentação (28/10)', () => {
  it('o aluno lê que deve escolher uma, sem a palavra "equivalente"', () => {
    expect(textoEscolhaDasOpcoes(['A'])).toBeNull();
    expect(textoEscolhaDasOpcoes(['A', 'B'])).toBe('Escolha uma das opções: A ou B.');
    expect(textoEscolhaDasOpcoes(['A', 'B', 'C'])).toBe('Escolha uma das opções: A, B ou C.');
    expect(textoEscolhaDasOpcoes(['A', ' '])).toBe('Escolha uma das opções: A ou 2.');
    expect(textoEscolhaDasOpcoes(['A', 'B', 'C']) ?? '').not.toMatch(/equivalent/i);
  });
});

describe('reordenar as opções: a letra segue a posição (26/11)', () => {
  const opcao = (uid: string, rotulo: string, nItens = 0) => ({ uid, rotulo, itens: Array.from({ length: nItens }, (_, i) => ({ ...novoItem(), uid: `${uid}-${i}` })) });
  const tres = [opcao('x', 'A', 1), opcao('y', 'B', 2), opcao('z', 'C')];
  const ordem = (os: { uid: string; rotulo: string }[]) => os.map((o) => `${o.rotulo}:${o.uid}`).join(' ');

  it('letras pela posição; depois de F, o número; quem já está certo fica a mesma instância', () => {
    expect([0, 1, 5, 6].map(letraDaPosicao)).toEqual(['A', 'B', 'F', '7']);
    const r = reletrarOpcoes([opcao('x', 'A'), opcao('y', 'C')]);
    expect(ordem(r)).toBe('A:x B:y');
    expect(reletrarOpcoes(tres)[0]).toBe(tres[0]);
  });

  it('mover para o primeiro lugar: a B vira A e conta no total; os itens vão junto', () => {
    const m = moverOpcao(tres, 1, 0)!;
    expect(ordem(m.opcoes)).toBe('A:y B:x C:z');
    expect(m.opcoes[0].itens).toBe(tres[1].itens);
    expect(m).toMatchObject({ uid: 'y', letraAntes: 'B', letraDepois: 'A', para: 0, novaPrimeira: 'B' });
    expect(avisoDaNovaOpcaoA(m.novaPrimeira!)).toBe('Opção B agora é a Opção A e conta no total do dia.');
  });

  it('a A sair do primeiro lugar também troca a que conta no total (aviso pela letra da nova primeira)', () => {
    const m = moverOpcao(tres, 0, 2)!;
    expect(ordem(m.opcoes)).toBe('A:y B:z C:x');
    expect(m.novaPrimeira).toBe('B');
    expect(anuncioDaOpcaoMovida(m)).toBe('Opção A movida para a posição 3: agora é a Opção C.');
  });

  it('mover sem mexer na primeira não avisa; o anúncio diz a posição e a letra novas', () => {
    const m = moverOpcao(tres, 2, 1)!;
    expect(ordem(m.opcoes)).toBe('A:x B:z C:y');
    expect(m.novaPrimeira).toBeNull();
    expect(anuncioDaOpcaoMovida(m)).toBe('Opção C movida para a posição 2: agora é a Opção B.');
  });

  it('nada muda (mesmo lugar, fora dos limites, uma opção só): nulo', () => {
    expect(moverOpcao(tres, 1, 1)).toBeNull();
    expect(moverOpcao(tres, 0, 3)).toBeNull();
    expect(moverOpcao(tres, -1, 0)).toBeNull();
    expect(moverOpcao([opcao('x', 'A')], 0, 0)).toBeNull();
  });

  it('letras fora da posição (opção excluída antes) passam a seguir a ordem ao mover', () => {
    const m = moverOpcao([opcao('x', 'A'), opcao('z', 'C'), opcao('w', 'D')], 2, 1)!;
    expect(ordem(m.opcoes)).toBe('A:x B:w C:z');
    expect(m.letraAntes).toBe('D');
  });

  it('rótulo padrão = letra A-F ou número (vazio volta a ser padrão); o resto é personalizado e fica como está', () => {
    expect(['A', 'F', '7', '12', ''].map(ehRotuloPadrao)).toEqual([true, true, true, true, true]);
    expect(['Opção Principal', 'Principal', 'G', 'AB', 'a'].map(ehRotuloPadrao)).toEqual([false, false, false, false, false]);
    expect([nomeDaOpcao('B'), nomeDaOpcao('Opção Principal'), opcaoNaFrase('B'), opcaoNaFrase('Opção Principal')])
      .toEqual(['Opção B', 'Opção Principal', 'opção B', 'opção Principal']);
  });

  it('totalDaOpcao: padrão diz "Total da opção A"; personalizado, "Total · <rótulo>"', () => {
    expect(['A', ' B ', '3'].map(totalDaOpcao)).toEqual(['Total da opção A', 'Total da opção B', 'Total da opção 3']);
    expect(totalDaOpcao('')).toBe('Total da opção');
    expect(['Opção Principal', ' Light ', 'a'].map(totalDaOpcao)).toEqual(['Total · Opção Principal', 'Total · Light', 'Total · a']);
  });

  it('opcaoDoTotalDoDia: padrão ou vazio = "opção A"; mesmo personalizado = o rótulo; mistura = "primeira opção"', () => {
    const r = (...rotulos: string[]): Refeicao => ({ uid: 'r', nome: 'R', horario: '', observacao: '', opcoes: rotulos.map((rotulo) => ({ uid: 'o', rotulo, itens: [] })) } as Refeicao);
    expect(opcaoDoTotalDoDia([r('A', 'B'), r('A')])).toEqual({ padrao: true, nome: 'opção A' });
    expect(opcaoDoTotalDoDia([r(''), r('1')])).toEqual({ padrao: true, nome: 'opção A' });
    expect(opcaoDoTotalDoDia([r('Principal', 'B'), r(' Principal ')])).toEqual({ padrao: false, nome: 'Principal' });
    expect(opcaoDoTotalDoDia([r('Principal'), r('Light')])).toEqual({ padrao: false, nome: 'primeira opção' });
    expect(opcaoDoTotalDoDia([r('Principal'), r('A')])).toEqual({ padrao: false, nome: 'primeira opção' });
    expect(opcaoDoTotalDoDia([r('Principal'), r()])).toEqual({ padrao: false, nome: 'Principal' }); // sem opção não conta
    expect(opcaoDoTotalDoDia([])).toEqual({ padrao: true, nome: 'opção A' });
  });

  it('descricaoDoTotalDoDia: a frase do editor segue o rótulo (padrão, mesmo personalizado, mistura)', () => {
    const r = (...rotulos: string[]): Refeicao => ({ uid: 'r', nome: 'R', horario: '', observacao: '', opcoes: rotulos.map((rotulo) => ({ uid: 'o', rotulo, itens: [] })) } as Refeicao);
    const fim = ' de cada refeição: as outras opções substituem a refeição e não entram no total.';
    expect(descricaoDoTotalDoDia([r('A', 'B'), r('A')])).toBe(`Soma só a opção A${fim}`);
    expect(descricaoDoTotalDoDia([r('Principal', 'B'), r('Principal')])).toBe(`Soma só · Principal${fim}`);
    expect(descricaoDoTotalDoDia([r('Principal'), r('Light')])).toBe(`Soma só · primeira opção${fim}`);
    expect(descricaoDoTotalDoDia([])).toBe(`Soma só a opção A${fim}`);
  });

  it('o personalizado não vira letra ao reordenar, e a instância continua a mesma', () => {
    const principal = opcao('p', 'Opção Principal', 1);
    const r = reletrarOpcoes([opcao('x', 'B'), principal, opcao('z', 'F')]);
    expect(ordem(r)).toBe('A:x Opção Principal:p C:z');
    expect(r[1]).toBe(principal);
  });

  it('mistura (A, "Principal", C): mover a C para o início reletra só as de rótulo padrão; o personalizado fica', () => {
    const mista = [opcao('x', 'A', 1), opcao('p', 'Principal', 1), opcao('z', 'C')];
    const m = moverOpcao(mista, 2, 0)!;
    expect(ordem(m.opcoes)).toBe('A:z B:x Principal:p');
    expect(m).toMatchObject({ uid: 'z', letraAntes: 'C', letraDepois: 'A', novaPrimeira: 'C' });
    expect(m.opcoes[2].itens).toBe(mista[1].itens);
  });

  it('personalizado movido: o rótulo fica, os textos não falam em letra e a posição 1 é a que conta no total do dia', () => {
    const tresMistas = [opcao('x', 'A', 1), opcao('p', 'Opção Principal', 1), opcao('z', 'C')];
    const m = moverOpcao(tresMistas, 1, 0)!;
    expect(ordem(m.opcoes)).toBe('Opção Principal:p B:x C:z');
    expect(m).toMatchObject({ letraAntes: 'Opção Principal', letraDepois: 'Opção Principal', novaPrimeira: 'Opção Principal' });
    expect(avisoDaNovaOpcaoA(m.novaPrimeira!)).toBe('Principal agora conta no total do dia.');
    expect(anuncioDaOpcaoMovida(m)).toBe('Principal movida para a posição 1.');
    // O total do dia é o da posição 1, seja qual for o rótulo.
    const dia = (opcoes: typeof tresMistas) => totalDoDia([{ uid: 'r', nome: 'R', horario: null, observacao: null, modoDePreparo: null, opcoes }]).kcal;
    const comKcal = (o: ReturnType<typeof opcao>, kcal: number) => ({ ...o, itens: o.itens.map((i) => ({ ...i, kcal })) });
    const base = [comKcal(tresMistas[0], 100), comKcal(tresMistas[1], 300), tresMistas[2]];
    expect(dia(base)).toBe(100);
    expect(dia(moverOpcao(base, 1, 0)!.opcoes)).toBe(300);
    // A padrão que passa para a frente de um personalizado continua falando em letra.
    const aposMover = moverOpcao([opcao('p', 'Opção Principal'), opcao('y', 'B')], 1, 0)!;
    expect(avisoDaNovaOpcaoA(aposMover.novaPrimeira!)).toBe('Opção B agora é a Opção A e conta no total do dia.');
    expect(ordem(aposMover.opcoes)).toBe('A:y Opção Principal:p');
    expect(anuncioDaOpcaoMovida(aposMover)).toBe('Opção B movida para a posição 1: agora é a Opção A.');
  });

  it('opção padrão que não muda de letra não diz "agora é" igual; "Escolha uma das opções" usa o nome curto do personalizado', () => {
    expect(anuncioDaOpcaoMovida({ letraAntes: 'A', letraDepois: 'A', para: 0 })).toBe('Opção A movida para a posição 1.');
    expect(textoEscolhaDasOpcoes(['Opção Principal', 'B'])).toBe('Escolha uma das opções: Principal ou B.');
  });

  it('nova opção e Desfazer seguem valendo com o personalizado: a nova ganha a letra da posição; o Desfazer devolve os rótulos de antes', () => {
    const base = [opcao('p', 'Opção Principal', 1), opcao('y', 'B', 1)];
    const nova = reletrarOpcoes([...base, novaOpcao(base)]);
    expect(nova.map((o) => o.rotulo)).toEqual(['Opção Principal', 'B', 'C']);
    const antes = base.map(({ uid, rotulo }) => ({ uid, rotulo }));
    const movidas = moverOpcao(base, 1, 0)!.opcoes;
    expect(ordem(restaurarOrdemDasOpcoes(movidas, antes))).toBe('Opção Principal:p B:y');
  });

  it('Desfazer: volta a ordem e as letras de antes pelo uid, com os itens de agora; nova vai ao fim, excluída não volta', () => {
    const antes = tres.map(({ uid, rotulo }) => ({ uid, rotulo }));
    const movidas = moverOpcao(tres, 1, 0)!.opcoes;
    const editadas = movidas.map((o) => (o.uid === 'x' ? { ...o, itens: [] } : o));
    const voltou = restaurarOrdemDasOpcoes(editadas, antes);
    expect(ordem(voltou)).toBe('A:x B:y C:z');
    expect(voltou[0].itens).toEqual([]);
    const comNovaSemZ = [...editadas.filter((o) => o.uid !== 'z'), opcao('n', 'D')];
    expect(ordem(restaurarOrdemDasOpcoes(comNovaSemZ, antes))).toBe('A:x B:y D:n');
  });
});

describe('comNomesPadrao (C57)', () => {
  it('nome vazio ou só com espaços vira "Refeição N" (posição + 1); o que tem nome fica', () => {
    const c = normalizarDieta({ refeicoes: [{ nome: '', opcoes: [] }, { nome: 'Almoço', opcoes: [] }, { nome: '   ', opcoes: [] }] });
    expect(comNomesPadrao(c).refeicoes.map((r) => r.nome)).toEqual(['Refeição 1', 'Almoço', 'Refeição 3']);
  });

  it('sem nada a preencher devolve o mesmo conteúdo, sem tocar nas outras refeições', () => {
    const c = normalizarDieta({ refeicoes: [{ nome: 'Almoço', opcoes: [] }] });
    expect(comNomesPadrao(c)).toBe(c);
    const d = normalizarDieta({ refeicoes: [{ nome: 'Café', opcoes: [] }, { nome: '', opcoes: [] }] });
    expect(comNomesPadrao(d).refeicoes[0]).toBe(d.refeicoes[0]);
    expect(comNomesPadrao(normalizarDieta({ refeicoes: [] })).refeicoes).toEqual([]);
  });
});

describe('variações por dia da semana: normalizarDieta e receita', () => {
  const refeicao = (uid: string, nome = 'Almoço') => ({ uid, nome, opcoes: [{ uid: `o${uid}`, rotulo: 'A', itens: [{ uid: `i${uid}`, nome: 'Arroz (fictício)', kcal: 10 }] }] });

  it('preserva as variações com dias, rótulo e refeições; sem o campo vira lista vazia', () => {
    const c = normalizarDieta({ variacoes: [{ uid: 'v1', rotulo: 'Carbo alto', dias: [3, 1, 5], refeicoes: [refeicao('r1')] }] });
    expect(c.variacoes).toHaveLength(1);
    expect(c.variacoes[0]).toMatchObject({ uid: 'v1', rotulo: 'Carbo alto', dias: [1, 3, 5] });
    expect(c.variacoes[0].refeicoes[0].opcoes[0].itens[0]).toMatchObject({ nome: 'Arroz (fictício)', kcal: 10, quantidade: null });
    expect(normalizarDieta({}).variacoes).toEqual([]);
    expect(normalizarDieta(null).variacoes).toEqual([]);
  });

  it('aguenta variações malformadas sem quebrar (tela offline)', () => {
    expect(normalizarDieta({ variacoes: null }).variacoes).toEqual([]);
    expect(normalizarDieta({ variacoes: 'x' }).variacoes).toEqual([]);
    const c = normalizarDieta({ variacoes: [null, 3, { rotulo: null, dias: [0, 8, 2.5, '3', 4, 4, 7], refeicoes: null }, { dias: 'seg', refeicoes: [null, refeicao('r')] }] });
    expect(c.variacoes).toHaveLength(2);
    expect(c.variacoes[0]).toMatchObject({ uid: 'uid', rotulo: '', dias: [4, 7], refeicoes: [] });
    expect(c.variacoes[1].dias).toEqual([]);
    expect(c.variacoes[1].refeicoes).toHaveLength(1);
  });

  it('refeições da raiz nulas ou não-lista não quebram', () => {
    expect(normalizarDieta({ refeicoes: null }).refeicoes).toEqual([]);
    expect(normalizarDieta({ refeicoes: [null, refeicao('r')] }).refeicoes).toHaveLength(1);
  });

  it('aplicar a receita troca raiz e variações juntas, com uids novos', () => {
    const atual = normalizarDieta({ refeicoes: [], variacoes: [{ uid: 'antiga', rotulo: 'Antiga', dias: [1], refeicoes: [refeicao('x')] }] });
    const daReceita = aplicarReceitaDeDieta(atual, { refeicoes: [refeicao('r')] });
    expect(daReceita.variacoes).toEqual([]);
    expect(daReceita.refeicoes).toHaveLength(1);
    const comVariacoes = aplicarReceitaDeDieta(normalizarDieta({ refeicoes: [refeicao('r')] }), { variacoes: [{ uid: 'v', rotulo: 'Zero carbo', dias: [2, 4], refeicoes: [refeicao('z')] }] });
    expect(comVariacoes.refeicoes).toEqual([]);
    expect(comVariacoes.variacoes[0]).toMatchObject({ uid: 'uid', rotulo: 'Zero carbo', dias: [2, 4] });
  });

  it('total e itens sem valor aceitam a lista de refeições de uma variação', () => {
    const c = normalizarDieta({ variacoes: [{ uid: 'v', rotulo: 'A', dias: [1], refeicoes: [refeicao('r')] }] });
    expect(totalDoDia(c.variacoes[0].refeicoes)).toMatchObject({ kcal: 10, proteina: null }); // só o macro que falta fica "—"
    expect(itensSemValorNoTotal(c.variacoes[0].refeicoes)).toEqual([{ refeicaoUid: 'r', itemUid: 'ir', nome: 'Arroz (fictício)', refeicao: 'Almoço', opcao: null }]);
  });

  it('comNomesPadrao também preenche o nome das refeições das variações', () => {
    const c = normalizarDieta({ variacoes: [{ uid: 'v', rotulo: 'A', dias: [1], refeicoes: [refeicao('r', ''), refeicao('s', 'Jantar')] }] });
    expect(comNomesPadrao(c).variacoes[0].refeicoes.map((r) => r.nome)).toEqual(['Refeição 1', 'Jantar']);
    const ok = normalizarDieta({ variacoes: [{ uid: 'v', rotulo: 'A', dias: [1], refeicoes: [refeicao('r')] }] });
    expect(comNomesPadrao(ok)).toBe(ok);
  });
});

describe('trocar alimento (C56)', () => {
  const arroz: Alimento = { ...pao, id: 'arroz', nome: 'Arroz fictício', kcal: 128, proteina: 2.5, carboidrato: 28, gordura: 0.2, gramasPorUnidade: null };
  const item = (uid: string, quantidade: number | null = 50, unidade: ItemDieta['unidade'] = 'g'): ItemDieta =>
    ({ ...novoItem(pao), uid, quantidade, unidade, fatorCorrecao: 1.1, fatorCoccao: 2 });

  it('mantém uid, quantidade e unidade e recalcula pelo novo alimento', () => {
    const trocado = trocarAlimento(item('i2'), arroz);
    expect(trocado).toMatchObject({ uid: 'i2', alimentoId: 'arroz', nome: 'Arroz fictício', quantidade: 50, unidade: 'g', manual: false, kcal: 64, proteina: 1.25, carboidrato: 14, gordura: 0.1 });
    expect(trocado).toMatchObject({ fatorCorrecao: null, fatorCoccao: null });
  });

  it('unidade que não converte para o novo alimento deixa o valor vazio ("—"), sem inventar gramas', () => {
    const trocado = trocarAlimento(item('i2', 2, 'un'), arroz);
    expect(trocado).toMatchObject({ quantidade: 2, unidade: 'un', kcal: null, proteina: null, carboidrato: null, gordura: null });
  });

  it('nas refeições, troca só o item do uid, no mesmo lugar', () => {
    const r = novaRefeicao('Almoço');
    const refeicoes = [{ ...r, opcoes: [{ ...r.opcoes[0], itens: [item('i1'), item('i2'), item('i3')] }] }];
    const depois = trocarAlimentoNasRefeicoes(refeicoes, 'i2', arroz);
    expect(depois[0].opcoes[0].itens.map((i) => [i.uid, i.nome])).toEqual([['i1', pao.nome], ['i2', 'Arroz fictício'], ['i3', pao.nome]]);
    expect(depois[0].opcoes[0].itens[0]).toBe(refeicoes[0].opcoes[0].itens[0]);
  });
});

describe('observação do alimento (lote 30/11)', () => {
  it('limite de 300 contado depois de aparar; vazio é válido', () => {
    expect(OBSERVACAO_DO_ITEM_MAXIMO).toBe(300);
    expect(observacaoDoItemValida(null)).toBe(true);
    expect(observacaoDoItemValida('x'.repeat(300))).toBe(true);
    expect(observacaoDoItemValida(`  ${'x'.repeat(300)}  `)).toBe(true);
    expect(observacaoDoItemValida('x'.repeat(301))).toBe(false);
    expect(erroDaObservacaoDoItem('x'.repeat(300))).toBeNull();
    expect(erroDaObservacaoDoItem('x'.repeat(301))).toBe('Passou do limite: use até 300 caracteres.');
  });

  it('normalizar apara e transforma vazio em nulo, como a API', () => {
    expect(normalizarObservacaoDoItem('  sem casca  ')).toBe('sem casca');
    expect(normalizarObservacaoDoItem('   ')).toBeNull();
    expect(normalizarObservacaoDoItem('')).toBeNull();
    expect(normalizarObservacaoDoItem(undefined)).toBeNull();
  });

  it('normalizarDieta mantém a observação do item e lê ausente (versão antiga) como nula', () => {
    const c = normalizarDieta({ refeicoes: [{ uid: 'r', nome: 'Café', opcoes: [{ uid: 'a', rotulo: 'A', itens: [
      { uid: 'i1', alimentoId: 'p', nome: 'Pão', quantidade: 50, unidade: 'g', observacao: 'Sem casca' },
      { uid: 'i2', alimentoId: 'p', nome: 'Pão', quantidade: 50, unidade: 'g' },
    ] }] }] });
    expect(c.refeicoes[0].opcoes[0].itens.map((i) => i.observacao)).toEqual(['Sem casca', null]);
  });

  it('trocar o alimento e mudar a quantidade preservam a observação', () => {
    const item = { ...novoItem(pao), observacao: 'Sem casca' };
    expect(recalcularItem({ ...item, quantidade: 30 }, pao).observacao).toBe('Sem casca');
    expect(trocarAlimento(item, { ...pao, id: 'arroz', nome: 'Arroz fictício' }).observacao).toBe('Sem casca');
  });
});

describe('moverAlimentoParaRefeicao', () => {
  const item = (uid: string) => ({ uid, nome: uid, quantidade: 100, kcal: 10, substitutos: [] });
  const refeicao = (uid: string, ...opcoes: string[][]) => ({ uid, opcoes: opcoes.map((itens, i) => ({ uid: `${uid}-${i}`, itens: itens.map(item) })) }) as unknown as Refeicao;
  const uidsDe = (r: Refeicao) => r.opcoes.map((o) => o.itens.map((x) => x.uid));

  it('sai da opção em que está e entra no fim da primeira opção da outra, sem recalcular', () => {
    const lista = [refeicao('cafe', ['pao'], ['ovo', 'aveia']), refeicao('almoco', ['arroz'], ['batata']), refeicao('jantar', [])];
    const nova = moverAlimentoParaRefeicao(lista, 'ovo', 'almoco');
    expect(uidsDe(nova[0])).toEqual([['pao'], ['aveia']]);
    expect(uidsDe(nova[1])).toEqual([['arroz', 'ovo'], ['batata']]);
    expect(nova[1].opcoes[0].itens[1]).toBe(lista[0].opcoes[1].itens[0]);
    expect(nova[2]).toBe(lista[2]);
  });

  it('mesma refeição, alimento ou destino inexistente: a mesma lista', () => {
    const lista = [refeicao('cafe', ['pao']), refeicao('almoco', ['arroz'])];
    expect(moverAlimentoParaRefeicao(lista, 'pao', 'cafe')).toBe(lista);
    expect(moverAlimentoParaRefeicao(lista, 'sumiu', 'almoco')).toBe(lista);
    expect(moverAlimentoParaRefeicao(lista, 'pao', 'sumiu')).toBe(lista);
  });
});
