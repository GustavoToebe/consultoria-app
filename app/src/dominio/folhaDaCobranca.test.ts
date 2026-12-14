import type { LembreteDaCobranca } from '../api/financeiroTipos';
import { idEncurtado, marcosDaCobranca, mostraAvisoDoAcordo, origemDaCobranca, prazoDaCobranca } from './folhaDaCobranca';

// folha da cobrança (23/11)
const HOJE = '2026-11-23';
const aberta = (vencimento: string, extra: Partial<Parameters<typeof prazoDaCobranca>[0]> = {}) => ({
  situacao: 'ABERTA' as const, vencida: false, vencimento, diasDeAtraso: null, pagoEm: null, forma: null, ...extra,
});

describe('prazoDaCobranca', () => {
  it('em aberto: suave a mais de 3 dias, âmbar de hoje até 3 dias', () => {
    expect(prazoDaCobranca(aberta('2026-11-30'), HOJE)).toEqual({ texto: 'Vence em 7 dias', tom: 'suave' });
    expect(prazoDaCobranca(aberta('2026-11-27'), HOJE)).toEqual({ texto: 'Vence em 4 dias', tom: 'suave' });
    expect(prazoDaCobranca(aberta('2026-11-26'), HOJE)).toEqual({ texto: 'Vence em 3 dias', tom: 'atencao' });
    expect(prazoDaCobranca(aberta('2026-11-25'), HOJE)).toEqual({ texto: 'Vence em 2 dias', tom: 'atencao' });
    expect(prazoDaCobranca(aberta('2026-11-24'), HOJE)).toEqual({ texto: 'Vence amanhã', tom: 'atencao' });
    expect(prazoDaCobranca(aberta(HOJE), HOJE)).toEqual({ texto: 'Vence hoje', tom: 'atencao' });
  });

  it('conta os dias pelo calendário, também na virada do mês e do ano', () => {
    expect(prazoDaCobranca(aberta('2027-01-05'), '2026-12-30')).toEqual({ texto: 'Vence em 6 dias', tom: 'suave' });
  });

  it('vencida: os dias de atraso da API, em vermelho; sem eles, a conta pelas datas', () => {
    expect(prazoDaCobranca(aberta('2026-11-08', { vencida: true, diasDeAtraso: 15 }), HOJE)).toEqual({ texto: '15 dias de atraso', tom: 'perigo' });
    expect(prazoDaCobranca(aberta('2026-11-22', { vencida: true, diasDeAtraso: 1 }), HOJE)).toEqual({ texto: '1 dia de atraso', tom: 'perigo' });
    expect(prazoDaCobranca(aberta('2026-11-20', { vencida: true }), HOJE)).toEqual({ texto: '3 dias de atraso', tom: 'perigo' });
    // A API marcou vencida, mas o relógio daqui ainda não virou: nunca "0 dias".
    expect(prazoDaCobranca(aberta(HOJE, { vencida: true }), HOJE)).toEqual({ texto: '1 dia de atraso', tom: 'perigo' });
  });

  it('vencimento no passado sem a marca de vencida não vira dias negativos', () => {
    expect(prazoDaCobranca(aberta('2026-11-21'), HOJE)).toEqual({ texto: 'Vence hoje', tom: 'atencao' });
  });

  it('paga: a data e a forma, em verde; sem forma, só a data; sem data, nada', () => {
    const paga = { ...aberta('2026-11-10'), situacao: 'PAGA' as const, pagoEm: '2026-11-15', forma: 'PIX_DIRETO' as const };
    expect(prazoDaCobranca(paga, HOJE)).toEqual({ texto: 'Paga em 15/11/2026 · Pix direto', tom: 'sucesso' });
    expect(prazoDaCobranca({ ...paga, forma: null }, HOJE)).toEqual({ texto: 'Paga em 15/11/2026', tom: 'sucesso' });
    expect(prazoDaCobranca({ ...paga, pagoEm: null }, HOJE)).toBeNull();
  });

  it('cancelada, estornada, contestada e renegociada: o selo já diz, sem prazo', () => {
    for (const situacao of ['CANCELADA', 'ESTORNADA', 'CONTESTADA', 'RENEGOCIADA'] as const) {
      expect(prazoDaCobranca({ ...aberta('2026-11-10'), situacao, pagoEm: '2026-11-12', forma: 'PIX' }, HOJE)).toBeNull();
    }
  });
});

describe('origemDaCobranca', () => {
  it('mensalidade e saída com o plano; sem o plano, só o tipo', () => {
    expect(origemDaCobranca({ tipo: 'MENSALIDADE', planoNome: 'Plano Cauã', descricao: null })).toBe('Mensalidade · Plano Cauã');
    expect(origemDaCobranca({ tipo: 'MENSALIDADE', planoNome: null, descricao: null })).toBe('Mensalidade');
    expect(origemDaCobranca({ tipo: 'SAIDA', planoNome: 'Plano Cauã', descricao: null })).toBe('Cobrança de saída · Plano Cauã');
    expect(origemDaCobranca({ tipo: 'SAIDA', planoNome: null, descricao: null })).toBe('Cobrança de saída');
  });

  it('avulsa: a descrição e a parcela por extenso; uma parcela só, sem parcela', () => {
    expect(origemDaCobranca({ tipo: 'AVULSA', planoNome: null, descricao: 'Camiseta (Parcela 1/3)' })).toBe('Avulsa · Camiseta · Parcela 1 de 3');
    expect(origemDaCobranca({ tipo: 'AVULSA', planoNome: null, descricao: 'Avaliação extra' })).toBe('Avulsa · Avaliação extra');
    expect(origemDaCobranca({ tipo: 'AVULSA', planoNome: null, descricao: null })).toBe('Avulsa');
  });

  it('parcela do acordo pela descrição fixa; fora do formato, sem número', () => {
    expect(origemDaCobranca({ tipo: 'RENEGOCIACAO', planoNome: null, descricao: 'Renegociação (Parcela 2/3)' })).toBe('Parcela 2 de 3 do acordo');
    expect(origemDaCobranca({ tipo: 'RENEGOCIACAO', planoNome: null, descricao: 'Renegociação' })).toBe('Parcela de acordo');
  });
});

describe('idEncurtado', () => {
  it('8 primeiros, reticências e 4 últimos', () => {
    expect(idEncurtado('5adb0f9b-1c2d-4e3f-8a9b-0c1d2e3fe838')).toBe('5adb0f9b…e838');
  });
  it('id curto fica inteiro', () => {
    expect(idEncurtado('abc')).toBe('abc');
  });
});

describe('mostraAvisoDoAcordo (bug de 14/12)', () => {
  it('a original renegociada e a parcela do acordo mostram o aviso', () => {
    expect(mostraAvisoDoAcordo({ situacao: 'RENEGOCIADA', tipo: 'MENSALIDADE', contratacaoId: 'k1' })).toBe(true);
    expect(mostraAvisoDoAcordo({ situacao: 'ABERTA', tipo: 'RENEGOCIACAO', contratacaoId: null })).toBe(true);
  });
  it('a parcela do contrato fechado (RENEGOCIACAO com a contratação) não é acordo', () => {
    expect(mostraAvisoDoAcordo({ situacao: 'ABERTA', tipo: 'RENEGOCIACAO', contratacaoId: 'k1' })).toBe(false);
    expect(mostraAvisoDoAcordo({ situacao: 'PAGA', tipo: 'RENEGOCIACAO', contratacaoId: 'k1' })).toBe(false);
  });
  it('mensalidade e avulsa comuns, sem aviso', () => {
    expect(mostraAvisoDoAcordo({ situacao: 'ABERTA', tipo: 'MENSALIDADE', contratacaoId: 'k1' })).toBe(false);
    expect(mostraAvisoDoAcordo({ situacao: 'ABERTA', tipo: 'AVULSA', contratacaoId: null })).toBe(false);
  });
});

describe('marcosDaCobranca', () => {
  const lembrete = (situacao: LembreteDaCobranca['situacao'], dataPrevista = '2026-11-20'): LembreteDaCobranca => ({
    id: situacao + dataPrevista, tipo: 'ANTES', situacao, motivo: null, dataPrevista, enviadoEm: null, atualizadoEm: '2026-11-20T12:00:00Z',
  });
  const base = { ...aberta('2026-11-30'), criadoEm: '2026-10-28T12:00:00Z' };

  it('em aberto a vencer: emissão feita, vencimento e pagamento pendentes, sem lembretes carregados', () => {
    const [emissao, vencimento, lembretes, pagamento] = marcosDaCobranca(base, undefined, HOJE);
    expect(emissao).toMatchObject({ valor: '28/10/2026', tom: 'feito' });
    expect(vencimento).toMatchObject({ valor: '30/11/2026', nota: null, tom: 'pendente' });
    expect(lembretes).toMatchObject({ valor: '—', tom: 'pendente' });
    expect(pagamento).toMatchObject({ valor: '—', nota: 'Em aberto', tom: 'pendente' });
  });

  it('vencida: o vencimento em vermelho com "Em atraso" escrito; perto do vencimento, o prazo em âmbar', () => {
    expect(marcosDaCobranca({ ...base, vencida: true, diasDeAtraso: 3 }, undefined, HOJE)[1]).toMatchObject({ nota: 'Em atraso', tom: 'perigo' });
    expect(marcosDaCobranca({ ...base, vencimento: '2026-11-24' }, undefined, HOJE)[1]).toMatchObject({ nota: 'Vence amanhã', tom: 'atencao' });
  });

  it('lembretes: enviados contam, o próximo agendado vai na nota; só falhas, em vermelho', () => {
    const itens = [lembrete('ENVIADO'), lembrete('ENVIADO'), lembrete('PENDENTE', '2026-12-02'), lembrete('PENDENTE', '2026-11-28')];
    expect(marcosDaCobranca(base, { itens, alunoDesligou: false }, HOJE)[2]).toMatchObject({ valor: '2 enviados', nota: 'Próximo em 28/11/2026', tom: 'feito' });
    expect(marcosDaCobranca(base, { itens: [lembrete('FALHOU')], alunoDesligou: false }, HOJE)[2]).toMatchObject({ valor: '1 falhou', tom: 'perigo' });
    expect(marcosDaCobranca(base, { itens: [], alunoDesligou: true }, HOJE)[2]).toMatchObject({ valor: 'Nenhum enviado', nota: 'Desligados pelo aluno' });
  });

  it('paga: o pagamento em verde com a forma; sem emissão, "—"', () => {
    const paga = { ...base, situacao: 'PAGA' as const, pagoEm: '2026-11-15', forma: 'PIX_DIRETO' as const, criadoEm: undefined };
    const [emissao, vencimento, , pagamento] = marcosDaCobranca(paga, undefined, HOJE);
    expect(emissao).toMatchObject({ valor: '—', tom: 'pendente' });
    expect(vencimento.tom).toBe('feito');
    expect(pagamento).toMatchObject({ valor: '15/11/2026', nota: 'Pix direto', tom: 'sucesso' });
  });

  it('cancelada e renegociada dizem a situação no pagamento', () => {
    expect(marcosDaCobranca({ ...base, situacao: 'CANCELADA' }, undefined, HOJE)[3]).toMatchObject({ valor: '—', nota: 'Cancelada' });
    expect(marcosDaCobranca({ ...base, situacao: 'RENEGOCIADA' }, undefined, HOJE)[3]).toMatchObject({ nota: 'Renegociada' });
  });
});
