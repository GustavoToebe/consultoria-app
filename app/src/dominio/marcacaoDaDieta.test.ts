import type { ItemDieta, MarcacaoDoDia, Refeicao } from '../api/tipos';
import {
  adesaoDaDieta, alternarRefeicao, barraDoDia, detalheDoQueFaltou, diaDaMarcacao, horaEmBrasilia, linhasDoLembrete,
  marcadaDaRefeicao, nomeDaRefeicao, planejadoDoDia, proteinaDoDia, proximaParaMarcar, queFaltou, refeicoesDoDiaMarcado, refeicoesFeitas,
  textoDoQueFaltou, travaDoDia, marcadasDoRegistro, valoresMarcados,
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

describe('marcação da dieta por refeição', () => {
  it('toque marca a refeição com os valores da primeira opção; de novo, desmarca', () => {
    const um = alternarRefeicao([], CAFE);
    expect(um).toEqual([{ refeicaoUid: 'r1', kcal: 280, proteina: 17, carboidrato: 20, gordura: 2 }]);
    expect(marcadaDaRefeicao(ALMOCO).kcal).toBe(490);
    expect(alternarRefeicao(um, CAFE)).toEqual([]);
  });

  it('marcar uma não mexe nas outras e a ordem de marcação não importa', () => {
    const duas = alternarRefeicao(alternarRefeicao([], ALMOCO), CAFE);
    expect(duas.map((m) => m.refeicaoUid)).toEqual(['r2', 'r1']);
    expect(alternarRefeicao(duas, ALMOCO).map((m) => m.refeicaoUid)).toEqual(['r1']);
  });

  it('refeição sem itens não marca', () => {
    expect(alternarRefeicao([], refeicao('v', 'Vazia', null, []))).toEqual([]);
  });

  it('"3 de 5 refeições" conta as marcadas, entre as que têm item', () => {
    expect(refeicoesFeitas(DIA, alternarRefeicao([], CAFE))).toEqual({ feitas: 1, total: 2 });
    expect(refeicoesFeitas([...DIA, refeicao('v', 'Vazia', null, [])], [])).toEqual({ feitas: 0, total: 2 });
  });

  it('nome da refeição: o dela, ou "Refeição N" sem nome', () => {
    expect(nomeDaRefeicao(CAFE, 1)).toBe('Café');
    expect(nomeDaRefeicao({ nome: '  ' }, 4)).toBe('Refeição 4');
  });

  it('barra: um bloco por refeição marcada, na ordem do dia, com as kcal dela; o que falta', () => {
    expect(planejadoDoDia(DIA).kcal).toBe(770);
    const m = alternarRefeicao(alternarRefeicao([], ALMOCO), CAFE);
    const barra = barraDoDia(DIA, m);
    expect(barra.blocos).toEqual([{ refeicaoUid: 'r1', nome: 'Café', kcal: 280 }, { refeicaoUid: 'r2', nome: 'Almoço', kcal: 490 }]);
    expect(barra).toMatchObject({ kcal: 770, meta: 770, faltam: 0, excedente: 0 });
    expect(barraDoDia(DIA, alternarRefeicao([], CAFE))).toMatchObject({ kcal: 280, faltam: 490 });
  });

  it('os valores marcados são os do momento: republicar a dieta não muda o que já foi marcado', () => {
    const m = alternarRefeicao([], CAFE);
    const cafeNovo = refeicao('r1', 'Café', '07:00', [item('i1', 'Pão', 50, 500, 4)]);
    expect(barraDoDia([cafeNovo, ALMOCO], m).kcal).toBe(280);
  });

  it('refeição que saiu da dieta não entra na barra nem na proteína', () => {
    const m = alternarRefeicao(alternarRefeicao([], CAFE), ALMOCO);
    expect(barraDoDia([ALMOCO], m)).toMatchObject({ kcal: 490, blocos: [{ refeicaoUid: 'r2' }] });
    expect(proteinaDoDia([ALMOCO], m).marcada).toBe(35);
  });

  it('dia sem marcação: barra vazia, tudo por faltar', () => {
    expect(barraDoDia(DIA, [])).toEqual({ kcal: 0, meta: 770, faltam: 770, excedente: 0, blocos: [] });
  });

  it('kcal ausente na marcação não vira "—" nem NaN: soma zero', () => {
    const sem = refeicao('s', 'Sem kcal', null, [{ ...item('x', 'X', 10, 0, 0), kcal: null }]);
    expect(valoresMarcados(alternarRefeicao([], sem)).kcal).toBe(0);
    expect(barraDoDia([sem], alternarRefeicao([], sem)).blocos[0].kcal).toBe(0);
  });

  it('proteína marcada, a meta e o que falta', () => {
    expect(proteinaDoDia(DIA, alternarRefeicao([], CAFE))).toEqual({ marcada: 17, meta: 52, faltam: 35 });
  });

  it('o dia vira à meia-noite de Brasília, não à do aparelho', () => {
    expect(diaDaMarcacao(new Date('2026-12-19T02:30:00Z'))).toBe('2026-12-18');
    expect(diaDaMarcacao(new Date('2026-12-19T03:00:00Z'))).toBe('2026-12-19');
    expect(horaEmBrasilia(new Date('2026-12-19T02:30:00Z'))).toBe('23:30');
  });

  it('refeições do dia para a adesão: só as com item, com a contagem da primeira opção', () => {
    expect(refeicoesDoDiaMarcado([...DIA, refeicao('v', 'Vazia', null, [])])).toEqual([
      { uid: 'r1', nome: 'Café', itens: 2 }, { uid: 'r2', nome: 'Almoço', itens: 3 },
    ]);
  });
});

describe('o que faltou (lembrete por refeição)', () => {
  const meioDia = new Date('2026-12-18T16:00:00Z'); // 13:00 em Brasília

  it('as refeições de horário passado sem marcar, sem tom de bronca; marcar tira da lista', () => {
    const faltou = queFaltou(DIA, [], meioDia);
    expect(faltou.map((f) => f.numero)).toEqual([1, 2]);
    expect(textoDoQueFaltou(faltou[1])).toBe('Faltou: Almoço');
    expect(queFaltou(DIA, alternarRefeicao([], CAFE), meioDia).map((f) => f.numero)).toEqual([2]);
    expect(queFaltou(DIA, alternarRefeicao([], CAFE), new Date('2026-12-18T14:00:00Z'))).toEqual([]);
  });

  it('refeição sem nome vira "Refeição N"; a linha de baixo traz horário e kcal só quando a dieta mostra kcal', () => {
    const [f] = queFaltou([refeicao('x', '', '10:00', [item('a', 'A', 1, 466, 1)])], [], meioDia);
    expect(textoDoQueFaltou(f)).toBe('Faltou: Refeição 1');
    expect(detalheDoQueFaltou(f, true)).toBe('10:00 · 466 kcal');
    expect(detalheDoQueFaltou(f, false)).toBe('10:00');
    expect(detalheDoQueFaltou({ ...f, horario: null, kcal: null }, true)).toBe('');
  });

  it('sem horário: anterior é a que vem antes da última marcada', () => {
    const sem = [refeicao('a', 'A', null, [item('x', 'X', 10, 10, 1)]), refeicao('b', 'B', null, [item('y', 'Y', 10, 10, 1)])];
    expect(queFaltou(sem, alternarRefeicao([], sem[1]), new Date()).map((f) => f.numero)).toEqual([1]);
    expect(queFaltou(sem, [], new Date())).toEqual([]);
  });

  it('refeição sem itens nunca "falta"', () => {
    expect(queFaltou([refeicao('v', 'Vazia', '06:00', [])], [], meioDia)).toEqual([]);
  });

  it('no máximo 3 linhas e "e mais N"', () => {
    const f = (n: number) => ({ refeicaoUid: `r${n}`, numero: n, nome: `R${n}`, horario: null, kcal: null });
    expect(linhasDoLembrete([])).toEqual({ linhas: [], restantes: 0 });
    expect(linhasDoLembrete([f(1)])).toEqual({ linhas: [f(1)], restantes: 0 });
    expect(linhasDoLembrete([f(1), f(2), f(3), f(4)])).toEqual({ linhas: [f(1), f(2), f(3)], restantes: 1 });
  });
});

describe('a próxima refeição para marcar no Início', () => {
  it('a primeira com horário a partir de agora, com a kcal e o número dela', () => {
    expect(proximaParaMarcar(DIA, '06:00')).toMatchObject({ refeicaoUid: 'r1', nome: 'Café' });
    expect(proximaParaMarcar(DIA, '07:01')).toEqual({ refeicaoUid: 'r2', numero: 2, nome: 'Almoço', horario: '12:00', kcal: 490 });
  });

  it('passadas todas, sem horário ou sem item: nenhuma', () => {
    expect(proximaParaMarcar(DIA, '23:00')).toBeNull();
    expect(proximaParaMarcar([refeicao('s', 'Sem hora', null, CAFE.opcoes[0].itens)], '06:00')).toBeNull();
    expect(proximaParaMarcar([refeicao('v', 'Vazia', '08:00', []), ALMOCO], '06:00')).toBeNull();
  });
});

describe('adesão da dieta na semana (ficha do treinador, por refeição)', () => {
  const dia = (data: string, ...feitas: string[]): MarcacaoDoDia => ({
    data,
    refeicoesMarcadas: feitas.map((refeicaoUid) => ({ refeicaoUid, kcal: 1, proteina: 1, carboidrato: 1, gordura: 1 })),
    refeicoes: [{ uid: 'r1', nome: 'Café', itens: 2 }, { uid: 'r2', nome: 'Almoço', itens: 3 }, { uid: 'r3', nome: 'Jantar', itens: 3 }],
  });

  it('aluno com a marcação desligada é "não usa", nunca 0%', () => {
    expect(adesaoDaDieta(false, [dia('2026-12-17', 'r1')])).toEqual({ usa: false });
  });

  it('ligada e sem nenhum dia marcado: sem dados (nunca 0)', () => {
    expect(adesaoDaDieta(true, [])).toEqual({ usa: true, semDados: true });
    expect(adesaoDaDieta(true, [{ data: '2026-12-17', refeicoesMarcadas: [], refeicoes: [] }])).toEqual({ usa: true, semDados: true });
    // Dia com registro mas tudo desmarcado também não é dia marcado.
    expect(adesaoDaDieta(true, [dia('2026-12-17')])).toEqual({ usa: true, semDados: true });
  });

  it('"N de M refeições": marcadas ÷ planejadas, só nos dias com registro', () => {
    const r = adesaoDaDieta(true, [dia('2026-12-16', 'r1', 'r2', 'r3'), dia('2026-12-17', 'r1'), dia('2026-12-18', 'r2', 'r3')]);
    expect(r).toEqual({ usa: true, semDados: false, feitas: 6, planejadas: 9, diasComMarcacao: 3 });
  });

  it('marcada que a dieta daquele dia não pedia (saiu da dieta) não passa de 100%', () => {
    const d = { ...dia('2026-12-18', 'r1', 'r2', 'r3'), refeicoes: [{ uid: 'r1', nome: 'Café', itens: 2 }] };
    expect(adesaoDaDieta(true, [d])).toMatchObject({ feitas: 1, planejadas: 1 });
  });
});

describe('travaDoDia', () => {
  const dieta = [refeicao('a', 'Café', null, [item('i', 'Pão fictício', 1, 100, 1)]), refeicao('b', '', null, [item('j', 'Ovo fictício', 1, 70, 6)])];
  const marcadaA = { refeicaoUid: 'a', kcal: 100, proteina: 1, carboidrato: 10, gordura: 1 };
  const dia = (data: string, uids: string[] = [], retrato: string[] = []): MarcacaoDoDia => ({
    data, refeicoesMarcadas: uids.map((u) => ({ ...marcadaA, refeicaoUid: u })), refeicoes: retrato.map((uid) => ({ uid, nome: '', itens: 1 })),
  });
  const trava = (d: MarcacaoDoDia, inicio: string | null = '2026-10-05') => travaDoDia(d, '2026-10-19', inicio, dieta);

  it('hoje sempre aceita; dia passado antes do início não; no dia do início, sim', () => {
    expect(trava(dia('2026-10-19', ['x'], ['x']), '2026-10-25')).toBeNull();
    expect(trava(dia('2026-10-04'))).toBe('ANTES_DO_INICIO');
    expect(trava(dia('2026-10-05'))).toBeNull();
    expect(trava(dia('2026-10-04'), null)).toBeNull();
  });

  it('dia já marcado com outras refeições não se sobrescreve; com as mesmas (ou sem o retrato), aceita', () => {
    expect(trava(dia('2026-10-18', ['a'], ['a', 'b']))).toBeNull();
    expect(trava(dia('2026-10-18', ['a']))).toBeNull();
    expect(trava(dia('2026-10-18', ['x'], ['x']))).toBe('OUTRA_VERSAO');
    expect(trava(dia('2026-10-18', ['x']))).toBe('OUTRA_VERSAO');
    // A refeição que a versão nova ganhou trocaria o planejado daquele dia.
    expect(trava(dia('2026-10-18', ['a'], ['a']))).toBe('OUTRA_VERSAO');
    // Desmarcado tudo, não há o que preservar.
    expect(trava(dia('2026-10-18', [], ['x']))).toBeNull();
  });

  it('o que foi marcado sai com o nome da marcação', () => {
    expect(marcadasDoRegistro(dia('2026-10-18', ['a', 'z'], ['a'])).map((m) => m.nome)).toEqual(['Refeição 1', 'Refeição']);
  });
});
