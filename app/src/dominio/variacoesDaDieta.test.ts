import type { ConteudoDieta, ItemDieta, Refeicao } from '../api/tipos';
import { normalizarDieta } from './dieta';
import { localizar, uidsComProblema } from './caminhos';
import {
  criarVariacoes, diaDeHojeEmBrasilia, diasSemVariacao, dividirPorDia, duplicarVariacao, excluirVariacao,
  LIMITE_DE_VARIACOES, moverVariacao, mudarRefeicoesDaSecao, novaVariacao, passarDia, herdeiraDosDias, refeicoesDaSecao, refeicoesDoDia, renomearVariacao, ROTULO_MAXIMO,
  secoesDaDieta, soAVariacao, textoDosDiasCurtos, totalDaSemana, usarEmTodosOsDias, variacaoAberta, variacaoDoDia, variacaoMostrada,
} from './variacoesDaDieta';

let mockProximo = 0;
jest.mock('./uid', () => ({ novoUid: () => `novo-${++mockProximo}` }));

const refeicao = (uid: string): Refeicao => ({
  uid, nome: `Refeição ${uid}`, horario: null, observacao: null, modoDePreparo: null,
  opcoes: [{ uid: `o-${uid}`, rotulo: 'A', itens: [{ uid: `i-${uid}`, alimentoId: null, nome: 'Item (fictício)', quantidade: 1, unidade: 'g', kcal: 1, proteina: 1, carboidrato: 1, gordura: 1, manual: true }] }],
});

const raiz = (): ConteudoDieta => ({ ...normalizarDieta(null), refeicoes: [refeicao('raiz')] });
const duas = (): ConteudoDieta => ({
  ...normalizarDieta(null),
  variacoes: [
    { uid: 'alto', rotulo: 'Dia de carbo alto', dias: [1, 3, 5, 7], refeicoes: [refeicao('a')] },
    { uid: 'zero', rotulo: 'Zero carbo', dias: [2, 4, 6], refeicoes: [refeicao('z')] },
  ],
});

beforeEach(() => { mockProximo = 0; });

describe('qual variação vale em cada dia', () => {
  it('sem variações a raiz vale nos 7 dias e nenhuma variação é inventada', () => {
    const c = raiz();
    for (let dia = 1; dia <= 7; dia++) {
      expect(refeicoesDoDia(c, dia)).toBe(c.refeicoes);
      expect(variacaoDoDia(c, dia)).toBeNull();
    }
    expect(diasSemVariacao(c)).toEqual([]);
  });

  it('o dia certo cai na variação certa', () => {
    const c = duas();
    expect(variacaoDoDia(c, 1)?.uid).toBe('alto');
    expect(variacaoDoDia(c, 4)?.uid).toBe('zero');
    expect(refeicoesDoDia(c, 7)[0].uid).toBe('a');
    expect(refeicoesDoDia(c, 6)[0].uid).toBe('z');
  });

  it('dia descoberto não tem variação nem refeições (e a raiz não entra)', () => {
    const c = duas();
    c.variacoes[1].dias = [2, 4];
    expect(variacaoDoDia(c, 6)).toBeNull();
    expect(refeicoesDoDia(c, 6)).toEqual([]);
    expect(diasSemVariacao(c)).toEqual([6]);
  });

  it('variacaoMostrada: a escolhida à mão vale; senão a de hoje; dia sem dieta marcada não mostra variação nenhuma', () => {
    const c = duas();
    c.variacoes[1].dias = [2, 4];
    expect(variacaoMostrada(c, null, 1)?.uid).toBe('alto');
    expect(variacaoMostrada(c, 'zero', 1)?.uid).toBe('zero');
    expect(variacaoMostrada(c, 'sumiu', 2)?.uid).toBe('zero');
    // Sábado (6) está descoberto: nada de cair na primeira variação.
    expect(variacaoMostrada(c, null, 6)).toBeNull();
    expect(variacaoMostrada(c, 'alto', 6)?.uid).toBe('alto');
    expect(variacaoMostrada(raiz(), null, 6)).toBeNull();
  });

  it('soAVariacao: só a do uid; sem uid, uid que sumiu ou sem variações devolve a própria dieta', () => {
    const c = duas();
    expect(soAVariacao(c, 'zero').variacoes.map((v) => v.uid)).toEqual(['zero']);
    expect(soAVariacao(c, null)).toBe(c);
    expect(soAVariacao(c, 'sumiu')).toBe(c);
    expect(soAVariacao(raiz(), 'zero').refeicoes).toHaveLength(1);
  });

  it('secoesDaDieta: uma seção com os 7 dias sem variações; uma por variação com elas', () => {
    expect(secoesDaDieta(raiz())).toEqual([{ uid: null, rotulo: null, dias: [1, 2, 3, 4, 5, 6, 7], refeicoes: raiz().refeicoes }]);
    expect(secoesDaDieta(duas()).map((s) => [s.uid, s.rotulo, s.dias])).toEqual([
      ['alto', 'Dia de carbo alto', [1, 3, 5, 7]],
      ['zero', 'Zero carbo', [2, 4, 6]],
    ]);
  });
});

describe('passarDia', () => {
  it('o dia sai da outra variação e entra nesta; passar de volta desfaz; nenhum dia fica sem variação', () => {
    const c = passarDia(duas(), 'zero', 1);
    expect(c.variacoes[0].dias).toEqual([3, 5, 7]);
    expect(c.variacoes[1].dias).toEqual([1, 2, 4, 6]);
    expect(diasSemVariacao(c)).toEqual([]);
    expect(passarDia(c, 'alto', 1).variacoes.map((v) => v.dias)).toEqual(duas().variacoes.map((v) => v.dias));
  });

  it('o dia que já é dela, uid desconhecido ou dia fora de 1 a 7 não muda nada', () => {
    const c = duas();
    expect(passarDia(c, 'alto', 1)).toBe(c);
    expect(passarDia(c, 'nao-existe', 1)).toBe(c);
    for (const dia of [0, 8, 1.5]) expect(passarDia(c, 'zero', dia)).toBe(c);
  });

  it('reordenar as variações não muda os dias de nenhuma', () => {
    const c = duas();
    const movida = moverVariacao(c, 0, 1);
    for (const v of c.variacoes) expect(movida.variacoes.find((x) => x.uid === v.uid)?.dias).toEqual(v.dias);
  });
});

describe('duplicarVariacao e criarVariacoes', () => {
  it('duplicar: logo depois, uids novos, dias vazios e rótulo "(cópia)"; a original não muda', () => {
    const c = duas();
    const d = duplicarVariacao(c, 'alto');
    expect(d.variacoes.map((v) => v.uid)).toEqual(['alto', 'novo-1', 'zero']);
    const copia = d.variacoes[1];
    expect(copia).toMatchObject({ rotulo: 'Dia de carbo alto (cópia)', dias: [] });
    expect(copia.refeicoes[0].uid).not.toBe('a');
    expect(copia.refeicoes[0].opcoes[0].uid).not.toBe('o-a');
    expect(copia.refeicoes[0].opcoes[0].itens[0].uid).not.toBe('i-a');
    expect(copia.refeicoes[0].opcoes[0].itens[0].nome).toBe('Item (fictício)');
    expect(d.variacoes[0]).toBe(c.variacoes[0]);
    expect(copia.refeicoes[0]).not.toBe(c.variacoes[0].refeicoes[0]);
  });

  it('duplicar mantém o rótulo dentro de 40 caracteres e respeita o limite de 7 variações', () => {
    const c = duas();
    c.variacoes[0].rotulo = 'x'.repeat(ROTULO_MAXIMO);
    expect(duplicarVariacao(c, 'alto').variacoes[1].rotulo).toHaveLength(ROTULO_MAXIMO);
    let cheia = c;
    for (let i = c.variacoes.length; i < LIMITE_DE_VARIACOES; i++) cheia = duplicarVariacao(cheia, 'zero');
    expect(cheia.variacoes).toHaveLength(LIMITE_DE_VARIACOES);
    expect(duplicarVariacao(cheia, 'zero')).toBe(cheia);
    expect(duplicarVariacao(c, 'nao-existe')).toBe(c);
  });

  it('criar variações move a raiz para a variação 1 com os 7 dias e deixa a raiz vazia', () => {
    const c = criarVariacoes(raiz());
    expect(c.refeicoes).toEqual([]);
    expect(c.variacoes).toHaveLength(1);
    expect(c.variacoes[0]).toMatchObject({ rotulo: 'Variação 1', dias: [1, 2, 3, 4, 5, 6, 7] });
    expect(c.variacoes[0].refeicoes[0].uid).toBe('raiz');
    expect(diasSemVariacao(c)).toEqual([]);
    expect(criarVariacoes(c)).toBe(c);
  });
});

describe('dia de hoje em Brasília (relógio falso)', () => {
  // Brasília = UTC-3, sem horário de verão.
  it('23:59 e 00:01 de Brasília caem em dias diferentes, qualquer que seja o fuso do aparelho', () => {
    // 2026-11-16 é segunda-feira (1); 2026-11-17, terça (2).
    expect(diaDeHojeEmBrasilia(new Date('2026-11-17T02:59:00Z'))).toBe(1); // 23:59 de segunda em Brasília
    expect(diaDeHojeEmBrasilia(new Date('2026-11-17T03:01:00Z'))).toBe(2); // 00:01 de terça em Brasília
  });

  it('domingo vale 7 e a virada de domingo para segunda vale 7 e 1', () => {
    expect(diaDeHojeEmBrasilia(new Date('2026-11-22T12:00:00Z'))).toBe(7);
    expect(diaDeHojeEmBrasilia(new Date('2026-11-23T02:59:00Z'))).toBe(7);
    expect(diaDeHojeEmBrasilia(new Date('2026-11-23T03:01:00Z'))).toBe(1);
  });
});

describe('editor: a seção aberta (lente das refeições)', () => {
  const mais = (r: Refeicao[]) => [...r, refeicao('nova')];

  it('sem variações escreve só na raiz; com variações, só na variação do uid e nunca na raiz', () => {
    const r = raiz();
    expect(mudarRefeicoesDaSecao(r, null, mais).refeicoes.map((x) => x.uid)).toEqual(['raiz', 'nova']);
    const c = duas();
    const d = mudarRefeicoesDaSecao(c, 'zero', mais);
    expect(d.refeicoes).toEqual([]);
    expect(d.variacoes[0]).toBe(c.variacoes[0]);
    expect(d.variacoes[1].refeicoes.map((x) => x.uid)).toEqual(['z', 'nova']);
  });

  it('alvo que não existe mais não muda nada (uid sumido, nulo com variações, uid sem variações)', () => {
    const c = duas();
    expect(mudarRefeicoesDaSecao(c, 'sumiu', mais)).toBe(c);
    expect(mudarRefeicoesDaSecao(c, null, mais)).toBe(c);
    const r = raiz();
    expect(mudarRefeicoesDaSecao(r, 'alto', mais)).toBe(r);
  });

  it('lê as refeições da seção e abre a primeira variação quando o uid sumiu', () => {
    const c = duas();
    expect(refeicoesDaSecao(c, 'zero')[0].uid).toBe('z');
    expect(refeicoesDaSecao(c, null)).toEqual([]);
    expect(refeicoesDaSecao(raiz(), null)[0].uid).toBe('raiz');
    expect(variacaoAberta(c, 'zero')?.uid).toBe('zero');
    expect(variacaoAberta(c, 'sumiu')?.uid).toBe('alto');
    expect(variacaoAberta(raiz(), null)).toBeNull();
  });
});

describe('editor: criar, renomear, excluir e voltar à dieta sem variação', () => {
  it('criar variação: a dieta vira a Variação 1 com os 7 dias e nasce a Variação 2 sem dia, com uids novos', () => {
    const c = dividirPorDia(raiz());
    expect(c.refeicoes).toEqual([]);
    expect(c.variacoes.map((v) => [v.rotulo, v.dias])).toEqual([['Variação 1', [1, 2, 3, 4, 5, 6, 7]], ['Variação 2', []]]);
    expect(c.variacoes[1].refeicoes[0].uid).not.toBe('raiz');
    expect(dividirPorDia(c)).toBe(c);
  });

  it('renomear corta no limite; excluir passa os dias dela à primeira das outras e nunca tira a última', () => {
    const c = duas();
    expect(renomearVariacao(c, 'zero', 'x'.repeat(ROTULO_MAXIMO + 5)).variacoes[1].rotulo).toHaveLength(ROTULO_MAXIMO);
    expect(renomearVariacao(c, 'sumiu', 'Outro')).toBe(c);
    const sem = excluirVariacao(c, 'zero');
    expect(sem.variacoes.map((v) => v.uid)).toEqual(['alto']);
    expect(sem.variacoes[0].dias).toEqual([1, 2, 3, 4, 5, 6, 7]);
    expect(herdeiraDosDias(c, 'alto')?.uid).toBe('zero');
    expect(herdeiraDosDias(sem, 'alto')).toBeNull();
    expect(excluirVariacao(sem, 'alto')).toBe(sem);
  });

  it('usar em todos os dias: as refeições da variação voltam à raiz e as variações saem', () => {
    const c = usarEmTodosOsDias(duas(), 'zero');
    expect(c.variacoes).toEqual([]);
    expect(c.refeicoes.map((r) => r.uid)).toEqual(['z']);
    const d = duas();
    expect(usarEmTodosOsDias(d, 'sumiu')).toBe(d);
  });

  it('dias curtos em ordem, sem repetir', () => {
    expect(textoDosDiasCurtos([5, 1, 3, 3])).toBe('Seg, Qua e Sex');
    expect(textoDosDiasCurtos([7])).toBe('Dom');
    expect(textoDosDiasCurtos([])).toBe('Nenhum dia');
  });

  it('três ou mais dias seguidos viram faixa; dois, não', () => {
    expect(textoDosDiasCurtos([3, 4, 5])).toBe('Qua a Sex');
    expect(textoDosDiasCurtos([1, 2, 6, 7])).toBe('Seg, Ter, Sáb e Dom');
    expect(textoDosDiasCurtos([6, 1, 3, 4, 5])).toBe('Seg e Qua a Sáb');
    expect(textoDosDiasCurtos([1, 2, 3, 4, 5, 6, 7])).toBe('Seg a Dom');
  });

  it('nova variação: vazia no fim, com o primeiro "Variação N" livre; no limite ou sem variações, igual', () => {
    const c = novaVariacao(duas());
    expect(c.variacoes.at(-1)).toEqual({ uid: 'novo-1', rotulo: 'Variação 3', dias: [], refeicoes: [] });
    const comNome = renomearVariacao(duas(), 'zero', 'variação 3');
    expect(novaVariacao(comNome).variacoes.at(-1)?.rotulo).toBe('Variação 4');
    let cheia = duas();
    while (cheia.variacoes.length < LIMITE_DE_VARIACOES) cheia = novaVariacao(cheia);
    expect(novaVariacao(cheia)).toBe(cheia);
    const r = raiz();
    expect(novaVariacao(r)).toBe(r);
  });
});

describe('problemas da API dentro das variações', () => {
  it('o caminho leva o nome da variação e marca o uid dela e o da refeição', () => {
    const c = duas();
    expect(localizar(c, 'variacoes[1].refeicoes[0].nome')).toEqual({ texto: 'Zero carbo › Refeição z', uids: ['zero', 'z'] });
    expect(localizar(c, 'variacoes').texto).toBe('Variações');
    expect(uidsComProblema(c, ['variacoes[0].dias'])).toEqual(new Set(['alto']));
  });
});

describe('total da semana (12/12): a regra do Total do dia, dia a dia', () => {
  const item = (uid: string, kcal: number | null, fibra: number | null = null): ItemDieta =>
    ({ uid, alimentoId: null, nome: 'Item (fictício)', quantidade: 1, unidade: 'g', kcal, proteina: kcal === null ? null : 2, carboidrato: 3, gordura: 1, fibra, manual: true });

  it('mesma dieta todos os dias: o total do dia × 7, média por 7', () => {
    const r = totalDaSemana(raiz());
    expect(r.dias).toBe(7);
    expect([r.total.kcal, r.total.proteina, r.total.carboidrato, r.total.gordura]).toEqual([7, 7, 7, 7]);
  });

  it('dias diferentes: cada dia soma a variação dele; dia sem dieta não soma nem entra na média', () => {
    const c = duas();
    c.variacoes[0].refeicoes[0].opcoes[0].itens = [item('a1', 300)];
    c.variacoes[1].refeicoes[0].opcoes[0].itens = [item('z1', 100)];
    expect(totalDaSemana(c)).toMatchObject({ dias: 7, total: { kcal: 4 * 300 + 3 * 100 } });
    c.variacoes[1].dias = [2, 4];
    expect(totalDaSemana(c)).toMatchObject({ dias: 6, total: { kcal: 4 * 300 + 2 * 100 } });
  });

  it('opções A/B: só a opção A conta, como no Total do dia', () => {
    const c = raiz();
    c.refeicoes[0].opcoes = [{ uid: 'a', rotulo: 'A', itens: [item('a', 100)] }, { uid: 'b', rotulo: 'B', itens: [item('b', 900)] }];
    expect(totalDaSemana(c).total.kcal).toBe(700);
  });

  it('item sem valor fica de fora e marca "parcial"; fibra só com todos os itens fica completa', () => {
    const c = raiz();
    c.refeicoes[0].opcoes[0].itens = [item('a', 100, 5), item('b', null)];
    const { total } = totalDaSemana(c);
    expect(total.kcal).toBe(700);
    expect(total.parcial.kcal).toBe(true);
    expect(total.fibra).toBe(35);
    expect(total.fibraCompleta).toBe(false);
  });
});

describe('moverVariacao', () => {
  it('troca a ordem; o nome escrito fica', () => {
    const c = moverVariacao(duas(), 0, 1);
    expect(c.variacoes.map((v) => v.rotulo)).toEqual(['Zero carbo', 'Dia de carbo alto']);
  });

  it('o nome padrão acompanha a posição (o número do círculo)', () => {
    const padrao: ConteudoDieta = { ...duas(), variacoes: duas().variacoes.map((v, i) => ({ ...v, rotulo: `Variação ${i + 1}` })) };
    const c = moverVariacao(padrao, 1, 0);
    expect(c.variacoes.map((v) => [v.uid, v.rotulo])).toEqual([['zero', 'Variação 1'], ['alto', 'Variação 2']]);
  });

  it('fora dos limites devolve o mesmo conteúdo', () => {
    const c = duas();
    expect(moverVariacao(c, 0, 5)).toBe(c);
  });
});
