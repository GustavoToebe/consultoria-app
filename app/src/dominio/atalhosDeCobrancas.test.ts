import type { TotaisDasCobrancas } from '../api/financeiroTipos';
import { atalhoDasSituacoes, ATALHOS_DE_COBRANCAS, cartoesDosTotais, comOAtalho, listaCrescente, naOrdemDaLista, situacaoNoVazio, textoDosAlunos } from './atalhosDeCobrancas';
import { cobrancasParaApi, SEM_FILTROS_DE_COBRANCAS, SITUACOES_DO_FILTRO, SITUACOES_DO_PAINEL, textoDasSituacoes } from './filtrosDoFinanceiro';

const HOJE = '2026-11-19';

describe('atalhos das cobranças', () => {
  it('cada atalho inclui exatamente estas situações (na ordem: A receber, Inadimplentes, Pagas, Todas)', () => {
    expect(ATALHOS_DE_COBRANCAS.map((a) => [a.rotulo, a.situacoes])).toEqual([
      ['A receber', ['A_VENCER', 'VENCIDA']],
      ['Inadimplentes', ['VENCIDA']],
      ['Pagas', ['PAGA']],
      ['Todas', []],
    ]);
  });

  it('o atalho em vigor sai das situações, pelo conjunto exato; outra combinação do painel não escolhe nenhum', () => {
    expect(atalhoDasSituacoes(['VENCIDA', 'A_VENCER'])).toBe('A_RECEBER');
    expect(atalhoDasSituacoes(['VENCIDA'])).toBe('INADIMPLENTES');
    expect(atalhoDasSituacoes(['PAGA'])).toBe('PAGAS');
    expect(atalhoDasSituacoes([])).toBe('TODAS');
    expect(atalhoDasSituacoes(['A_VENCER'])).toBeNull();
    expect(atalhoDasSituacoes(['A_VENCER', 'PAGA', 'CONTESTADA'])).toBeNull();
    expect(atalhoDasSituacoes(['PAGA', 'VENCIDA'])).toBeNull();
  });

  it('escolher o segmento troca só as situações: o mês, a janela e o período ficam, também em Inadimplentes', () => {
    const f = { ...SEM_FILTROS_DE_COBRANCAS, meus: true, planoId: 'p', mesVencimento: '2026-11', situacoes: ['CANCELADA' as const] };
    expect(comOAtalho(f, 'A_RECEBER')).toEqual({ ...f, situacoes: ['A_VENCER', 'VENCIDA'] });
    expect(comOAtalho(f, 'PAGAS')).toEqual({ ...f, situacoes: ['PAGA'] });
    expect(comOAtalho(f, 'TODAS')).toEqual({ ...f, situacoes: [] });
    expect(comOAtalho(f, 'INADIMPLENTES')).toEqual({ ...f, situacoes: ['VENCIDA'] });
    // A contagem de Inadimplentes respeita o vencimento em vigor; a lista também tem de respeitar.
    const vencendo = { ...SEM_FILTROS_DE_COBRANCAS, situacoes: ['A_VENCER' as const], proximos7Dias: true };
    expect(comOAtalho(vencendo, 'INADIMPLENTES')).toEqual({ ...vencendo, situacoes: ['VENCIDA'] });
    const periodo = { ...SEM_FILTROS_DE_COBRANCAS, periodo: { de: '2026-09-01', ate: '2026-09-30' } };
    expect(comOAtalho(periodo, 'INADIMPLENTES').periodo).toEqual({ de: '2026-09-01', ate: '2026-09-30' });
    // O que vai à API: as situações repetidas (A receber = A_VENCER + VENCIDA, que a API junta em ABERTA; Todas = nenhuma).
    expect(cobrancasParaApi(comOAtalho(f, 'A_RECEBER'), HOJE)).toMatchObject({ situacoes: ['A_VENCER', 'VENCIDA'] });
    expect(cobrancasParaApi(comOAtalho(f, 'PAGAS'), HOJE)).toMatchObject({ situacoes: ['PAGA'] });
    expect(cobrancasParaApi(comOAtalho(f, 'INADIMPLENTES'), HOJE)).toMatchObject({ situacoes: ['VENCIDA'], de: '2026-11-01', ate: '2026-11-30' });
    expect(cobrancasParaApi(comOAtalho(f, 'TODAS'), HOJE)).toMatchObject({ situacoes: [], de: '2026-11-01', ate: '2026-11-30' });
  });

  it('o chip diz as situações por extenso (o atalho fica marcado acima da lista)', () => {
    expect(textoDasSituacoes(['A_VENCER', 'VENCIDA'])).toBe('A vencer, Vencidas');
    expect(textoDasSituacoes(['VENCIDA'])).toBe('Vencidas');
    expect(textoDasSituacoes([])).toBe('Todas');
    expect(textoDasSituacoes(['RENEGOCIADA', 'CANCELADA'])).toBe('Canceladas, Renegociadas');
  });

  it('o painel só tem as situações que o segmentado não cobre', () => {
    expect(SITUACOES_DO_PAINEL.map((s) => s.rotulo)).toEqual(['Canceladas', 'Estornadas', 'Renegociadas', 'Contestadas']);
    const doSegmentado = ATALHOS_DE_COBRANCAS.flatMap((a) => [...a.situacoes]);
    expect(SITUACOES_DO_PAINEL.some((s) => doSegmentado.includes(s.valor))).toBe(false);
  });

  it('as situações do filtro: as sete, sem sobreposição e sem "Ativas" nem "Em aberto"', () => {
    expect(SITUACOES_DO_FILTRO.map((s) => s.rotulo)).toEqual(['A vencer', 'Vencidas', 'Pagas', 'Canceladas', 'Estornadas', 'Renegociadas', 'Contestadas']);
    expect(SITUACOES_DO_FILTRO.map((s) => s.valor)).toEqual(['A_VENCER', 'VENCIDA', 'PAGA', 'CANCELADA', 'ESTORNADA', 'RENEGOCIADA', 'CONTESTADA']);
  });

  it('ordem da lista: crescente só com A vencer e/ou Vencida, como a API; a fila do WhatsApp segue a mesma chave', () => {
    expect(listaCrescente(['VENCIDA'])).toBe(true);
    expect(listaCrescente(['A_VENCER', 'VENCIDA'])).toBe(true);
    expect(listaCrescente(['A_VENCER'])).toBe(true);
    expect(listaCrescente(['A_VENCER', 'PAGA'])).toBe(false);
    expect(listaCrescente([])).toBe(false);
    expect(listaCrescente(['VENCIDA', 'PAGA'])).toBe(false);
    const a = { id: 'b', vencimento: '2026-09-05' };
    const b = { id: 'a', vencimento: '2026-10-05' };
    const c = { id: 'c', vencimento: '2026-09-05' };
    // Seleção na ordem do clique; a fila sai na ordem da tela (mais atrasada primeiro, empate pelo id).
    expect(naOrdemDaLista([b, c, a], true).map((x) => x.id)).toEqual(['b', 'c', 'a']);
    expect(naOrdemDaLista([b, c, a], false).map((x) => x.id)).toEqual(['a', 'c', 'b']);
  });

  it('totais: os quatro de sempre seguem o filtro; o de inadimplentes só no atalho e só com o número do servidor', () => {
    const t = { totalCentavos: 30_000, pagoCentavos: 0, emAbertoCentavos: 30_000, vencidoCentavos: 30_000, alunosInadimplentes: 2 };
    const rotulos = (atalho: Parameters<typeof cartoesDosTotais>[1], totais: TotaisDasCobrancas = t) => cartoesDosTotais(totais, atalho).map((c) => c.rotulo);
    expect(rotulos('A_RECEBER')).toEqual(['Total', 'Pago', 'Em aberto', 'Vencido']);
    expect(rotulos(null)).toEqual(['Total', 'Pago', 'Em aberto', 'Vencido']);
    expect(rotulos('INADIMPLENTES')).toEqual(['Total', 'Pago', 'Em aberto', 'Vencido', 'Inadimplentes']);
    // A API ainda sem o campo: nada de contar na página.
    const { alunosInadimplentes: _, ...semCampo } = t;
    expect(rotulos('INADIMPLENTES', semCampo)).toEqual(['Total', 'Pago', 'Em aberto', 'Vencido']);
    const inadimplentes = cartoesDosTotais(t, 'INADIMPLENTES')[4];
    expect(inadimplentes).toMatchObject({ valor: '2 alunos', tom: 'perigo', zero: false, alerta: true, detalhe: 'R$ 300,00 vencidos' });
    expect(cartoesDosTotais({ ...t, alunosInadimplentes: 0, vencidoCentavos: 0 }, 'INADIMPLENTES')[4]).toMatchObject({ valor: '0 alunos', zero: true });
    // Pago zerado fica sem tom (estado zero), o resto com o valor.
    expect(cartoesDosTotais(t, null).map((c) => c.zero)).toEqual([false, true, false, false]);
    expect(cartoesDosTotais(t, null)[0].valor).toBe('R$ 300,00');
  });

  it('textos do cartão e do vazio', () => {
    expect(textoDosAlunos(1)).toBe('1 aluno');
    expect(textoDosAlunos(3)).toBe('3 alunos');
    expect(situacaoNoVazio('A_RECEBER')).toBe(' a receber');
    expect(situacaoNoVazio('INADIMPLENTES')).toBe(' vencida');
    expect(situacaoNoVazio(null)).toBe('');
  });
});
