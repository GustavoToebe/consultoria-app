import { periodoDoMes } from './financeiro';
import {
  limiteDosAnos, mesDoPeriodo, mesesDaGrade, mesPelaTecla, mesVizinho, periodoAoTocar, periodoParaEditar, textoDaEscolha, TEXTO_MAIS_LARGO,
} from './seletorDeMes';

const HOJE = '2026-12-22';
const MESES = [{ mes: '2025-11', quantidade: 2 }, { mes: '2026-12', quantidade: 9 }, { mes: '2027-01', quantidade: 1 }];

describe('seletor de mês', () => {
  it('diz o que está valendo em cada caso', () => {
    expect(textoDaEscolha({ mes: '2026-12' }, HOJE)).toBe('Dezembro 2026');
    expect(textoDaEscolha({ mes: '2027-03' }, HOJE)).toBe('Março 2027');
    expect(textoDaEscolha({ proximos7Dias: true }, HOJE)).toBe('Próximos 7 dias');
    expect(textoDaEscolha(null, HOJE)).toBe('Todos os meses');
    const periodo = (de: string | null, ate: string | null) => textoDaEscolha({ periodo: { de, ate } }, HOJE);
    expect(periodo('2026-12-05', '2026-12-20')).toBe('05/12 a 20/12');
    expect(periodo('2026-12-05', '2026-12-05')).toBe('05/12');
    expect(periodo('2026-12-20', '2027-01-05')).toBe('20/12/26 a 05/01/27');
    // Aberto numa ponta: só vem do endereço.
    expect([periodo('2026-12-05', null), periodo(null, '2025-12-05'), periodo(null, null)]).toEqual(['Desde 05/12', 'Até 05/12/25', 'Todos os meses']);
    expect(periodo('2025-12-05', '2027-01-20')).toHaveLength(TEXTO_MAIS_LARGO.length);
  });

  it('o mês inteiro e o período do dia 1 ao último são a mesma coisa', () => {
    for (const mes of ['2026-02', '2028-02', '2026-04', '2026-12']) expect(mesDoPeriodo(periodoDoMes(mes))).toBe(mes);
    for (const p of [{ de: '2026-12-01', ate: '2026-12-30' }, { de: '2026-12-02', ate: '2026-12-31' }, { de: '2026-11-01', ate: '2026-12-31' }, { de: '2026-12-01', ate: null }, { de: null, ate: null }])
      expect(mesDoPeriodo(p)).toBeNull();
  });

  it('os anos vão do primeiro ao último mês com item, sempre com o atual e o escolhido', () => {
    expect(limiteDosAnos(MESES, HOJE, null)).toEqual({ de: 2025, ate: 2027 });
    expect(limiteDosAnos([], HOJE, null)).toEqual({ de: 2026, ate: 2026 });
    expect(limiteDosAnos([], HOJE, '2024-05')).toEqual({ de: 2024, ate: 2026 });
    expect(limiteDosAnos(null, HOJE, null)).toEqual({ de: 2000, ate: 2100 });
  });

  it('a grade tem os 12 meses com a quantidade, o atual e o escolhido; sem contagem não apaga ninguém', () => {
    const grade = mesesDaGrade(2026, { meses: MESES, hoje: HOJE, escolhido: '2026-03' });
    expect(grade.map((m) => m.curto).join(' ')).toBe('Jan Fev Mar Abr Mai Jun Jul Ago Set Out Nov Dez');
    expect(grade[11]).toEqual({ mes: '2026-12', curto: 'Dez', quantidade: 9, atual: true, escolhido: false });
    expect(grade[2]).toMatchObject({ mes: '2026-03', quantidade: 0, escolhido: true });
    expect(mesesDaGrade(2026, { meses: null, hoje: HOJE, escolhido: null }).every((m) => m.quantidade === null)).toBe(true);
  });

  it('as setas do teclado andam na grade e viram o ano só dentro do limite', () => {
    const limite = { de: 2025, ate: 2026 };
    const andar = (mes: string, tecla: string) => mesPelaTecla(mes, tecla, limite);
    expect([andar('2026-05', 'ArrowLeft'), andar('2026-05', 'ArrowRight'), andar('2026-05', 'ArrowUp'), andar('2026-05', 'ArrowDown')]).toEqual(['2026-04', '2026-06', '2026-02', '2026-08']);
    expect([andar('2026-01', 'ArrowLeft'), andar('2026-02', 'ArrowUp'), andar('2026-06', 'PageUp')]).toEqual(['2025-12', '2025-11', '2025-06']);
    expect([andar('2026-12', 'ArrowRight'), andar('2026-11', 'ArrowDown'), andar('2025-01', 'ArrowLeft')]).toEqual(['2026-12', '2026-11', '2025-01']);
    expect([andar('2026-05', 'Home'), andar('2026-05', 'End'), andar('2026-05', 'Enter')]).toEqual(['2026-01', '2026-12', null]);
    expect([mesVizinho('2026-12', 1), mesVizinho('2026-01', -1)]).toEqual(['2027-01', '2025-12']);
  });

  it('o período: início, fim (em qualquer ordem) e recomeço', () => {
    const vazio = { de: null, ate: null };
    const comInicio = periodoAoTocar(vazio, '2026-12-10');
    expect(comInicio).toEqual({ de: '2026-12-10', ate: null });
    expect(periodoAoTocar(comInicio, '2026-12-20')).toEqual({ de: '2026-12-10', ate: '2026-12-20' });
    expect(periodoAoTocar(comInicio, '2026-12-05')).toEqual({ de: '2026-12-05', ate: '2026-12-10' });
    expect(periodoAoTocar(comInicio, '2026-12-10')).toEqual({ de: '2026-12-10', ate: '2026-12-10' });
    expect(periodoAoTocar({ de: '2026-12-05', ate: '2026-12-10' }, '2026-12-07')).toEqual({ de: '2026-12-07', ate: null });
    expect(periodoParaEditar({ periodo: { de: '2026-12-05', ate: '2026-12-10' } })).toEqual({ de: '2026-12-05', ate: '2026-12-10' });
    expect([periodoParaEditar({ periodo: { de: '2026-12-05', ate: null } }), periodoParaEditar({ mes: '2026-12' }), periodoParaEditar(null)]).toEqual([vazio, vazio, vazio]);
  });
});
