import type { CobrancaDoAluno, MesDoPainel, MotivoDaConferencia } from '../api/financeiroTipos';
import {
  abertasDaContratacao,
  acoesDePagamentoDoAluno,
  nomeNaListaDaCobranca,
  referenciaDaCobranca,
  rotuloDaAcaoDePagamento,
  ROTULO_COBRANCA_AVULSA,
  avisoDaExportacao,
  avisoDoHistoricoParcial,
  linhasDaTabelaDoGrafico,
  motivoDoResultadoNulo,
  alternarNoLote,
  contagemDoLote,
  cpfMascarado,
  emissaoDaCobranca,
  estadoDaPaginaNoLote,
  idCurtoDaCobranca,
  LIMITE_DO_LOTE,
  marcarPaginaNoLote,
  motivoDoItemDoLote,
  opcoesDePlanoDoFiltro,
  problemaDoLote,
  resumoDoLote,
  totalDoLote,
  atrasoParaTela,
  competenciaDaCobranca,
  seloDaCobrancaNaTabela,
  AVISO_LIQUIDO,
  AVISO_RETORNO_DO_PAGAMENTO,
  AVISO_RETORNO_SEM_CONFIRMAR,
  cartoesDoPainel,
  comoPagar,
  rotuloDoTipoDaCobranca,
  seloDoTipoDaCobranca,
  DEFINICOES_DO_PAINEL,
  descricaoDoGrafico,
  ehPagamentoOnline,
  FILTROS_DE_SITUACAO,
  FORMAS_MANUAIS,
  graficoTemDados,
  hojeEmBrasilia,
  inadimplenciaParaTela,
  camposDoMeuPlano,
  informacaoDaCobranca,
  seloDoTipoNoMeuPlano,
  jurosQueValem,
  lerRetornoDoPagamento,
  LIMITES_DOS_DADOS,
  liquidoParaTela,
  MOTIVO_JUROS_SEM_CHAVE,
  maiorValorDoGrafico,
  nomeDoCsv,
  normalizarInfiniteTag,
  NOTA_CONSIDERA_GERADAS,
  OPCOES_DE_JUROS,
  pagamentoPendente,
  pagarPermitidoNaPlataforma,
  percentualParaTela,
  plataformaDoApp,
  reaisCompactos,
  periodoDoMes,
  periodoDoPainel,
  podeCancelarCobranca,
  podeCopiarLink,
  podeDesfazerBaixa,
  podeManterPaga,
  podeMarcarContestacao,
  podeMarcarEstorno,
  podeRegistrarPagamento,
  resultadoDoMesParaTela,
  resumoDaCobranca,
  rotuloDaForma,
  rotuloDaPeriodicidade,
  motivoDaConferencia,
  rotuloDoMotivoDaConferencia,
  rotuloDosJurosParaLeitura,
  seloDaCobranca,
  seloDaCobrancaDoAluno,
  seloDaContratacao,
  serieDoGrafico,
  temBaixaRegistrada,
  temChaveParaJuros,
  ITENS_DA_CHAVE_DO_RECEBIMENTO,
  TEXTO_COMBINE_COM_O_TREINADOR,
  TEXTO_JUROS_DO_PARCELAMENTO,
  TEXTO_NADA_E_BAIXADO,
  TITULO_JUROS_DO_PARCELAMENTO,
  TEXTO_RECEBIMENTO_ONLINE,
  TEXTO_SEM_CONFIGURAR_O_RECEBIMENTO,
  textoDeAbertasQueContinuam,
  textoDasAbertasDoAluno,
  textoDeComoPagar,
  validarBaixa,
  validarContratacao,
  validarJurosDoParcelamento,
  validarLancamento,
  validarPlano,
  validarRecebimentoOnline,
  valorEQuantidadeParaTela,
  vencidasDoPeriodo,
  venceuNoPeriodoParaTela,
  NOTA_VENCIDAS_DE_QUALQUER_DATA,
  MOTIVO_SEM_PAGANTES,
} from './financeiro';

function espacos(texto: string): string {
  return texto.replace(/ /g, ' ');
}

describe('hojeEmBrasilia', () => {
  it('usa UTC-3 fixo, não o fuso do aparelho', () => {
    expect(hojeEmBrasilia(new Date('2026-06-10T02:59:00Z'))).toBe('2026-06-09');
    expect(hojeEmBrasilia(new Date('2026-06-10T03:00:00Z'))).toBe('2026-06-10');
    expect(hojeEmBrasilia(new Date('2026-01-01T01:00:00Z'))).toBe('2025-12-31');
  });
});

describe('selos', () => {
  it('cobrança paga é verde', () => {
    expect(seloDaCobranca({ situacao: 'PAGA', vencida: false })).toEqual({ tom: 'sucesso', rotulo: 'Paga' });
  });
  it('em aberto é âmbar e vencida (da API) é vermelha', () => {
    expect(seloDaCobranca({ situacao: 'ABERTA', vencida: false })).toEqual({ tom: 'atencao', rotulo: 'A vencer' });
    expect(seloDaCobranca({ situacao: 'ABERTA', vencida: true })).toEqual({ tom: 'perigo', rotulo: 'Vencida' });
    // No aluno (22/12), a vencer é neutra; vencida e paga não mudam.
    expect(seloDaCobrancaDoAluno({ situacao: 'ABERTA', vencida: false })).toEqual({ tom: 'neutro', rotulo: 'A vencer' });
    expect(seloDaCobrancaDoAluno({ situacao: 'ABERTA', vencida: true })).toEqual({ tom: 'perigo', rotulo: 'Vencida' });
    expect(seloDaCobrancaDoAluno({ situacao: 'PAGA', vencida: false })).toEqual({ tom: 'sucesso', rotulo: 'Paga' });
  });
  it('vencida só vale para cobrança em aberto', () => {
    expect(seloDaCobranca({ situacao: 'PAGA', vencida: true }).tom).toBe('sucesso');
    expect(seloDaCobranca({ situacao: 'CANCELADA', vencida: true }).tom).toBe('neutro');
  });
  it('cancelada e estornada são cinza; contestada é atenção (espera o banco)', () => {
    for (const situacao of ['CANCELADA', 'ESTORNADA'] as const) {
      expect(seloDaCobranca({ situacao }).tom).toBe('neutro');
    }
    expect(seloDaCobranca({ situacao: 'CONTESTADA' })).toEqual({ tom: 'atencao', rotulo: 'Contestada' });
    expect(seloDaCobranca({ situacao: 'ESTORNADA' }).rotulo).toBe('Estornada');
  });
  it('contratação', () => {
    expect(seloDaContratacao('ATIVA').tom).toBe('sucesso');
    expect(seloDaContratacao('PAUSADA').tom).toBe('atencao');
    expect(seloDaContratacao('ENCERRADA').tom).toBe('neutro');
  });
});

describe('rótulos', () => {
  it('periodicidade e forma', () => {
    expect(rotuloDaPeriodicidade('TRIMESTRAL')).toBe('Trimestral');
    expect(rotuloDaPeriodicidade('PARCELA_UNICA')).toBe('Parcela única');
    expect(rotuloDaPeriodicidade(null)).toBe('—');
    expect(rotuloDaForma('PIX_DIRETO')).toBe('Pix direto');
    expect(rotuloDaForma(null)).toBe('—');
  });
  it('só quatro formas manuais', () => {
    expect(FORMAS_MANUAIS.map((f) => f.valor)).toEqual(['DINHEIRO', 'PIX_DIRETO', 'TRANSFERENCIA', 'OUTRO']);
  });
  it('atraso', () => {
    expect(atrasoParaTela(1)).toBe('1 dia de atraso');
    expect(atrasoParaTela(12)).toBe('12 dias de atraso');
    expect(atrasoParaTela(null)).toBe('—');
    expect(atrasoParaTela(0)).toBe('—');
  });
});

describe('aviso de cobranças abertas ao pausar e encerrar', () => {
  it('sem cobrança aberta não há texto', () => {
    expect(textoDeAbertasQueContinuam(0)).toBeNull();
    expect(textoDeAbertasQueContinuam(-1)).toBeNull();
  });
  it('singular e plural', () => {
    expect(textoDeAbertasQueContinuam(1)).toBe('Há 1 cobrança aberta; ela continua valendo. Cancele-a se precisar.');
    expect(textoDeAbertasQueContinuam(2)).toBe('Há 2 cobranças abertas; elas continuam valendo. Cancele uma a uma se precisar.');
    expect(textoDeAbertasQueContinuam(5)).toBe('Há 5 cobranças abertas; elas continuam valendo. Cancele uma a uma se precisar.');
  });
  it('conta só as ABERTAS da contratação (vencida é ABERTA; paga e cancelada não; outra contratação não)', () => {
    const c = (contratacaoId: string, situacao: 'ABERTA' | 'PAGA' | 'CANCELADA') => ({ contratacaoId, situacao });
    expect(abertasDaContratacao([c('x', 'ABERTA'), c('x', 'ABERTA'), c('x', 'PAGA'), c('x', 'CANCELADA'), c('y', 'ABERTA')], 'x')).toBe(2);
    expect(abertasDaContratacao(null, 'x')).toBe(0);
  });
});

describe('botões da cobrança', () => {
  it('registrar e cancelar só em aberta', () => {
    expect(podeRegistrarPagamento({ situacao: 'ABERTA' })).toBe(true);
    expect(podeCancelarCobranca({ situacao: 'ABERTA' })).toBe(true);
    for (const situacao of ['PAGA', 'CANCELADA', 'ESTORNADA', 'CONTESTADA'] as const) {
      expect(podeRegistrarPagamento({ situacao })).toBe(false);
      expect(podeCancelarCobranca({ situacao })).toBe(false);
    }
  });
  it('desfazer só em paga manual', () => {
    expect(podeDesfazerBaixa({ situacao: 'PAGA', provedor: 'MANUAL' })).toBe(true);
    expect(podeDesfazerBaixa({ situacao: 'PAGA', provedor: 'ASAAS' })).toBe(false);
    expect(podeDesfazerBaixa({ situacao: 'PAGA', provedor: null })).toBe(false);
    expect(podeDesfazerBaixa({ situacao: 'ABERTA', provedor: 'MANUAL' })).toBe(false);
  });
  it('contestação só em paga; estorno em paga ou contestada; manter paga só em contestada', () => {
    const casos = [
      ['ABERTA', false, false, false, false],
      ['PAGA', true, true, false, true],
      ['CONTESTADA', false, true, true, true],
      ['ESTORNADA', false, false, false, true],
      ['CANCELADA', false, false, false, false],
    ] as const;
    for (const [situacao, contestar, estornar, manter, baixa] of casos) {
      expect(podeMarcarContestacao({ situacao })).toBe(contestar);
      expect(podeMarcarEstorno({ situacao })).toBe(estornar);
      expect(podeManterPaga({ situacao })).toBe(manter);
      expect(temBaixaRegistrada({ situacao })).toBe(baixa);
    }
  });
});

describe('resumoDaCobranca (linha das listas do treinador)', () => {
  const base = { valorCentavos: 15000, situacao: 'ABERTA' as const, vencida: false, vencimento: '2026-11-05', diasDeAtraso: null, pagoEm: null, forma: null };
  const hoje = '2026-10-19';
  it('em aberto diz quando vence, sem o ano corrente', () => {
    expect(espacos(resumoDaCobranca(base, hoje))).toBe('R$ 150,00 · vence 05/11');
  });
  it('vencida diz quando venceu e o atraso da API', () => {
    expect(espacos(resumoDaCobranca({ ...base, vencida: true, vencimento: '2026-10-05', diasDeAtraso: 14 }, hoje))).toBe('R$ 150,00 · venceu 05/10 · 14 dias de atraso');
    expect(espacos(resumoDaCobranca({ ...base, vencida: true, vencimento: '2026-10-05', diasDeAtraso: null }, hoje))).toBe('R$ 150,00 · venceu 05/10');
  });
  it('com baixa diz quando foi paga e a forma; outro ano leva o ano', () => {
    expect(espacos(resumoDaCobranca({ ...base, situacao: 'PAGA', pagoEm: '2026-09-04', forma: 'PIX' }, hoje))).toBe('R$ 150,00 · paga em 04/09 · Pix');
    expect(espacos(resumoDaCobranca({ ...base, situacao: 'CONTESTADA', pagoEm: '2025-12-30', forma: null }, hoje))).toBe('R$ 150,00 · paga em 30/12/2025');
  });
  it('cancelada diz o vencimento que tinha; sem valor fica "—"', () => {
    expect(espacos(resumoDaCobranca({ ...base, situacao: 'CANCELADA', vencimento: '2026-07-05', valorCentavos: null as unknown as number }, hoje))).toBe('— · vencia 05/07');
  });
});

describe('periodoDoPainel', () => {
  it('3, 6 e 12 meses terminam no fim do mês corrente', () => {
    expect(periodoDoPainel('3m', '2026-06-15')).toEqual({ de: '2026-04-01', ate: '2026-06-30' });
    expect(periodoDoPainel('6m', '2026-06-15')).toEqual({ de: '2026-01-01', ate: '2026-06-30' });
    expect(periodoDoPainel('12m', '2026-06-15')).toEqual({ de: '2025-07-01', ate: '2026-06-30' });
  });
  it('vira o ano e respeita fevereiro', () => {
    expect(periodoDoPainel('3m', '2026-01-10')).toEqual({ de: '2025-11-01', ate: '2026-01-31' });
    expect(periodoDoPainel('3m', '2028-02-10')).toEqual({ de: '2027-12-01', ate: '2028-02-29' });
    expect(periodoDoPainel('3m', '2026-02-10').ate).toBe('2026-02-28');
  });
  it('este ano vai de 1 de janeiro a 31 de dezembro', () => {
    expect(periodoDoPainel('ano', '2026-06-15')).toEqual({ de: '2026-01-01', ate: '2026-12-31' });
  });
});

describe('periodoDoMes', () => {
  it('vai do dia 1 ao último dia do mês', () => {
    expect(periodoDoMes('2026-06-15')).toEqual({ de: '2026-06-01', ate: '2026-06-30' });
    expect(periodoDoMes('2028-02-01')).toEqual({ de: '2028-02-01', ate: '2028-02-29' });
    expect(periodoDoMes('2026-12-31')).toEqual({ de: '2026-12-01', ate: '2026-12-31' });
  });
});

describe('contas do painel', () => {
  it('percentual', () => {
    expect(percentualParaTela(12.5)).toBe('12,5%');
    expect(percentualParaTela(0)).toBe('0%');
    expect(percentualParaTela(100)).toBe('100%');
    expect(percentualParaTela(null)).toBe('—');
  });
  it('valor e quantidade', () => {
    expect(espacos(valorEQuantidadeParaTela({ valorCentavos: 30000, cobrancas: 2 }))).toBe('R$ 300,00 (2 cobranças)');
    expect(espacos(valorEQuantidadeParaTela({ valorCentavos: 100, cobrancas: 1 }))).toBe('R$ 1,00 (1 cobrança)');
    // Consulta válida e vazia: a API manda 0 (R$ 0,00); valor nulo é sem dado ("—"), mesmo com 0 cobranças.
    expect(espacos(valorEQuantidadeParaTela({ valorCentavos: 0, cobrancas: 0 }))).toBe('R$ 0,00 (0 cobranças)');
    expect(valorEQuantidadeParaTela({ valorCentavos: null, cobrancas: 0 })).toBe('—');
    expect(valorEQuantidadeParaTela({ valorCentavos: null, cobrancas: 2 })).toBe('—');
    expect(valorEQuantidadeParaTela(null)).toBe('—');
  });
  it('vencidas do período: 0 da API vale 0; sem o cartão é nulo, nunca zero', () => {
    expect(vencidasDoPeriodo({ valorCentavos: 0, cobrancas: 0 })).toBe(0);
    expect(vencidasDoPeriodo({ valorCentavos: null, cobrancas: 3 })).toBe(3);
    expect(vencidasDoPeriodo(null)).toBeNull();
    expect(vencidasDoPeriodo(undefined)).toBeNull();
    expect(vencidasDoPeriodo({ valorCentavos: null })).toBeNull();
  });
  it('"Venceu neste período" ao lado do percentual: vencido de cobrado e a quantidade do período; sem base, nada', () => {
    const i = { percentual: 12.5, vencidoCentavos: 30000, cobradoCentavos: 240000 };
    expect(espacos(venceuNoPeriodoParaTela(i, { valorCentavos: 30000, cobrancas: 2 }) ?? '')).toBe('Venceu neste período: R$ 300,00 de R$ 2.400,00 · 2 cobranças');
    expect(espacos(venceuNoPeriodoParaTela(i, { valorCentavos: 30000, cobrancas: 1 }) ?? '')).toBe('Venceu neste período: R$ 300,00 de R$ 2.400,00 · 1 cobrança');
    // Tudo pago: 0% com a base e sem quantidade (0 cobranças não se escreve); sem o número do período, sem quantidade.
    expect(espacos(venceuNoPeriodoParaTela({ percentual: 0, vencidoCentavos: 0, cobradoCentavos: 50000 }, { valorCentavos: 0, cobrancas: 0 }) ?? '')).toBe('Venceu neste período: R$ 0,00 de R$ 500,00');
    expect(espacos(venceuNoPeriodoParaTela(i, undefined) ?? '')).toBe('Venceu neste período: R$ 300,00 de R$ 2.400,00');
    expect(venceuNoPeriodoParaTela({ percentual: null, vencidoCentavos: null, cobradoCentavos: null }, { valorCentavos: 0, cobrancas: 0 })).toBeNull();
    expect(venceuNoPeriodoParaTela(null, null)).toBeNull();
  });
  // 13/11: a API devolve 0 na consulta válida e vazia; o app não converte nulo em zero.
  it('cartões com tudo nulo (sem dado): "—" em tudo, sem zero inventado', () => {
    const cartoes = cartoesDoPainel({
      recebidoCentavos: null,
      aReceberCentavos: null,
      vencidas: { valorCentavos: null, cobrancas: 0 },
      venceuNoPeriodo: { valorCentavos: null, cobrancas: 0 },
      receitaRecorrenteMensalCentavos: null,
      alunosPagantes: null,
      valorMedioPorAlunoCentavos: null,
    });
    expect(cartoes).toHaveLength(6);
    expect(cartoes.map((c) => espacos(c.valor))).toEqual(['—', '—', '—', '—', '—', '—']);
    expect(cartoes.map((c) => c.enfase)).toEqual(Array(6).fill('indisponivel'));
    expect(cartoes[5].motivo).toBe(MOTIVO_SEM_PAGANTES);
    expect(cartoes[2].detalhe).toBe(NOTA_VENCIDAS_DE_QUALQUER_DATA);
  });
  it('cartões com consulta válida e vazia (zeros da API): R$ 0,00 e 0 em cinza, médio indisponível', () => {
    const cartoes = cartoesDoPainel({
      recebidoCentavos: 0,
      aReceberCentavos: 0,
      vencidas: { valorCentavos: 0, cobrancas: 0 },
      venceuNoPeriodo: { valorCentavos: 0, cobrancas: 0 },
      receitaRecorrenteMensalCentavos: 0,
      alunosPagantes: 0,
      valorMedioPorAlunoCentavos: null,
    });
    expect(cartoes.map((c) => espacos(c.valor))).toEqual(['R$ 0,00', 'R$ 0,00', 'R$ 0,00', 'R$ 0,00', '0', '—']);
    expect(cartoes.map((c) => c.enfase)).toEqual(['zero', 'zero', 'zero', 'zero', 'zero', 'indisponivel']);
  });
  it('valor médio é medida calculada: 0 com base válida não vira o zero apagado, e sem pagante segue "—"', () => {
    const c = { recebidoCentavos: 0, aReceberCentavos: 0, vencidas: { valorCentavos: 0, cobrancas: 0 }, venceuNoPeriodo: { valorCentavos: 0, cobrancas: 0 }, receitaRecorrenteMensalCentavos: 0, alunosPagantes: 2 };
    expect(cartoesDoPainel({ ...c, valorMedioPorAlunoCentavos: 0 })[5].enfase).toBe('neutro');
    expect(cartoesDoPainel({ ...c, valorMedioPorAlunoCentavos: null })[5].enfase).toBe('indisponivel');
  });
  it('vencidas sem soma mas com cobranças não vira zero (a contagem não confirma a ausência)', () => {
    const [, , atraso] = cartoesDoPainel({
      recebidoCentavos: 0, aReceberCentavos: 0, vencidas: { valorCentavos: null, cobrancas: 2 }, venceuNoPeriodo: { valorCentavos: null, cobrancas: 0 },
      receitaRecorrenteMensalCentavos: 0, alunosPagantes: 0, valorMedioPorAlunoCentavos: null,
    });
    expect(atraso.valor).toBe('—');
    expect(atraso.enfase).toBe('indisponivel');
  });
  it('cartões com dados e a nota de cobranças geradas', () => {
    const cartoes = cartoesDoPainel({
      recebidoCentavos: 120000,
      aReceberCentavos: 50000,
      vencidas: { valorCentavos: 10000, cobrancas: 1 },
      venceuNoPeriodo: { valorCentavos: 5000, cobrancas: 1 },
      receitaRecorrenteMensalCentavos: 90000,
      alunosPagantes: 3,
      valorMedioPorAlunoCentavos: 30000,
    });
    expect(espacos(cartoes[0].valor)).toBe('R$ 1.200,00');
    expect(cartoes[1].detalhe).toContain(NOTA_CONSIDERA_GERADAS);
    // "Vencidas" são todas, sem recorte do período (o mesmo número do Início): R$ 100,00, não os R$ 50,00 do período.
    expect(cartoes[2].titulo).toBe('Vencidas');
    expect(espacos(cartoes[2].valor)).toBe('R$ 100,00');
    expect(cartoes[2].detalhe).toBe(`1 cobrança · ${NOTA_VENCIDAS_DE_QUALQUER_DATA}`);
    expect(cartoes[4].valor).toBe('3');
    // Cor só de situação, sem azul nem roxo (25/11): recebido verde, a receber âmbar, vencidas vermelho; o resto neutro.
    expect(cartoes.map((c) => c.enfase)).toEqual(['verde', 'ambar', 'vermelho', 'neutro', 'neutro', 'neutro']);
    expect(cartoes.map((c) => c.enfase)).not.toEqual(expect.arrayContaining(['azul', 'ciano', 'violeta']));
  });
  it('inadimplência traz a nota; sem vencidas no período fica "—"', () => {
    const com = inadimplenciaParaTela({ percentual: 12.5, vencidoCentavos: 30000, cobradoCentavos: 240000 });
    expect(com.percentual).toBe('12,5%');
    expect(com.comBase).toBe('12,5% · R$\u00a0300,00 de R$\u00a02.400,00');
    // A base aparece uma vez só, ao lado do percentual; a descrição não repete os valores.
    expect(com.detalhe).toBe(`Em aberto do total que já venceu · ${NOTA_CONSIDERA_GERADAS}`);
    expect(com.detalhe).not.toContain('R$');
    const sem = inadimplenciaParaTela({ percentual: null, vencidoCentavos: null, cobradoCentavos: null });
    expect(sem.percentual).toBe('—');
    expect(sem.comBase).toBe('—');
    expect(sem.detalhe).toContain(NOTA_CONSIDERA_GERADAS);
  });
  it('líquido é "indisponível", sem desconto inventado', () => {
    const l = liquidoParaTela({ disponivel: false, motivo: 'Sem taxa conhecida.', brutoCentavos: 100000, liquidoCentavos: null, cobrancasSemLiquido: 0 });
    expect(l.valor).toBe('indisponível');
    expect(l.detalhe).toContain('Sem taxa conhecida.');
    expect(liquidoParaTela(null).valor).toBe('indisponível');
  });
  it('líquido informado: mostra o que há e quantas cobranças ficaram de fora', () => {
    const l = liquidoParaTela({ disponivel: false, motivo: null, brutoCentavos: 100000, liquidoCentavos: 40100, cobrancasSemLiquido: 2 });
    expect(l.valor).toBe('R$\u00a0401,00');
    expect(l.detalhe).toBe('2 cobranças sem líquido informado.');
    const completo = liquidoParaTela({ disponivel: false, motivo: null, brutoCentavos: 500, liquidoCentavos: 401, cobrancasSemLiquido: 0 });
    expect(completo.detalhe).toBe('');
  });
  it('resultado do mês leva o rótulo fixo e "—" onde não há dado', () => {
    const r = resultadoDoMesParaTela({
      rotulo: 'x',
      mes: '2026-06',
      recebidoCentavos: 100000,
      entradasAvulsasCentavos: null,
      saidasAvulsasCentavos: null,
      resultadoCentavos: null,
    });
    expect(r.rotulo).toBe('Resultado do mês (entradas − saídas registradas)');
    expect(r.mes).toBe('06/2026');
    expect(r.descricao).toBe('Mês de 06/2026 · sempre o mês de hoje, não muda com o período escolhido');
    expect(r.entradas).toBe('—');
    expect(r.resultado).toBe('—');
    expect(r.rotulo.toLowerCase()).not.toContain('lucro');
  });
  it('N14: mês sem lançamento é "R$ 0,00" (zero da API); recebido nulo é "—", nunca zero; sem resposta, "—"', () => {
    const r = resultadoDoMesParaTela({ rotulo: 'x', mes: '2026-11', recebidoCentavos: 0, entradasAvulsasCentavos: 0, saidasAvulsasCentavos: 0, resultadoCentavos: 0 });
    expect(r.entradas).toBe('R$\u00a00,00');
    expect(r.saidas).toBe('R$\u00a00,00');
    expect(r.resultado).toBe('R$\u00a00,00');
    expect(r.recebido).toBe('R$\u00a00,00');
    expect(r.centavos.recebido).toBe(0);
    const semRecebido = resultadoDoMesParaTela({ rotulo: 'x', mes: '2026-11', recebidoCentavos: null, entradasAvulsasCentavos: 0, saidasAvulsasCentavos: 0, resultadoCentavos: null });
    expect(semRecebido.recebido).toBe('—');
    expect(semRecebido.centavos.recebido).toBeNull();
    const semResposta = resultadoDoMesParaTela(undefined);
    expect(semResposta.recebido).toBe('—');
    expect(semResposta.centavos.recebido).toBeNull();
  });
});

describe('gráfico', () => {
  const mes = (m: string, recebido: number | null, previsto: number | null, parcial = false): MesDoPainel => ({
    mes: m,
    parcial,
    recebidoCentavos: recebido,
    previstoCentavos: previsto,
    entradasAvulsasCentavos: null,
    saidasAvulsasCentavos: null,
    resultadoCentavos: null,
  });

  it('série mês a mês com realizado e previsto; nulo continua nulo', () => {
    const barras = serieDoGrafico([mes('2026-05', 1000, null), mes('2026-06', 500, 700, true), mes('2026-07', null, 900)]);
    expect(barras).toEqual([
      { rotulo: '05/2026', realizado: 1000, previsto: null },
      { rotulo: '06/2026 (até hoje)', realizado: 500, previsto: 700 },
      { rotulo: '07/2026', realizado: null, previsto: 900 },
    ]);
    expect(maiorValorDoGrafico(barras)).toBe(1000);
    expect(graficoTemDados(barras)).toBe(true);
  });
  it('sem dados', () => {
    const barras = serieDoGrafico([mes('2026-05', null, null)]);
    expect(graficoTemDados(barras)).toBe(false);
    expect(maiorValorDoGrafico(barras)).toBe(0);
    expect(descricaoDoGrafico(barras)).toMatch(/Sem valores/);
    expect(serieDoGrafico(null)).toEqual([]);
  });
  it('descrição para leitor de tela lista cada mês', () => {
    const texto = espacos(descricaoDoGrafico(serieDoGrafico([mes('2026-05', 1000, null), mes('2026-06', 500, 700)])));
    expect(texto).toContain('05/2026: recebido R$ 10,00');
    expect(texto).toContain('06/2026: recebido R$ 5,00, previsto R$ 7,00');
  });
  it('recebido 0 do mês é zero (barra zerada, "R$ 0,00"); nulo é sem dado ("—"), nunca zero', () => {
    const barras = serieDoGrafico([mes('2026-05', 0, null), mes('2026-06', null, null), mes('2026-07', 1000, null)]);
    expect(barras.map((b) => b.realizado)).toEqual([0, null, 1000]);
    expect(graficoTemDados(serieDoGrafico([mes('2026-05', 0, null)]))).toBe(true);
    expect(linhasDaTabelaDoGrafico(barras).map((l) => espacos(l.realizado))).toEqual(['R$ 0,00', '—', 'R$ 10,00']);
    const texto = espacos(descricaoDoGrafico(barras));
    expect(texto).toContain('05/2026: recebido R$ 0,00');
    expect(texto).toContain('06/2026: recebido —');
    // O resultado da série não entra no gráfico nem em soma: só recebido e previsto.
    expect(maiorValorDoGrafico(barras)).toBe(1000);
  });
});

describe('resultado do mês nulo', () => {
  it('com "Meus": os lançamentos avulsos não entram', () => {
    expect(motivoDoResultadoNulo({ somenteMeus: true, entradas: null, saidas: null })).toBe('Os lançamentos avulsos não entram no filtro "Meus".');
  });
  it('entrada ou saída nula: texto neutro, sem afirmar que não há lançamento (mês sem lançamento é zero)', () => {
    const motivo = 'Entradas ou saídas do mês não estão disponíveis.';
    expect(motivoDoResultadoNulo({ entradas: null, saidas: 0 })).toBe(motivo);
    expect(motivoDoResultadoNulo({ entradas: 0, saidas: null })).toBe(motivo);
    expect(motivoDoResultadoNulo({})).toBe(motivo);
  });
  it('sem nenhuma parcela nula não inventa causa', () => {
    expect(motivoDoResultadoNulo({ entradas: 0, saidas: 0 })).toBeNull();
  });
  it('o resultado 0 de verdade segue "R$ 0,00" na tela', () => {
    const r = resultadoDoMesParaTela({ rotulo: 'x', mes: '2026-10', recebidoCentavos: 0, entradasAvulsasCentavos: 0, saidasAvulsasCentavos: 0, resultadoCentavos: 0 });
    expect(r.resultado).toBe('R$\u00a00,00');
  });
});

describe('ressalvas informativas do Financeiro', () => {
  it('histórico parcial: o texto exato só com true; false, ausente ou sem painel não mostram nada', () => {
    expect(avisoDoHistoricoParcial({ historicoFinanceiroParcial: true })).toBe(
      'Parte do histórico financeiro foi removida em uma limpeza anterior. Os valores exibidos consideram os registros preservados e podem não representar todo o movimento dos períodos afetados.',
    );
    expect(avisoDoHistoricoParcial({ historicoFinanceiroParcial: false })).toBeNull();
  });

  it('explicação do CSV: o texto do Gustavo só com o histórico parcial; false, ausente e sem painel não mostram nada', () => {
    expect(avisoDaExportacao({ historicoFinanceiroParcial: true })).toBe(
      "Esta exportação inclui a coluna historico_financeiro_parcial. Quando for 'true', parte do histórico financeiro foi removida em uma limpeza anterior e os valores consideram só os registros preservados.");
    expect(avisoDaExportacao({ historicoFinanceiroParcial: false })).toBeNull();
    expect(avisoDaExportacao({})).toBeNull();
    expect(avisoDaExportacao(undefined)).toBeNull();
    expect(avisoDoHistoricoParcial({})).toBeNull();
    expect(avisoDoHistoricoParcial(null)).toBeNull();
    expect(avisoDoHistoricoParcial(undefined)).toBeNull();
  });
});

describe('eixo do gráfico', () => {
  it('rótulos curtos em reais', () => {
    expect(reaisCompactos(0)).toBe('R$\u00a00');
    expect(reaisCompactos(500)).toBe('R$\u00a0500');
    expect(reaisCompactos(1200)).toBe('R$\u00a01,2 mil');
    expect(reaisCompactos(2000)).toBe('R$\u00a02 mil');
    expect(reaisCompactos(2_500_000)).toBe('R$\u00a02,5 mi');
  });
});

describe('validações', () => {
  const hoje = '2026-06-10';
  it('baixa: data obrigatória, não futura, forma manual', () => {
    expect(validarBaixa({ data: null, forma: 'DINHEIRO' }, hoje)).toMatch(/data/i);
    expect(validarBaixa({ data: '2026-06-11', forma: 'DINHEIRO' }, hoje)).toMatch(/futuro/);
    expect(validarBaixa({ data: '2026-06-10', forma: null }, hoje)).toMatch(/forma/);
    expect(validarBaixa({ data: '2026-06-10', forma: 'PIX' }, hoje)).toMatch(/forma/);
    expect(validarBaixa({ data: '2026-06-10', forma: 'PIX_DIRETO' }, hoje)).toBeNull();
    expect(validarBaixa({ data: '2026-05-01', forma: 'OUTRO' }, hoje)).toBeNull();
  });
  it('plano', () => {
    expect(validarPlano({ nome: ' ', valorCentavos: 100 })).toMatch(/nome/);
    expect(validarPlano({ nome: 'a'.repeat(81), valorCentavos: 100 })).toMatch(/80/);
    expect(validarPlano({ nome: 'Mensal', valorCentavos: null })).toMatch(/valor/i);
    expect(validarPlano({ nome: 'Mensal', valorCentavos: 2_000_000_000 })).toMatch(/máximo/);
    expect(validarPlano({ nome: 'Mensal', valorCentavos: 15000 })).toBeNull();
  });
  it('contratação: valor diferente do plano exige motivo', () => {
    const base = {
      planoId: 'p1',
      valorCentavos: null as number | null,
      valorDoPlanoCentavos: 15000,
      motivoValor: '',
      inicio: '2026-06-01',
      diaVencimento: 10 as number | null,
    };
    expect(validarContratacao(base)).toBeNull();
    expect(validarContratacao({ ...base, valorCentavos: 15000 })).toBeNull();
    expect(validarContratacao({ ...base, valorCentavos: 12000 })).toMatch(/diferente/);
    expect(validarContratacao({ ...base, valorCentavos: 12000, motivoValor: 'Desconto combinado' })).toBeNull();
    expect(validarContratacao({ ...base, valorCentavos: 12000, valorDoPlanoCentavos: null })).toBeNull();
    expect(validarContratacao({ ...base, planoId: null })).toMatch(/plano/i);
    expect(validarContratacao({ ...base, inicio: null })).toMatch(/início/);
    expect(validarContratacao({ ...base, diaVencimento: 0 })).toMatch(/1 a 31/);
    expect(validarContratacao({ ...base, diaVencimento: 32 })).toMatch(/1 a 31/);
    expect(validarContratacao({ ...base, diaVencimento: null })).toMatch(/1 a 31/);
    expect(validarContratacao({ ...base, motivoValor: 'x'.repeat(201) })).toMatch(/200/);
  });
  it('lançamento', () => {
    const ok = { data: '2026-06-01', descricao: 'Aluguel', valorCentavos: 100000, categoria: '' };
    expect(validarLancamento(ok)).toBeNull();
    expect(validarLancamento({ ...ok, data: null })).toMatch(/data/i);
    expect(validarLancamento({ ...ok, descricao: '  ' })).toMatch(/Descreva/);
    expect(validarLancamento({ ...ok, descricao: 'x'.repeat(121) })).toMatch(/120/);
    expect(validarLancamento({ ...ok, categoria: 'x'.repeat(61) })).toMatch(/60/);
    expect(validarLancamento({ ...ok, valorCentavos: null })).toMatch(/valor/i);
  });
});

describe('pagamentoPendente', () => {
  const hoje = '2026-06-10';
  const cobranca = (extra: Partial<CobrancaDoAluno>): CobrancaDoAluno => ({
    id: 'c',
    competencia: '2026-06-01',
    vencimento: '2026-06-20',
    valorCentavos: 10000,
    situacao: 'ABERTA',
    vencida: false,
    forma: null,
    pagoEm: null,
    tipo: 'MENSALIDADE',
    ...extra,
  });
  it('vencida (da API) entra, mesmo muito atrasada', () => {
    expect(pagamentoPendente([cobranca({ vencida: true, vencimento: '2026-01-05' })], hoje)).toHaveLength(1);
  });
  it('vence em até 3 dias entra; em 4 dias não', () => {
    expect(pagamentoPendente([cobranca({ vencimento: '2026-06-10' })], hoje)).toHaveLength(1);
    expect(pagamentoPendente([cobranca({ vencimento: '2026-06-13' })], hoje)).toHaveLength(1);
    expect(pagamentoPendente([cobranca({ vencimento: '2026-06-14' })], hoje)).toHaveLength(0);
  });
  it('só aberta conta', () => {
    expect(pagamentoPendente([cobranca({ situacao: 'PAGA', vencimento: '2026-06-11' })], hoje)).toHaveLength(0);
  });
  it('sem lista não quebra', () => {
    expect(pagamentoPendente(null, hoje)).toEqual([]);
    expect(pagamentoPendente(undefined, hoje)).toEqual([]);
  });
});

describe('nomeDoCsv', () => {
  it('segue o nome que a API usa', () => {
    expect(nomeDoCsv('2026-01-01', '2026-06-30')).toBe('financeiro-2026-01-01-a-2026-06-30.csv');
  });
});

describe('pagarPermitidoNaPlataforma', () => {
  it('a web sempre tem o "Pagar", com ou sem chaves', () => {
    expect(pagarPermitidoNaPlataforma('web', {})).toBe(true);
    expect(pagarPermitidoNaPlataforma('web', { pagarNoIos: false, pagarNoAndroid: false })).toBe(true);
  });
  it('no celular vale só a chave da própria plataforma (a do outro sistema não conta)', () => {
    expect(pagarPermitidoNaPlataforma('ios', { pagarNoIos: true, pagarNoAndroid: false })).toBe(true);
    expect(pagarPermitidoNaPlataforma('ios', { pagarNoIos: false, pagarNoAndroid: true })).toBe(false);
    expect(pagarPermitidoNaPlataforma('android', { pagarNoIos: false, pagarNoAndroid: true })).toBe(true);
    expect(pagarPermitidoNaPlataforma('android', { pagarNoIos: true, pagarNoAndroid: false })).toBe(false);
  });
  it('chave ausente ou nula é desligada', () => {
    expect(pagarPermitidoNaPlataforma('ios', {})).toBe(false);
    expect(pagarPermitidoNaPlataforma('android', { pagarNoAndroid: null })).toBe(false);
  });
});

describe('comoPagar', () => {
  const ligadas = { pagarNoIos: true, pagarNoAndroid: true };
  const desligadas = { pagarNoIos: false, pagarNoAndroid: false };
  it('web: botão com pagamento online, combinar sem ele, qualquer que seja a chave', () => {
    for (const chaves of [ligadas, desligadas, {}]) {
      expect(comoPagar('web', true, chaves)).toBe('botao');
      expect(comoPagar('web', false, chaves)).toBe('combinar');
    }
  });
  it('celular com a chave da plataforma ligada: botão com pagamento online, combinar sem ele', () => {
    expect(comoPagar('ios', true, { pagarNoIos: true })).toBe('botao');
    expect(comoPagar('android', true, { pagarNoAndroid: true })).toBe('botao');
    expect(comoPagar('ios', false, ligadas)).toBe('combinar');
    expect(comoPagar('android', false, ligadas)).toBe('combinar');
  });
  it('celular sem a chave da plataforma: só informa, com ou sem pagamento online', () => {
    for (const plataforma of ['ios', 'android'] as const) {
      expect(comoPagar(plataforma, true, desligadas)).toBe('informar');
      expect(comoPagar(plataforma, false, desligadas)).toBe('informar');
      expect(comoPagar(plataforma, true, {})).toBe('informar');
    }
  });
  it('a chave do outro sistema não libera o botão', () => {
    expect(comoPagar('ios', true, { pagarNoIos: false, pagarNoAndroid: true })).toBe('informar');
    expect(comoPagar('android', true, { pagarNoIos: true, pagarNoAndroid: false })).toBe('informar');
  });
  it('os textos de cada modo: só o "combinar" fala; botão e informar não chamam ninguém a pagar fora', () => {
    expect(textoDeComoPagar('combinar')).toBe(TEXTO_COMBINE_COM_O_TREINADOR);
    expect(textoDeComoPagar('botao')).toBeNull();
    expect(textoDeComoPagar('informar')).toBeNull();
    expect(TEXTO_COMBINE_COM_O_TREINADOR).not.toMatch(/pague|site|link/i);
  });
  it('a frase de combinar nas abertas: a saída (só informa) na web com pagamento online chama o treinador; celular sem a chave nunca', () => {
    const modos = (plataforma: 'web' | 'ios', online: boolean, chaves: object, tipos: ('MENSALIDADE' | 'SAIDA')[]) =>
      textoDasAbertasDoAluno(comoPagar(plataforma, online, chaves), tipos.map((t) => comoPagar(plataforma, online, chaves, t)));
    expect(modos('web', true, {}, ['MENSALIDADE'])).toBeNull();
    expect(modos('web', true, {}, ['MENSALIDADE', 'SAIDA'])).toBe(TEXTO_COMBINE_COM_O_TREINADOR);
    expect(modos('web', true, {}, ['SAIDA'])).toBe(TEXTO_COMBINE_COM_O_TREINADOR);
    expect(modos('web', false, {}, ['MENSALIDADE'])).toBe(TEXTO_COMBINE_COM_O_TREINADOR);
    expect(modos('ios', true, { pagarNoIos: true }, ['MENSALIDADE', 'SAIDA'])).toBe(TEXTO_COMBINE_COM_O_TREINADOR);
    expect(modos('ios', true, { pagarNoIos: true }, ['MENSALIDADE'])).toBeNull();
    for (const online of [true, false]) {
      expect(modos('ios', online, { pagarNoIos: false }, ['MENSALIDADE', 'SAIDA'])).toBeNull();
      expect(modos('ios', online, {}, ['SAIDA'])).toBeNull();
    }
    expect(textoDasAbertasDoAluno('botao', [])).toBeNull();
  });
  it('só a web é web: o resto do Platform.OS conta como celular', () => {
    expect(plataformaDoApp('web')).toBe('web');
    expect(plataformaDoApp('ios')).toBe('ios');
    expect(plataformaDoApp('android')).toBe('android');
    expect(plataformaDoApp('windows')).toBe('android');
    expect(plataformaDoApp('macos')).toBe('android');
  });
});

describe('informacaoDaCobranca (celular sem o "Pagar")', () => {
  const cobranca = (extra: Partial<CobrancaDoAluno>): CobrancaDoAluno => ({
    id: 'c', competencia: '2026-11-05', vencimento: '2026-11-05', valorCentavos: 15_000, situacao: 'ABERTA', vencida: false, forma: null, pagoEm: null, tipo: 'MENSALIDADE', ...extra,
  });
  const semEspaco = (t: string | null) => (t ?? '').replace(/ /g, ' ');
  it('aberta no prazo: valor e vencimento', () => {
    expect(semEspaco(informacaoDaCobranca(cobranca({})))).toBe('Mensalidade de R$ 150,00, vence em 05/11');
  });
  it('cobrança do contrato fechado: a descrição no lugar do tipo, sem selo de tipo', () => {
    expect(semEspaco(informacaoDaCobranca(cobranca({ tipo: 'RENEGOCIACAO', competencia: null, descricao: 'Parcela 2/3', doContrato: true }))))
      .toBe('Parcela 2/3 de R$ 150,00, vence em 05/11');
    expect(seloDoTipoNoMeuPlano({ tipo: 'AVULSA', doContrato: true })).toBeNull();
    expect(seloDoTipoNoMeuPlano({ tipo: 'AVULSA' })).not.toBeNull();
    expect(camposDoMeuPlano({ valorCentavos: 1, periodicidade: 'TRIMESTRAL', contratoFechado: true })).toEqual({ rotuloDoValor: 'Valor do contrato', periodicidade: null });
    expect(camposDoMeuPlano({ valorCentavos: 1, periodicidade: 'MENSAL' })).toEqual({ rotuloDoValor: 'Valor', periodicidade: 'Mensal' });
  });
  it('aberta vencida (a API decide): desde a data do vencimento', () => {
    expect(informacaoDaCobranca(cobranca({ vencida: true, vencimento: '2026-10-05' }))).toBe('Em aberto desde 05/10');
  });
  it('paga: a data da baixa, aceitando a data com hora', () => {
    expect(informacaoDaCobranca(cobranca({ situacao: 'PAGA', pagoEm: '2026-10-19' }))).toBe('Paga em 19/10');
    expect(informacaoDaCobranca(cobranca({ situacao: 'PAGA', pagoEm: '2026-10-19T14:00:00Z' }))).toBe('Paga em 19/10');
  });
  it('paga sem data, cancelada, estornada e contestada ficam sem linha (só o selo)', () => {
    expect(informacaoDaCobranca(cobranca({ situacao: 'PAGA', pagoEm: null }))).toBeNull();
    for (const situacao of ['CANCELADA', 'ESTORNADA', 'CONTESTADA'] as const) expect(informacaoDaCobranca(cobranca({ situacao }))).toBeNull();
  });
  it('nunca chama a pagar nem cita link ou site', () => {
    const linhas = [
      informacaoDaCobranca(cobranca({})), informacaoDaCobranca(cobranca({ vencida: true })),
      informacaoDaCobranca(cobranca({ situacao: 'PAGA', pagoEm: '2026-10-19' })),
    ];
    for (const l of linhas) expect(l).not.toMatch(/pagu|pagar|link|site/i);
  });
});

describe('juros do parcelamento', () => {
  it('os textos e as duas escolhas, Aluno primeiro (o padrão)', () => {
    expect(TITULO_JUROS_DO_PARCELAMENTO).toBe('Quem paga os juros do parcelamento');
    expect(TEXTO_JUROS_DO_PARCELAMENTO.join(' ')).toBe('Aluno: ele paga os juros quando parcela no cartão. Você: você absorve os juros do parcelamento.');
    for (const t of TEXTO_JUROS_DO_PARCELAMENTO) expect(t).not.toMatch(/\d/);
    expect(OPCOES_DE_JUROS).toEqual([{ valor: 'ALUNO', rotulo: 'Aluno' }, { valor: 'TREINADOR', rotulo: 'Você' }]);
    expect(MOTIVO_JUROS_SEM_CHAVE).toBe('Precisa da chave de API para valer.');
  });
  it('há chave valendo: a configurada, ou uma digitada que passa na validação', () => {
    expect(temChaveParaJuros(true, '')).toBe(true);
    expect(temChaveParaJuros(false, '')).toBe(false);
    expect(temChaveParaJuros(false, null)).toBe(false);
    expect(temChaveParaJuros(false, '   ')).toBe(false);
    expect(temChaveParaJuros(false, 'curta')).toBe(false);
    expect(temChaveParaJuros(false, 'tem espaco no meio 123')).toBe(false);
    expect(temChaveParaJuros(false, ' chave-de-teste-0123456789 ')).toBe(true);
  });
  it('"Você" só vale com chave; sem ela a escolha volta para Aluno', () => {
    expect(jurosQueValem('TREINADOR', true)).toBe('TREINADOR');
    expect(jurosQueValem('TREINADOR', false)).toBe('ALUNO');
    expect(jurosQueValem('ALUNO', true)).toBe('ALUNO');
    expect(jurosQueValem(null, true)).toBe('ALUNO');
    expect(jurosQueValem(undefined, false)).toBe('ALUNO');
  });
  it('validação: só "Você" sem chave é erro', () => {
    expect(validarJurosDoParcelamento('TREINADOR', false)).toBe(MOTIVO_JUROS_SEM_CHAVE);
    expect(validarJurosDoParcelamento('TREINADOR', true)).toBeNull();
    expect(validarJurosDoParcelamento('ALUNO', false)).toBeNull();
  });
  it('rótulo de leitura fala do treinador, não de "você"', () => {
    expect(rotuloDosJurosParaLeitura('ALUNO')).toBe('O aluno paga os juros');
    expect(rotuloDosJurosParaLeitura('TREINADOR')).toBe('O treinador absorve os juros');
    expect(rotuloDosJurosParaLeitura(null)).toBe('—');
  });
});

describe('retorno do navegador depois do pagamento', () => {
  const order = '0b9a6a4e-3f0b-4b6e-9a3a-0a5b2f3c1d11';
  it('com os dois NSU válidos, devolve só os quatro campos conhecidos', () => {
    expect(lerRetornoDoPagamento({
      order_nsu: order, transaction_nsu: 'ABC123xyz', slug: 'abc-123', capture_method: 'credit_card', receipt_url: 'https://x.invalid/r', outro: 'lixo',
    })).toEqual({
      presente: true, retorno: { orderNsu: order, transactionNsu: 'ABC123xyz', slug: 'abc-123', captureMethod: 'credit_card' },
    });
  });
  it('slug e capture_method são opcionais e, inválidos, são descartados', () => {
    expect(lerRetornoDoPagamento({ order_nsu: order, transaction_nsu: 'tx1' }).retorno).toEqual({ orderNsu: order, transactionNsu: 'tx1' });
    expect(lerRetornoDoPagamento({ order_nsu: order, transaction_nsu: 'tx1', slug: 'com espaço', capture_method: '<b>' }).retorno)
      .toEqual({ orderNsu: order, transactionNsu: 'tx1' });
  });
  it('sem um dos NSU, ou com NSU fora do padrão, não chama a API mas o endereço ainda é limpo', () => {
    expect(lerRetornoDoPagamento({ order_nsu: order })).toEqual({ presente: true, retorno: null });
    expect(lerRetornoDoPagamento({ transaction_nsu: 'tx1' })).toEqual({ presente: true, retorno: null });
    expect(lerRetornoDoPagamento({ order_nsu: '../../x', transaction_nsu: 'tx1' }).retorno).toBeNull();
    expect(lerRetornoDoPagamento({ order_nsu: order, transaction_nsu: 'a b' }).retorno).toBeNull();
    expect(lerRetornoDoPagamento({ order_nsu: order, transaction_nsu: 'x'.repeat(101) }).retorno).toBeNull();
    expect(lerRetornoDoPagamento({ order_nsu: '', transaction_nsu: 'tx1' }).retorno).toBeNull();
  });
  it('parâmetro repetido (lista) só vale com um valor', () => {
    expect(lerRetornoDoPagamento({ order_nsu: [order], transaction_nsu: ['tx1'] }).retorno).toEqual({ orderNsu: order, transactionNsu: 'tx1' });
    expect(lerRetornoDoPagamento({ order_nsu: [order, 'outro'], transaction_nsu: 'tx1' }).retorno).toBeNull();
  });
  it('sem nenhum parâmetro do retorno, nada a fazer', () => {
    expect(lerRetornoDoPagamento({})).toEqual({ presente: false, retorno: null });
    expect(lerRetornoDoPagamento({ aba: 'x' })).toEqual({ presente: false, retorno: null });
  });
  it('os avisos são neutros: não afirmam que o pagamento foi confirmado', () => {
    expect(AVISO_RETORNO_DO_PAGAMENTO).toBe('Recebemos o retorno do pagamento. A confirmação pode levar alguns instantes.');
    expect(AVISO_RETORNO_SEM_CONFIRMAR).toMatch(/pode levar alguns instantes/);
  });
});

describe('recebimento online: link e selo', () => {
  it('copiar o link: só cobrança aberta e com o recebimento configurado', () => {
    expect(podeCopiarLink({ situacao: 'ABERTA' }, true)).toBe(true);
    expect(podeCopiarLink({ situacao: 'ABERTA' }, false)).toBe(false);
    for (const situacao of ['PAGA', 'CANCELADA', 'ESTORNADA', 'CONTESTADA'] as const) {
      expect(podeCopiarLink({ situacao }, true)).toBe(false);
    }
  });
  it('"Online" é provedor preenchido e diferente de MANUAL', () => {
    expect(ehPagamentoOnline({ provedor: 'INFINITEPAY' })).toBe(true);
    expect(ehPagamentoOnline({ provedor: 'MANUAL' })).toBe(false);
    expect(ehPagamentoOnline({ provedor: null })).toBe(false);
    expect(ehPagamentoOnline({ provedor: '' })).toBe(false);
  });
  it('a baixa online continua sem desfazer pelo app', () => {
    expect(podeDesfazerBaixa({ situacao: 'PAGA', provedor: 'INFINITEPAY' })).toBe(false);
  });
  it('os filtros de situação incluem Estornadas e Contestadas', () => {
    const valores = FILTROS_DE_SITUACAO.map((f) => f.valor);
    expect(valores).toContain('ESTORNADA');
    expect(valores).toContain('CONTESTADA');
    expect(FILTROS_DE_SITUACAO.find((f) => f.valor === 'ESTORNADA')?.rotulo).toBe('Estornadas');
    expect(FILTROS_DE_SITUACAO.find((f) => f.valor === 'RENEGOCIADA')?.rotulo).toBe('Renegociadas');
  });
});

describe('motivo da conferência', () => {
  const todos: MotivoDaConferencia[] = [
    'COBRANCA_CANCELADA', 'COBRANCA_JA_PAGA', 'VALOR_DIFERENTE', 'LINK_DIFERENTE', 'FORMA_DESCONHECIDA',
    'COBRANCA_NAO_ENCONTRADA', 'CONSULTA_FALHOU', 'PAGO_SEM_AVISO', 'ESTORNO_INFORMADO',
  ];
  it('cada motivo tem um texto curto e diferente', () => {
    const textos = todos.map((m) => rotuloDoMotivoDaConferencia(m));
    expect(new Set(textos).size).toBe(todos.length);
    expect(textos).toContain('Cobrança já cancelada');
    expect(textos).toContain('Já estava paga (pagamento em dobro?)');
    expect(textos).toContain('Valor diferente do combinado');
    expect(textos).toContain('Link diferente do da cobrança');
    expect(textos).toContain('Forma de pagamento desconhecida');
    expect(textos).toContain('Cobrança não encontrada');
    expect(textos).toContain('Não foi possível confirmar com a InfinitePay');
    for (const t of textos.filter((x) => !/^(A InfinitePay informou|Pagamento sem o aviso)/.test(x))) expect(t.length).toBeLessThanOrEqual(50);
  });
  it('estorno informado: diz que foi a InfinitePay quem informou e que o ajuste é à mão, sem sugerir que o sistema estornou', () => {
    const texto = rotuloDoMotivoDaConferencia('ESTORNO_INFORMADO');
    expect(texto).toBe('A InfinitePay informou estorno deste pagamento. Confira na sua conta e, se for o caso, ajuste a cobrança à mão.');
    expect(texto).not.toMatch(/estornada|estornamos|desfeit/i);
  });
  it('pago sem o aviso automático: pede para conferir na conta antes de registrar', () => {
    expect(rotuloDoMotivoDaConferencia('PAGO_SEM_AVISO')).toBe('Pagamento sem o aviso automático da InfinitePay. Confira na sua conta se é desta cobrança antes de registrar.');
  });
  it('valor diferente sem o valor pago: diz que ele não veio; com o valor, segue o texto de sempre', () => {
    expect(motivoDaConferencia({ motivo: 'VALOR_DIFERENTE', valorPagoCentavos: null })).toBe('O valor pago não foi informado. Confira na sua conta.');
    expect(motivoDaConferencia({ motivo: 'VALOR_DIFERENTE', valorPagoCentavos: 100 })).toBe('Valor diferente do combinado');
    expect(motivoDaConferencia({ motivo: 'CONSULTA_FALHOU', provedor: 'KIWIFY', valorPagoCentavos: null })).toMatch(/Kiwify/);
  });
  it('o texto do cartão diz que nada é baixado nem desfeito sozinho', () => {
    expect(TEXTO_NADA_E_BAIXADO).toMatch(/nem desfeito sozinho/);
  });
  it('motivo desconhecido ou ausente não quebra', () => {
    expect(rotuloDoMotivoDaConferencia(null)).toBe('Conferir manualmente');
    expect(rotuloDoMotivoDaConferencia('NOVO' as MotivoDaConferencia)).toBe('Conferir manualmente');
  });
});

describe('validarRecebimentoOnline', () => {
  const ok = { infiniteTag: null, apiKey: null };
  it('a InfiniteTag vale com ou sem cifrão, com espaços e em maiúscula', () => {
    expect(validarRecebimentoOnline({ infiniteTag: 'saraiva.team' })).toEqual(ok);
    expect(validarRecebimentoOnline({ infiniteTag: '  $Saraiva_Team ' })).toEqual(ok);
    expect(normalizarInfiniteTag('  $Saraiva_Team ')).toBe('saraiva_team');
    expect(normalizarInfiniteTag('$ abc')).toBe('abc');
    expect(normalizarInfiniteTag(null)).toBe('');
  });
  it('tamanho da InfiniteTag: de 3 a 40', () => {
    expect(validarRecebimentoOnline({ infiniteTag: 'ab' }).infiniteTag).not.toBeNull();
    expect(validarRecebimentoOnline({ infiniteTag: 'abc' }).infiniteTag).toBeNull();
    expect(validarRecebimentoOnline({ infiniteTag: 'a'.repeat(40) }).infiniteTag).toBeNull();
    expect(validarRecebimentoOnline({ infiniteTag: 'a'.repeat(41) }).infiniteTag).not.toBeNull();
    expect(validarRecebimentoOnline({ infiniteTag: '  ' }).infiniteTag).toBe('Informe a sua InfiniteTag.');
  });
  it('InfiniteTag com caractere fora de letras, números, ponto, hífen e sublinhado', () => {
    expect(validarRecebimentoOnline({ infiniteTag: 'meu nome' }).infiniteTag).not.toBeNull();
    expect(validarRecebimentoOnline({ infiniteTag: 'a@b.com' }).infiniteTag).not.toBeNull();
    expect(validarRecebimentoOnline({ infiniteTag: 'ação' }).infiniteTag).not.toBeNull();
    expect(validarRecebimentoOnline({ infiniteTag: '$$abc' }).infiniteTag).not.toBeNull();
  });
  it('a chave é opcional; preenchida, de 10 a 200 caracteres sem espaço', () => {
    expect(validarRecebimentoOnline({ infiniteTag: 'abc', apiKey: '' }).apiKey).toBeNull();
    expect(validarRecebimentoOnline({ infiniteTag: 'abc', apiKey: null }).apiKey).toBeNull();
    expect(validarRecebimentoOnline({ infiniteTag: 'abc', apiKey: '   ' }).apiKey).toBeNull();
    expect(validarRecebimentoOnline({ infiniteTag: 'abc', apiKey: 'a'.repeat(9) }).apiKey).not.toBeNull();
    expect(validarRecebimentoOnline({ infiniteTag: 'abc', apiKey: 'a'.repeat(10) }).apiKey).toBeNull();
    expect(validarRecebimentoOnline({ infiniteTag: 'abc', apiKey: 'a'.repeat(200) }).apiKey).toBeNull();
    expect(validarRecebimentoOnline({ infiniteTag: 'abc', apiKey: 'a'.repeat(201) }).apiKey).not.toBeNull();
    expect(validarRecebimentoOnline({ infiniteTag: 'abc', apiKey: 'abcde fghijk' }).apiKey).not.toBeNull();
  });
  it('a mensagem de erro nunca repete a chave digitada', () => {
    const erros = validarRecebimentoOnline({ infiniteTag: 'abc', apiKey: 'segredo com espaco' });
    expect(erros.apiKey).not.toBeNull();
    expect(erros.apiKey).not.toContain('segredo');
  });
});

describe('sem boleto', () => {
  it('nenhum texto do financeiro fala em boleto', () => {
    const textos = [
      ...FORMAS_MANUAIS.map((f) => f.rotulo),
      ...(['DINHEIRO', 'PIX_DIRETO', 'TRANSFERENCIA', 'OUTRO', 'PIX', 'CARTAO'] as const).map((f) => rotuloDaForma(f)),
      ...FILTROS_DE_SITUACAO.map((f) => f.rotulo),
      ...DEFINICOES_DO_PAINEL.flatMap((d) => [d.termo, d.explicacao]),
      ...LIMITES_DOS_DADOS,
      AVISO_LIQUIDO,
      TEXTO_COMBINE_COM_O_TREINADOR,
      ...TEXTO_JUROS_DO_PARCELAMENTO,
      TEXTO_RECEBIMENTO_ONLINE,
      TEXTO_SEM_CONFIGURAR_O_RECEBIMENTO,
      ...ITENS_DA_CHAVE_DO_RECEBIMENTO,
      TEXTO_NADA_E_BAIXADO,
    ];
    for (const t of textos) expect(t).not.toMatch(/boleto/i);
  });
  it('a forma BOLETO não existe mais: cai em "—"', () => {
    expect(rotuloDaForma('BOLETO' as never)).toBe('—');
  });
});

describe('identificação da cobrança na lista', () => {
  it('id curto, CPF mascarado e emissão no dia de Brasília', () => {
    expect(idCurtoDaCobranca('c0000000-0000-4000-8000-0000003f9a2c')).toBe('003F9A2C');
    expect(cpfMascarado('123.456.789-09')).toBe('***.456.789-**');
    expect(cpfMascarado('12345678909')).toBe('***.456.789-**');
    expect(cpfMascarado(null)).toBeNull();
    expect(cpfMascarado('123')).toBeNull();
    // 01:30 UTC ainda é o dia anterior em Brasília.
    expect(emissaoDaCobranca({ criadoEm: '2026-10-02T01:30:00Z' })).toBe('2026-10-01');
    expect(emissaoDaCobranca({ criadoEm: undefined })).toBeNull();
    expect(emissaoDaCobranca({ criadoEm: 'ontem' })).toBeNull();
  });
});

describe('planos do filtro das cobranças', () => {
  it('ativos primeiro, arquivado marcado, nome repetido com o valor, id repetido uma vez', () => {
    const p = (id: string, nome: string, valorCentavos: number, arquivado = false) => ({ id, nome, valorCentavos, arquivado });
    expect(opcoesDePlanoDoFiltro([p('3', 'Mensal', 20000, true), p('1', 'Mensal', 15000), p('2', 'Trimestral', 40000), p('1', 'Mensal', 15000)]))
      .toEqual([
        { valor: '1', rotulo: 'Mensal · R$\u00a0150,00' },
        { valor: '2', rotulo: 'Trimestral' },
        { valor: '3', rotulo: 'Mensal · R$\u00a0200,00 (arquivado)' },
      ]);
    expect(opcoesDePlanoDoFiltro([])).toEqual([]);
  });
});

describe('pagamentos em lote', () => {
  const c = (id: string, situacao: 'ABERTA' | 'PAGA' | 'CANCELADA' = 'ABERTA', valorCentavos = 100) => ({ id, situacao, valorCentavos });

  it('só em aberto entra; alternar mantém a ordem', () => {
    let s = alternarNoLote([], c('a'));
    s = alternarNoLote(s, c('b'));
    s = alternarNoLote(s, c('p', 'PAGA'));
    expect(s.map((x) => x.id)).toEqual(['a', 'b']);
    expect(alternarNoLote(s, c('a')).map((x) => x.id)).toEqual(['b']);
  });

  it('todas desta página: marca só as elegíveis, desmarca só as da página', () => {
    const pagina = [c('a'), c('p', 'PAGA'), c('b')];
    const marcadas = marcarPaginaNoLote([c('z')], pagina, true);
    expect(marcadas.map((x) => x.id)).toEqual(['z', 'a', 'b']);
    expect(marcarPaginaNoLote(marcadas, pagina, true)).toHaveLength(3);
    expect(estadoDaPaginaNoLote([], pagina)).toBe('nenhuma');
    expect(estadoDaPaginaNoLote(marcadas, pagina)).toBe('todas');
    expect(estadoDaPaginaNoLote([c('a')], pagina)).toBe('algumas');
    expect(marcarPaginaNoLote(marcadas, pagina, false).map((x) => x.id)).toEqual(['z']);
    expect(estadoDaPaginaNoLote([], [c('p', 'PAGA'), c('x', 'CANCELADA')])).toBeNull();
  });

  it('total, contagem e limite de 100', () => {
    expect(totalDoLote([c('a', 'ABERTA', 15000), c('b', 'ABERTA', 9990)])).toBe(24990);
    expect(totalDoLote([])).toBe(0);
    expect(contagemDoLote(1)).toBe('1 cobrança selecionada');
    expect(contagemDoLote(3)).toBe('3 cobranças selecionadas');
    expect(problemaDoLote(0)).toBe('Selecione ao menos uma cobrança em aberto.');
    expect(problemaDoLote(LIMITE_DO_LOTE)).toBeNull();
    expect(problemaDoLote(101)).toBe('O limite é de 100 cobranças por vez. Tire 1 cobrança da seleção.');
    expect(problemaDoLote(150)).toBe('O limite é de 100 cobranças por vez. Tire 50 cobranças da seleção.');
  });

  it('resultado: cobrança que já estava paga não conta como registrada agora', () => {
    const r = resumoDoLote(['a', 'b'], [{ cobrancaId: 'a', ok: true, codigo: null }, { cobrancaId: 'b', ok: true, codigo: 'JA_ESTAVA_PAGA' }]);
    expect(r).toMatchObject({ tom: 'sucesso', certos: 1, falhas: 0, texto: '1 pagamento registrado. 1 já estava paga, sem alteração.' });
    expect(r.itens[1]).toEqual({ cobrancaId: 'b', ok: true, motivo: 'Já estava paga; nada foi alterado.' });
    expect(resumoDoLote(['a'], [{ cobrancaId: 'a', ok: true, codigo: 'JA_ESTAVA_PAGA' }]).texto).toBe('Nenhum pagamento novo: todas já estavam pagas.');
  });

  it('resultado: tudo certo, parcial (nunca sucesso), nenhum; item sem resposta é falha', () => {
    expect(resumoDoLote(['a', 'b'], [{ cobrancaId: 'a', ok: true, codigo: null }, { cobrancaId: 'b', ok: true, codigo: null }]))
      .toMatchObject({ tom: 'sucesso', certos: 2, falhas: 0, texto: '2 pagamentos registrados.' });
    const parcial = resumoDoLote(['a', 'b', 'c'], [
      { cobrancaId: 'a', ok: true, codigo: null },
      { cobrancaId: 'b', ok: false, codigo: 'COBRANCA_NAO_ABERTA' },
    ]);
    expect(parcial.tom).toBe('atencao');
    expect(parcial.texto).toBe('1 de 3 registrados. 2 não foram registrados: veja o motivo abaixo.');
    expect(parcial.itens).toEqual([
      { cobrancaId: 'a', ok: true, motivo: null },
      { cobrancaId: 'b', ok: false, motivo: 'A cobrança não está mais em aberto.' },
      { cobrancaId: 'c', ok: false, motivo: 'O servidor não respondeu por esta cobrança.' },
    ]);
    expect(resumoDoLote(['a'], [{ cobrancaId: 'a', ok: false, codigo: 'CONFLITO_EDICAO' }]))
      .toMatchObject({ tom: 'perigo', texto: 'O pagamento não foi registrado.' });
    expect(motivoDoItemDoLote('QUALQUER_OUTRO')).toBe('Erro inesperado ao registrar.');
    expect(motivoDoItemDoLote('COBRANCA_NAO_ENCONTRADA')).toBe('A cobrança não foi encontrada.');
  });
});

describe('cobrança de saída', () => {
  const semEspacoDaSaida = (t: string | null) => (t ?? '').replace(/ /g, ' ');
  it('rótulo e selo do tipo: só a saída tem selo, e nunca se chama Mensalidade', () => {
    expect(rotuloDoTipoDaCobranca('MENSALIDADE')).toBe('Mensalidade');
    expect(rotuloDoTipoDaCobranca('SAIDA')).toBe('Cobrança de saída');
    expect(rotuloDoTipoDaCobranca(undefined)).toBe('Mensalidade');
    expect(seloDoTipoDaCobranca('SAIDA')).toEqual({ tom: 'neutro', rotulo: 'Saída' });
    expect(seloDoTipoDaCobranca('MENSALIDADE')).toBeNull();
  });
  it('comoPagar: a saída só informa, na web e no celular, com a chave ligada ou não, com ou sem recebimento online', () => {
    for (const plataforma of ['web', 'ios', 'android'] as const) {
      for (const chaves of [{}, { pagarNoIos: true, pagarNoAndroid: true }]) {
        for (const online of [true, false]) expect(comoPagar(plataforma, online, chaves, 'SAIDA')).toBe('informar');
      }
    }
    expect(comoPagar('web', true, {}, 'MENSALIDADE')).toBe('botao');
    expect(comoPagar('web', true, {})).toBe('botao');
  });
  it('a saída não tem link para copiar', () => {
    expect(podeCopiarLink({ situacao: 'ABERTA', tipo: 'SAIDA' }, true)).toBe(false);
    expect(podeCopiarLink({ situacao: 'ABERTA', tipo: 'MENSALIDADE' }, true)).toBe(true);
    expect(podeCopiarLink({ situacao: 'ABERTA' }, true)).toBe(true);
  });
  it('a linha de informação do aluno nunca diz "Mensalidade" para a saída', () => {
    const base = { situacao: 'ABERTA' as const, vencida: false, vencimento: '2026-11-20', valorCentavos: 45_000, pagoEm: null };
    expect(semEspacoDaSaida(informacaoDaCobranca({ ...base, tipo: 'SAIDA' }))).toBe('Cobrança de saída de R$\u00a0450,00, vence em 20/11');
    expect(semEspacoDaSaida(informacaoDaCobranca({ ...base, tipo: 'MENSALIDADE' }))).toBe('Mensalidade de R$\u00a0450,00, vence em 20/11');
    expect(informacaoDaCobranca({ ...base, vencida: true, tipo: 'SAIDA' })).toBe('Em aberto desde 20/11');
  });
});

describe('cobrança avulsa: rótulo, selo e linha da lista', () => {
  it('rótulo e selo do tipo: a avulsa tem o selo "Avulsa" neutro, como a saída', () => {
    expect(rotuloDoTipoDaCobranca('AVULSA')).toBe('Cobrança avulsa');
    expect(ROTULO_COBRANCA_AVULSA).toBe('Cobrança avulsa');
    expect(seloDoTipoDaCobranca('AVULSA')).toEqual({ tom: 'neutro', rotulo: 'Avulsa' });
    expect(seloDoTipoDaCobranca('SAIDA')).toEqual({ tom: 'neutro', rotulo: 'Saída' });
    expect(seloDoTipoDaCobranca('MENSALIDADE')).toBeNull();
  });
  it('a coluna do plano: a avulsa mostra a descrição (ou o rótulo), as outras o plano ou "—"', () => {
    expect(nomeNaListaDaCobranca({ tipo: 'AVULSA', planoNome: null, descricao: 'Camiseta (Parcela 1/3)' })).toBe('Camiseta (Parcela 1/3)');
    expect(nomeNaListaDaCobranca({ tipo: 'AVULSA', planoNome: null, descricao: '  ' })).toBe('Cobrança avulsa');
    expect(nomeNaListaDaCobranca({ tipo: 'AVULSA', planoNome: null, descricao: null })).toBe('Cobrança avulsa');
    expect(nomeNaListaDaCobranca({ tipo: 'MENSALIDADE', planoNome: 'Consultoria mensal', descricao: null })).toBe('Consultoria mensal');
    expect(nomeNaListaDaCobranca({ tipo: 'SAIDA', planoNome: null, descricao: null })).toBe('—');
  });
  it('a referência da cobrança: o mês da competência; a avulsa pela descrição, nunca "—"', () => {
    expect(referenciaDaCobranca({ tipo: 'MENSALIDADE', competencia: '2026-10-05', descricao: null })).toBe('10/2026');
    expect(referenciaDaCobranca({ tipo: 'SAIDA', competencia: '2026-10-19' })).toBe('10/2026');
    expect(referenciaDaCobranca({ tipo: 'AVULSA', competencia: null, descricao: ' Camiseta (Parcela 2/3) ' })).toBe('Camiseta (Parcela 2/3)');
    expect(referenciaDaCobranca({ tipo: 'AVULSA', competencia: null, descricao: null })).toBe('Cobrança avulsa');
    // Dado do aparelho do aluno, sem `descricao`.
    expect(referenciaDaCobranca({ tipo: 'AVULSA', competencia: null })).toBe('Cobrança avulsa');
  });
  it('o selo da tabela: a vencida diz há quantos dias ("há 1 dia" no singular); sem os dias, ou vencida hoje, só "Vencida"', () => {
    const aberta = { situacao: 'ABERTA' as const, vencida: true };
    expect(seloDaCobrancaNaTabela({ ...aberta, diasDeAtraso: 16 })).toEqual({ tom: 'perigo', rotulo: 'Vencida há 16 dias' });
    expect(seloDaCobrancaNaTabela({ ...aberta, diasDeAtraso: 1 })).toEqual({ tom: 'perigo', rotulo: 'Vencida há 1 dia' });
    expect(seloDaCobrancaNaTabela({ ...aberta, diasDeAtraso: 197 }).rotulo).toBe('Vencida há 197 dias');
    expect(seloDaCobrancaNaTabela({ ...aberta, diasDeAtraso: 0 }).rotulo).toBe('Vencida');
    expect(seloDaCobrancaNaTabela({ ...aberta, diasDeAtraso: null }).rotulo).toBe('Vencida');
    expect(seloDaCobrancaNaTabela({ situacao: 'ABERTA', vencida: false, diasDeAtraso: null })).toEqual({ tom: 'atencao', rotulo: 'A vencer' });
    expect(seloDaCobrancaNaTabela({ situacao: 'PAGA', vencida: false, diasDeAtraso: 9 }).rotulo).toBe('Paga');
  });
  it('a competência da tabela: só MM/AAAA; avulsa e parcela de acordo, "—" (nunca a descrição)', () => {
    expect(competenciaDaCobranca({ tipo: 'MENSALIDADE', competencia: '2026-10-05' })).toBe('10/2026');
    expect(competenciaDaCobranca({ tipo: 'SAIDA', competencia: '2026-10-19' })).toBe('10/2026');
    expect(competenciaDaCobranca({ tipo: 'AVULSA', competencia: null })).toBe('—');
    expect(competenciaDaCobranca({ tipo: 'RENEGOCIACAO', competencia: null })).toBe('—');
    expect(competenciaDaCobranca({ tipo: 'MENSALIDADE', competencia: null })).toBe('—');
  });
  it('a linha do aluno chama a avulsa de "Cobrança avulsa", nunca de Mensalidade', () => {
    const base = { situacao: 'ABERTA' as const, vencida: false, vencimento: '2026-12-05', valorCentavos: 15_000, pagoEm: null };
    expect(informacaoDaCobranca({ ...base, tipo: 'AVULSA' })).toBe('Cobrança avulsa de R$\u00a0150,00, vence em 05/12');
    expect(informacaoDaCobranca({ ...base, vencida: true, tipo: 'AVULSA' })).toBe('Em aberto desde 05/12');
  });
  it('a linha da lista do treinador aceita a avulsa (competência nula não entra na conta)', () => {
    const c = { valorCentavos: 15_000, situacao: 'ABERTA' as const, vencida: false, vencimento: '2026-12-05', diasDeAtraso: null, pagoEm: null, forma: null };
    expect(resumoDaCobranca(c, '2026-11-17')).toBe('R$\u00a0150,00 · vence 05/12');
  });
});

describe('ações de pagamento do aluno (formas de recebimento, D7)', () => {
  type Forma = 'INFINITEPAY' | 'LINK_PROPRIO' | 'PIX' | 'MANUAL';
  const ligadas = { pagarNoIos: true, pagarNoAndroid: true };
  const todas: readonly Forma[] = ['INFINITEPAY', 'LINK_PROPRIO', 'PIX', 'MANUAL'];
  const acoes = (plataforma: 'web' | 'ios' | 'android', online: boolean, chaves: object, tipo: 'MENSALIDADE' | 'SAIDA' | 'AVULSA', formas: readonly Forma[], temLinkProprio = true) =>
    acoesDePagamentoDoAluno(plataforma, online, chaves, tipo, { formas, temLinkProprio });

  it('web com tudo ligado: Pagar (InfinitePay), Pagar (link próprio) e Copiar código Pix; o Manual não é ação', () => {
    expect(acoes('web', true, {}, 'MENSALIDADE', todas)).toEqual(['PAGAR_INFINITEPAY', 'PAGAR_LINK_PROPRIO', 'COPIAR_PIX']);
    expect(comoPagar('web', true, {}, 'MENSALIDADE', { formas: todas, temLinkProprio: true })).toBe('botao');
  });
  it('cada forma sozinha', () => {
    expect(acoes('web', true, {}, 'MENSALIDADE', ['INFINITEPAY'])).toEqual(['PAGAR_INFINITEPAY']);
    expect(acoes('web', true, {}, 'MENSALIDADE', ['LINK_PROPRIO'])).toEqual(['PAGAR_LINK_PROPRIO']);
    expect(acoes('web', true, {}, 'MENSALIDADE', ['PIX'])).toEqual(['COPIAR_PIX']);
  });
  it('só o Manual (ou nenhuma forma): sem ação, o treinador combina e a web mostra a frase', () => {
    for (const formas of [['MANUAL'], []] as Forma[][]) {
      expect(acoes('web', true, {}, 'MENSALIDADE', formas)).toEqual([]);
      expect(comoPagar('web', true, {}, 'MENSALIDADE', { formas })).toBe('combinar');
    }
    expect(textoDeComoPagar('combinar')).toBe(TEXTO_COMBINE_COM_O_TREINADOR);
  });
  it('celular com a chave desligada: NENHUMA ação (nem o Pix) e nenhuma frase, com qualquer combinação de formas', () => {
    for (const plataforma of ['ios', 'android'] as const) {
      for (const chaves of [{}, { pagarNoIos: false, pagarNoAndroid: false }, { pagarNoIos: plataforma === 'android', pagarNoAndroid: plataforma === 'ios' }]) {
        expect(acoes(plataforma, true, chaves, 'MENSALIDADE', todas)).toEqual([]);
        const modo = comoPagar(plataforma, true, chaves, 'MENSALIDADE', { formas: todas, temLinkProprio: true });
        expect(modo).toBe('informar');
        expect(textoDeComoPagar(modo)).toBeNull();
        expect(textoDasAbertasDoAluno(modo, [modo, comoPagar(plataforma, true, chaves, 'SAIDA')])).toBeNull();
      }
    }
  });
  it('celular com a chave ligada: as mesmas ações da web', () => {
    expect(acoes('ios', true, { pagarNoIos: true }, 'MENSALIDADE', todas)).toEqual(['PAGAR_INFINITEPAY', 'PAGAR_LINK_PROPRIO', 'COPIAR_PIX']);
    expect(acoes('android', true, ligadas, 'AVULSA', ['PIX', 'MANUAL'])).toEqual(['COPIAR_PIX']);
  });
  it('a saída só informa, em qualquer plataforma e com qualquer forma', () => {
    for (const plataforma of ['web', 'ios', 'android'] as const) {
      expect(acoes(plataforma, true, ligadas, 'SAIDA', todas)).toEqual([]);
      expect(comoPagar(plataforma, true, ligadas, 'SAIDA', { formas: todas, temLinkProprio: true })).toBe('informar');
    }
  });
  it('a avulsa não tem o link do plano; a mensalidade só tem com o link no plano', () => {
    expect(acoes('web', true, {}, 'AVULSA', todas)).toEqual(['PAGAR_INFINITEPAY', 'COPIAR_PIX']);
    expect(acoes('web', true, {}, 'MENSALIDADE', todas, false)).toEqual(['PAGAR_INFINITEPAY', 'COPIAR_PIX']);
    expect(acoesDePagamentoDoAluno('web', true, {}, 'MENSALIDADE', { formas: ['LINK_PROPRIO'] })).toEqual([]);
  });
  it('InfinitePay ligada na lista mas sem recebimento online (pagamentoOnline falso): sem "Pagar"', () => {
    expect(acoes('web', false, {}, 'MENSALIDADE', ['INFINITEPAY', 'MANUAL'])).toEqual([]);
    expect(comoPagar('web', false, {}, 'MENSALIDADE', { formas: ['INFINITEPAY', 'MANUAL'] })).toBe('combinar');
  });
  it('sem a lista de formas vale o de antes: InfinitePay só com pagamentoOnline', () => {
    expect(acoesDePagamentoDoAluno('web', true, {})).toEqual(['PAGAR_INFINITEPAY']);
    expect(acoesDePagamentoDoAluno('web', false, {})).toEqual([]);
    expect(acoesDePagamentoDoAluno('web', true, {}, null)).toEqual(['PAGAR_INFINITEPAY']);
  });
  it('rótulos: "Pagar" quando é um só; com os dois Pagar, cada um diz de onde vem', () => {
    expect(rotuloDaAcaoDePagamento('PAGAR_INFINITEPAY', ['PAGAR_INFINITEPAY', 'COPIAR_PIX'])).toBe('Pagar');
    expect(rotuloDaAcaoDePagamento('PAGAR_LINK_PROPRIO', ['PAGAR_LINK_PROPRIO'])).toBe('Pagar');
    expect(rotuloDaAcaoDePagamento('COPIAR_PIX', ['COPIAR_PIX'])).toBe('Copiar código Pix');
    const duas = ['PAGAR_INFINITEPAY', 'PAGAR_LINK_PROPRIO', 'COPIAR_PIX'] as const;
    expect(rotuloDaAcaoDePagamento('PAGAR_INFINITEPAY', duas)).toBe('Pagar pela InfinitePay');
    expect(rotuloDaAcaoDePagamento('PAGAR_LINK_PROPRIO', duas)).toBe('Pagar pelo link do treinador');
  });
  it('Overtraining Pay disponível: abre checkout transparente no app como ação primária, respeitando plataforma e saída', () => {
    expect(acoesDePagamentoDoAluno('web', false, {}, 'MENSALIDADE', { overtrainingPayDisponivel: true, formas: ['MANUAL'] })).toEqual(['PAGAR_OVERTRAINING_PAY']);
    expect(comoPagar('web', false, {}, 'MENSALIDADE', { overtrainingPayDisponivel: true, formas: ['MANUAL'] })).toBe('botao');
    expect(rotuloDaAcaoDePagamento('PAGAR_OVERTRAINING_PAY', ['PAGAR_OVERTRAINING_PAY'])).toBe('Pagar agora');
    expect(rotuloDaAcaoDePagamento('PAGAR_OVERTRAINING_PAY', ['PAGAR_OVERTRAINING_PAY', 'PAGAR_INFINITEPAY'])).toBe('Pagar no app');
    expect(rotuloDaAcaoDePagamento('PAGAR_INFINITEPAY', ['PAGAR_OVERTRAINING_PAY', 'PAGAR_INFINITEPAY'])).toBe('Pagar pela InfinitePay');
    expect(acoesDePagamentoDoAluno('ios', true, { pagarNoIos: false }, 'MENSALIDADE', { overtrainingPayDisponivel: true })).toEqual([]);
    expect(acoesDePagamentoDoAluno('web', true, {}, 'SAIDA', { overtrainingPayDisponivel: true })).toEqual([]);
  });
  it('Overtraining Pay no celular: Pix e cartão seguem a chave da plataforma; desligada, só informa (nenhuma ação)', () => {
    const op = { overtrainingPayDisponivel: true, formas: ['MANUAL'] } as const;
    expect(acoesDePagamentoDoAluno('ios', false, {}, 'MENSALIDADE', op)).toEqual([]);
    expect(comoPagar('ios', false, {}, 'MENSALIDADE', op)).toBe('informar');
    expect(comoPagar('android', false, { pagarNoIos: true, pagarNoAndroid: false }, 'MENSALIDADE', op)).toBe('informar');
    expect(comoPagar('ios', false, { pagarNoIos: false, pagarNoAndroid: true }, 'AVULSA', op)).toBe('informar');
    expect(acoesDePagamentoDoAluno('android', false, { pagarNoAndroid: true }, 'MENSALIDADE', op)).toEqual(['PAGAR_OVERTRAINING_PAY']);
    expect(comoPagar('ios', false, { pagarNoIos: true }, 'MENSALIDADE', op)).toBe('botao');
  });
});
