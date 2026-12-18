import type { AlimentoMarcado, ItemDieta, MarcacaoDoDia, Refeicao } from '../api/tipos';
import {
  adesaoDaDieta, alternarItem, alternarRefeicaoInteira, barraDoDia, diaDaMarcacao, estadoDaRefeicao, horaEmBrasilia, planejadoDoDia,
  proteinaDoDia, queFaltou, refeicoesFeitas, textoDoQueFaltou, valoresMarcados,
} from './marcacaoDaDieta';

/** Dados fictícios. */
const item = (uid: string, nome: string, quantidade: number, kcal: number, proteina: number): ItemDieta => ({
  uid, alimentoId: null, nome, quantidade, unidade: 'g', kcal, proteina, carboidrato: 10, gordura: 1, manual: false,
});
const refeicao = (uid: string, nome: string, horario: string | null, itens: ItemDieta[], segunda?: ItemDieta[]): Refeicao => ({
  uid, nome, horario, observacao: null, modoDePreparo: null,
  opcoes: [{ uid: `${uid}-a`, rotulo: 'A', itens }, ...(segunda ? [{ uid: `${uid}-b`, rotulo: 'B', itens: segunda }] : [])],
});
const CAFE = refeicao('r1', 'Café', '07:00', [item('i1', 'Pão', 50, 130, 4), item('i2', 'Ovo', 100, 150, 13)]);
const ALMOCO = refeicao('r2', 'Almoço', '12:00', [item('i3', 'Arroz', 150, 200, 4), item('i4', 'Frango', 120, 190, 30), item('i5', 'Banana', 120, 100, 1)], [item('i6', 'Macarrão', 200, 300, 8)]);
const DIA = [CAFE, ALMOCO];

describe('marcação da dieta', () => {
  it('marcar e desmarcar o item (toque de novo), guardando os valores do momento', () => {
    const um = alternarItem([], 'r1', 'r1-a', CAFE.opcoes[0].itens[0]);
    expect(um).toEqual([expect.objectContaining({ itemUid: 'i1', kcal: 130, proteina: 4, substituto: null })]);
    expect(alternarItem(um, 'r1', 'r1-a', CAFE.opcoes[0].itens[0])).toEqual([]);
  });

  it('"Comi o substituto" soma com os valores do substituto, não os do original, e registra qual foi', () => {
    const sub = { alimentoId: 'm', nome: 'Macarrão', quantidade: 110, unidade: 'g' as const, kcal: 154, proteina: 5, carboidrato: 30, gordura: 1 };
    const [m] = alternarItem([], 'r2', 'r2-a', ALMOCO.opcoes[0].itens[0], sub);
    expect(m).toMatchObject({ kcal: 154, proteina: 5, substituto: { nome: 'Macarrão', quantidade: 110, kcal: 154 } });
    expect(valoresMarcados([m]).kcal).toBe(154);
  });

  it('refeição inteira marca o que falta; com tudo marcado, o mesmo botão desmarca', () => {
    const parte = alternarItem([], 'r2', 'r2-a', ALMOCO.opcoes[0].itens[0]);
    const todos = alternarRefeicaoInteira(parte, 'r2', ALMOCO.opcoes[0]);
    expect(todos).toHaveLength(3);
    expect(estadoDaRefeicao(ALMOCO, todos)).toMatchObject({ situacao: 'feita', marcados: 3, total: 3 });
    expect(alternarRefeicaoInteira(todos, 'r2', ALMOCO.opcoes[0])).toEqual([]);
  });

  it('em parte: "2 de 3"; sem marcação: nenhuma; a opção é a de mais marcados', () => {
    expect(estadoDaRefeicao(ALMOCO, [])).toMatchObject({ situacao: 'nenhuma', marcados: 0, total: 3, opcaoUid: null });
    let m: AlimentoMarcado[] = [];
    for (const i of ALMOCO.opcoes[0].itens.slice(0, 2)) m = alternarItem(m, 'r2', 'r2-a', i);
    expect(estadoDaRefeicao(ALMOCO, m)).toMatchObject({ situacao: 'parte', marcados: 2, total: 3, opcaoUid: 'r2-a' });
    // Comeu a opção B inteira (1 item): a refeição está feita pela B.
    const b = alternarItem([], 'r2', 'r2-b', ALMOCO.opcoes[1].itens[0]);
    expect(estadoDaRefeicao(ALMOCO, b)).toMatchObject({ situacao: 'feita', total: 1, opcaoUid: 'r2-b' });
  });

  it('"3 de 5 refeições" conta as feitas', () => {
    const m = alternarRefeicaoInteira([], 'r1', CAFE.opcoes[0]);
    expect(refeicoesFeitas(DIA, m)).toEqual({ feitas: 1, total: 2 });
  });

  it('barra: um bloco por refeição marcada, na ordem do dia; em parte entra só com o marcado; o que falta', () => {
    // Planejado: café 280 + almoço (1ª opção) 490 = 770.
    expect(planejadoDoDia(DIA).kcal).toBe(770);
    let m = alternarRefeicaoInteira([], 'r1', CAFE.opcoes[0]);
    m = alternarItem(m, 'r2', 'r2-a', ALMOCO.opcoes[0].itens[0]);
    const barra = barraDoDia(DIA, m);
    expect(barra.blocos).toEqual([{ refeicaoUid: 'r1', nome: 'Café', kcal: 280 }, { refeicaoUid: 'r2', nome: 'Almoço', kcal: 200 }]);
    expect(barra).toMatchObject({ kcal: 480, meta: 770, faltam: 290, excedente: 0 });
  });

  it('passou da meta: o excedente aparece e nada falta', () => {
    let m = alternarRefeicaoInteira([], 'r1', CAFE.opcoes[0]);
    m = alternarRefeicaoInteira(m, 'r2', ALMOCO.opcoes[0]);
    m = alternarItem(m, 'r2', 'r2-b', ALMOCO.opcoes[1].itens[0]); // comeu também a opção B
    expect(barraDoDia(DIA, m)).toMatchObject({ kcal: 1070, meta: 770, faltam: 0, excedente: 300 });
  });

  it('dia sem marcação: barra vazia, tudo por faltar', () => {
    expect(barraDoDia(DIA, [])).toEqual({ kcal: 0, meta: 770, faltam: 770, excedente: 0, blocos: [] });
  });

  it('proteína marcada, a meta e o que falta', () => {
    const m = alternarItem([], 'r1', 'r1-a', CAFE.opcoes[0].itens[1]);
    expect(proteinaDoDia(DIA, m)).toEqual({ marcada: 13, meta: 52, faltam: 39 });
  });

  it('o dia vira à meia-noite de Brasília, não à do aparelho', () => {
    // 02:30 UTC de 19/12 ainda é 23:30 de 18/12 em Brasília.
    expect(diaDaMarcacao(new Date('2026-12-19T02:30:00Z'))).toBe('2026-12-18');
    expect(diaDaMarcacao(new Date('2026-12-19T03:00:00Z'))).toBe('2026-12-19');
    expect(horaEmBrasilia(new Date('2026-12-19T02:30:00Z'))).toBe('23:30');
  });

  it('o que faltou: refeições de horário passado, sem tom de bronca; some ao marcar', () => {
    const meioDia = new Date('2026-12-18T16:00:00Z'); // 13:00 em Brasília
    const faltou = queFaltou(DIA, [], meioDia);
    expect(faltou.map((f) => f.numero)).toEqual([1, 2]);
    expect(textoDoQueFaltou(faltou[0])).toBe('Faltou da refeição 1: Pão · 50 g; Ovo · 100 g');
    // Marcou o café inteiro: some o do café; o almoço (12:00, já passou) continua.
    const m = alternarRefeicaoInteira([], 'r1', CAFE.opcoes[0]);
    expect(queFaltou(DIA, m, meioDia).map((f) => f.numero)).toEqual([2]);
    // Antes do horário do almoço, ele ainda não "faltou".
    expect(queFaltou(DIA, m, new Date('2026-12-18T14:00:00Z')).map((f) => f.numero)).toEqual([]);
    // Parte do almoço marcada: só o que falta aparece.
    const parte = alternarItem(m, 'r2', 'r2-a', ALMOCO.opcoes[0].itens[0]);
    expect(queFaltou(DIA, parte, meioDia)[0].itens.map((i) => i.nome)).toEqual(['Frango', 'Banana']);
  });

  it('refeição sem horário: anterior é a que vem antes da última com marcação', () => {
    const sem = [refeicao('a', 'A', null, [item('x', 'X', 10, 10, 1)]), refeicao('b', 'B', null, [item('y', 'Y', 10, 10, 1)])];
    const m = alternarItem([], 'b', 'b-a', sem[1].opcoes[0].itens[0]);
    expect(queFaltou(sem, m, new Date()).map((f) => f.numero)).toEqual([1]);
    expect(queFaltou(sem, [], new Date())).toEqual([]);
  });
});

describe('adesão da dieta na semana (ficha do treinador)', () => {
  const marcadoDe = (refeicaoUid: string, n: number): AlimentoMarcado[] =>
    Array.from({ length: n }, (_, i) => ({ refeicaoUid, opcaoUid: `${refeicaoUid}-a`, itemUid: `i${i}`, kcal: 1, proteina: 1, carboidrato: 1, gordura: 1, substituto: null }));
  const dia = (data: string, cafe: number, almoco: number): MarcacaoDoDia => ({
    data, marcados: [...marcadoDe('r1', cafe), ...marcadoDe('r2', almoco)],
    refeicoes: [{ uid: 'r1', nome: 'Café', itens: 2 }, { uid: 'r2', nome: 'Almoço', itens: 3 }],
  });

  it('aluno com a marcação desligada é "não usa", nunca 0%', () => {
    expect(adesaoDaDieta(false, [dia('2026-12-17', 2, 3)])).toEqual({ usa: false });
  });

  it('ligada e sem nenhum dia marcado: sem dados (nunca 0%)', () => {
    expect(adesaoDaDieta(true, [])).toEqual({ usa: true, semDados: true });
    expect(adesaoDaDieta(true, [{ data: '2026-12-17', marcados: [], refeicoes: [] }])).toEqual({ usa: true, semDados: true });
  });

  it('percentual dos alimentos marcados e as refeições "em parte" mais frequentes', () => {
    const r = adesaoDaDieta(true, [dia('2026-12-16', 2, 3), dia('2026-12-17', 1, 3), dia('2026-12-18', 1, 2)]);
    // 15 planejados (3 dias × 5), marcados: 5 + 4 + 3 = 12 → 80%.
    expect(r).toEqual({ usa: true, semDados: false, percentual: 80, diasComMarcacao: 3, emParte: [{ nome: 'Café', dias: 2 }, { nome: 'Almoço', dias: 1 }] });
  });

  it('marcar além do planejado (outra opção) não passa de 100%', () => {
    const r = adesaoDaDieta(true, [dia('2026-12-18', 5, 5)]);
    expect(r).toMatchObject({ percentual: 100 });
  });
});
