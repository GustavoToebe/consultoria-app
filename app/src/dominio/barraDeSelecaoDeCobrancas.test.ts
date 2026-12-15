import type { CobrancaResponse } from '../api/financeiroTipos';
import {
  acoesDaBarra, acoesDaLinha, arranjoDaBarra, dividirAcoes, larguraDaContagem, larguraDoBotao, larguraDoMais, resumoDaSelecao, type AcaoDaBarra,
} from './barraDeSelecaoDeCobrancas';
import { MOTIVO_ALUNOS_DIFERENTES, MOTIVO_RENEGOCIACAO_AUTOMATICA } from './renegociar';

const cobranca = (n: number, parcial: Partial<CobrancaResponse> = {}): CobrancaResponse => ({
  id: `c-${n}`, versao: 1, alunoId: 'a-1', alunoNome: `Aluno Teste ${n}`, valorCentavos: 15_000, vencimento: '2026-10-05',
  competencia: '2026-10-05', situacao: 'ABERTA', vencida: true, diasDeAtraso: 3, tipo: 'MENSALIDADE', contratacaoId: 'k-1',
  planoNome: null, forma: null, provedor: null, pagoEm: null, baixaPor: null, baixaPorNome: null, observacao: null, motivo: null, descricao: null,
  ...parcial,
});

const chaves = (acoes: readonly AcaoDaBarra[]) => acoes.map((a) => a.chave);
const TODAS = { comLink: true, comExportar: true };

describe('resumoDaSelecao', () => {
  it('conta e soma em centavos exatos (sem erro de ponto flutuante)', () => {
    const r = resumoDaSelecao([cobranca(1, { valorCentavos: 10 }), cobranca(2, { valorCentavos: 20 }), cobranca(3, { valorCentavos: 15_099 })]);
    expect(r.contagem).toBe('3 cobranças selecionadas');
    expect(r.curta).toBe('3 selecionadas');
    expect(r.total.replace(/\s/g, ' ')).toBe('R$ 151,29');
  });
  it('singular', () => {
    const r = resumoDaSelecao([cobranca(1)]);
    expect(r.contagem).toBe('1 cobrança selecionada');
    expect(r.curta).toBe('1 selecionada');
  });
});

describe('acoesDaBarra', () => {
  it('na ordem do plano, a principal com a contagem e o Cancelar por último', () => {
    const acoes = acoesDaBarra([cobranca(1), cobranca(2)], TODAS);
    expect(chaves(acoes)).toEqual(['REGISTRAR', 'LINKS', 'WHATSAPP', 'RENEGOCIAR', 'EXPORTAR', 'CANCELAR']);
    expect(acoes[0].rotulo).toBe('Registrar pagamento (2)');
    expect(acoes.every((a) => a.motivo === null)).toBe(true);
  });
  it('sem recebimento online não há "Gerar links"; com a trava dos próprios alunos não há "Exportar"', () => {
    expect(chaves(acoesDaBarra([cobranca(1)], { comLink: false, comExportar: false }))).toEqual(['REGISTRAR', 'WHATSAPP', 'RENEGOCIAR', 'CANCELAR']);
  });
  it('acima de 100 tudo desabilita com o motivo do limite', () => {
    const muitas = Array.from({ length: 101 }, (_, i) => cobranca(i));
    const acoes = acoesDaBarra(muitas, TODAS);
    expect(acoes.every((a) => a.motivo?.startsWith('O limite é de 100'))).toBe(true);
  });
  it('renegociar desabilita com o motivo da Kiwify e o de alunos diferentes', () => {
    const kiwify = acoesDaBarra([cobranca(1, { cobrancaAutomatica: 'KIWIFY' })], TODAS).find((a) => a.chave === 'RENEGOCIAR');
    expect(kiwify?.motivo).toBe(MOTIVO_RENEGOCIACAO_AUTOMATICA);
    const dois = acoesDaBarra([cobranca(1), cobranca(2, { alunoId: 'a-2' })], TODAS).find((a) => a.chave === 'RENEGOCIAR');
    expect(dois?.motivo).toBe(MOTIVO_ALUNOS_DIFERENTES);
    // As outras continuam valendo.
    expect(acoesDaBarra([cobranca(1), cobranca(2, { alunoId: 'a-2' })], TODAS).find((a) => a.chave === 'REGISTRAR')?.motivo).toBeNull();
  });
});

describe('dividirAcoes e arranjoDaBarra', () => {
  const acoes = acoesDaBarra([cobranca(1), cobranca(2)], TODAS);
  const todas = acoes.reduce((s, a, i) => s + larguraDoBotao(a.rotulo) + (i > 0 ? 8 : 0), 0) + 9;

  it('com largura para tudo, nada no "Mais"', () => {
    expect(dividirAcoes(acoes, todas)).toEqual({ visiveis: acoes, mais: [] });
  });
  it('o primeiro item do "Mais" nunca é o Cancelar', () => {
    for (let largura = 200; largura < todas; largura += 7) {
      const { visiveis, mais } = dividirAcoes(acoes, largura);
      expect(visiveis[0].chave).toBe('REGISTRAR');
      expect(visiveis.length + mais.length).toBe(acoes.length);
      if (mais.length > 0) expect(mais[0].chave).not.toBe('CANCELAR');
    }
  });
  it('sem espaço nem para duas, fica só a principal e o resto no menu', () => {
    const { visiveis, mais } = dividirAcoes(acoes, larguraDoBotao(acoes[0].rotulo) + larguraDoMais() + 8);
    expect(chaves(visiveis)).toEqual(['REGISTRAR']);
    expect(chaves(mais)).toEqual(['LINKS', 'WHATSAPP', 'RENEGOCIAR', 'EXPORTAR', 'CANCELAR']);
  });
  it('texto maior (fator) manda mais coisa para o menu', () => {
    const normal = dividirAcoes(acoes, 800).visiveis.length;
    expect(dividirAcoes(acoes, 800, 1.3).visiveis.length).toBeLessThan(normal);
  });
  it('uma linha só quando cabem a contagem e todas as ações; senão as ações descem', () => {
    expect(arranjoDaBarra(acoes, larguraDaContagem() + 16 + todas)).toMatchObject({ umaLinha: true, mais: [] });
    expect(arranjoDaBarra(acoes, todas).umaLinha).toBe(false);
  });
  it('a compacta mostra só a principal', () => {
    const a = arranjoDaBarra(acoes, 3000, 1, true);
    expect(chaves(a.visiveis)).toEqual(['REGISTRAR']);
    expect(a.mais).toHaveLength(5);
  });
});

describe('acoesDaLinha (o ⋯ de cada linha)', () => {
  const AJUSTE = { permitido: true, motivo: null, descontoPermitido: true, descontoMotivo: null };
  const daLinha = (c: CobrancaResponse, comLink = true) => acoesDaLinha(c, { comLink }).map((a) => a.chave);

  it('em aberto: todas, na ordem do plano', () => {
    expect(daLinha(cobranca(1, { ajuste: AJUSTE }))).toEqual(['REGISTRAR', 'WHATSAPP', 'LINK', 'VENCIMENTO', 'RENEGOCIAR', 'CANCELAR']);
  });
  it('paga: nenhuma (o ⋯ some)', () => {
    expect(daLinha(cobranca(1, { situacao: 'PAGA', ajuste: AJUSTE }))).toEqual([]);
  });
  it('sem recebimento online, de saída ou da Kiwify: sem "Gerar link"', () => {
    expect(daLinha(cobranca(1), false)).not.toContain('LINK');
    expect(daLinha(cobranca(1, { tipo: 'SAIDA' }))).not.toContain('LINK');
    expect(daLinha(cobranca(1, { cobrancaAutomatica: 'KIWIFY' }))).not.toContain('LINK');
  });
  it('vencimento: só com o `ajuste` da API; não permitido vem com o motivo', () => {
    expect(daLinha(cobranca(1))).not.toContain('VENCIMENTO');
    const travado = acoesDaLinha(cobranca(1, { ajuste: { ...AJUSTE, permitido: false, motivo: 'Pagamento em andamento.' } }), { comLink: true });
    expect(travado.find((a) => a.chave === 'VENCIMENTO')?.motivo).toBe('Pagamento em andamento.');
  });
  it('renegociar: saída não entra; Kiwify aparece desabilitada com o motivo', () => {
    expect(daLinha(cobranca(1, { tipo: 'SAIDA' }))).not.toContain('RENEGOCIAR');
    const kiwify = acoesDaLinha(cobranca(1, { cobrancaAutomatica: 'KIWIFY' }), { comLink: true }).find((a) => a.chave === 'RENEGOCIAR');
    expect(kiwify?.motivo).toBe(MOTIVO_RENEGOCIACAO_AUTOMATICA);
  });
});
