import { ErroApi, MENSAGEM_SEM_CONEXAO } from '@plataforma/web';

import type { AjusteDaCobranca } from '../api/financeiroTipos';
import {
  ajusteNaFolha, AVISO_DE_CONFLITO_DO_AJUSTE, avisoDoDescontoDado, avisoDoVencimentoMudado, chaveDoDesconto, descontoDigitado, limiteDoNovoVencimento,
  linhasDaPrevia, MENSAGEM_PERCENTUAL, MOTIVO_AJUSTE_SEM_TEXTO, motivoParaEnvio, percentualDaTela, resumoDoVencimento, textoDaPrevia,
  traduzirErroDoAjuste, validarNovoVencimento,
} from './ajusteDeCobranca';

const HOJE = '2026-10-19';
const nbsp = (t: string) => t.replace(/ /g, ' ');

describe('ajusteNaFolha', () => {
  const tudo: AjusteDaCobranca = { permitido: true, motivo: null, descontoPermitido: true, descontoMotivo: null };
  const aberta = { situacao: 'ABERTA' as const, ajuste: tudo };
  const com = (ajuste: Partial<AjusteDaCobranca>) => ajusteNaFolha({ situacao: 'ABERTA', ajuste: { ...tudo, ...ajuste } }, true);

  it('só com permissão, em aberto e com o `ajuste` da API', () => {
    expect(ajusteNaFolha(aberta, true)).toEqual({ vencimentoPermitido: true, mostraDesconto: true, motivo: null });
    expect(ajusteNaFolha(aberta, false)).toBeNull();
    expect(ajusteNaFolha({ ...aberta, situacao: 'PAGA' }, true)).toBeNull();
    expect(ajusteNaFolha({ situacao: 'ABERTA', ajuste: undefined }, true)).toBeNull();
  });

  it('só o desconto indisponível (contrato fechado, acordo): sem "Dar desconto" e com o motivo dele, se a API escreveu', () => {
    expect(com({ descontoPermitido: false, descontoMotivo: ' Parcela de contrato fechado: o valor segue o contrato. ' }))
      .toEqual({ vencimentoPermitido: true, mostraDesconto: false, motivo: 'Parcela de contrato fechado: o valor segue o contrato.' });
    expect(com({ descontoPermitido: false, descontoMotivo: '  ' })).toEqual({ vencimentoPermitido: true, mostraDesconto: false, motivo: null });
  });

  it('os dois indisponíveis: o motivo do vencimento uma vez, ou um texto padrão (nunca desabilitado sem explicar)', () => {
    const kiwify = 'Mensalidade cobrada pela Kiwify.';
    expect(com({ permitido: false, motivo: kiwify, descontoPermitido: false, descontoMotivo: kiwify }))
      .toEqual({ vencimentoPermitido: false, mostraDesconto: false, motivo: kiwify });
    expect(com({ permitido: false, motivo: '  ', descontoPermitido: false, descontoMotivo: 'Outro.' }))
      .toEqual({ vencimentoPermitido: false, mostraDesconto: false, motivo: MOTIVO_AJUSTE_SEM_TEXTO });
  });
});

describe('validarNovoVencimento', () => {
  it('limite de um ano preso ao fim do mês', () => {
    expect(limiteDoNovoVencimento(HOJE)).toBe('2027-10-19');
    expect(limiteDoNovoVencimento('2028-02-29')).toBe('2029-02-28');
  });

  it('vazio, inválida, antes de hoje, além de um ano e igual à atual', () => {
    expect(validarNovoVencimento('', '2026-10-05', HOJE).erro).toBe('Informe a nova data de vencimento.');
    expect(validarNovoVencimento('31/02/2027', '2026-10-05', HOJE).erro).toBe('Data inválida. Use DD/MM/AAAA.');
    expect(validarNovoVencimento('18/10/2026', '2026-10-05', HOJE).erro).toBe('A nova data não pode ser antes de hoje.');
    expect(validarNovoVencimento('20/10/2027', '2026-10-05', HOJE).erro).toBe('A nova data pode ir até 19/10/2027, um ano à frente.');
    expect(validarNovoVencimento('26/10/2026', '2026-10-26', HOJE).erro).toBe('Escolha uma data diferente do vencimento atual.');
  });

  it('hoje e o último dia valem', () => {
    expect(validarNovoVencimento('19/10/2026', '2026-10-05', HOJE)).toEqual({ iso: '2026-10-19', erro: null });
    expect(validarNovoVencimento('19/10/2027', '2026-10-05', HOJE)).toEqual({ iso: '2027-10-19', erro: null });
  });

  it('resumo e aviso', () => {
    expect(resumoDoVencimento('2026-10-05', '2026-11-10')).toBe('Vence em 05/10/2026 → 10/11/2026');
    expect(avisoDoVencimentoMudado({ vencimento: '2026-11-10' })).toBe('Vencimento mudado para 10/11/2026.');
  });
});

describe('desconto', () => {
  it('percentual de 0,01 a 100 com até 2 casas, lido em centésimos', () => {
    expect(percentualDaTela('')).toBeNull();
    expect(percentualDaTela('0,01')).toBe(0.01);
    expect(percentualDaTela('12,5')).toBe(12.5);
    expect(percentualDaTela('33,33')).toBe(33.33);
    expect(percentualDaTela('100')).toBe(100);
    expect(percentualDaTela('100,01')).toBeUndefined();
    expect(percentualDaTela('0')).toBeUndefined();
    expect(percentualDaTela('0,00')).toBeUndefined();
    expect(percentualDaTela('1,234')).toBeUndefined();
    expect(percentualDaTela('abc')).toBeUndefined();
  });

  it('o corpo leva exatamente um dos dois campos', () => {
    expect(descontoDigitado('VALOR', '')).toEqual({ corpo: null, erro: null });
    expect(descontoDigitado('VALOR', 'R$ 25,50')).toEqual({ corpo: { valorCentavos: 2_550 }, erro: null });
    expect(descontoDigitado('VALOR', 'R$ 0,00').corpo).toBeNull();
    expect(descontoDigitado('PERCENTUAL', '10')).toEqual({ corpo: { percentual: 10 }, erro: null });
    expect(descontoDigitado('PERCENTUAL', '150')).toEqual({ corpo: null, erro: MENSAGEM_PERCENTUAL });
  });

  it('a chave separa modo e valor (a prévia de 10 % não vale para R$ 10)', () => {
    expect(chaveDoDesconto({ valorCentavos: 1_000 })).not.toBe(chaveDoDesconto({ percentual: 10 }));
    expect(chaveDoDesconto({ percentual: 10 })).toBe(chaveDoDesconto({ percentual: 10 }));
  });

  it('a prévia é desenhada como veio, sem conta', () => {
    const previa = { valorAtualCentavos: 15_000, descontoCentavos: 1_500, valorFinalCentavos: 13_500 };
    expect(linhasDaPrevia(previa).map((l) => `${l.rotulo} ${nbsp(l.valor)}`)).toEqual(['Valor atual R$ 150,00', 'Desconto −R$ 15,00', 'Valor final R$ 135,00']);
    expect(nbsp(textoDaPrevia(previa))).toBe('Valor atual R$ 150,00 · Desconto R$ 15,00 · Valor final R$ 135,00');
    expect(nbsp(avisoDoDescontoDado({ valorCentavos: 13_500 }))).toBe('Desconto dado. A cobrança passou a R$ 135,00.');
  });
});

describe('motivoParaEnvio', () => {
  it('em branco não vai; com texto vai aparado', () => {
    expect(motivoParaEnvio('   ')).toEqual({});
    expect(motivoParaEnvio('  combinado  ')).toEqual({ motivo: 'combinado' });
  });
});

describe('traduzirErroDoAjuste', () => {
  it('conflito, 404 e não aberta recarregam', () => {
    expect(traduzirErroDoAjuste(new ErroApi(409, 'CONFLITO_EDICAO', 'x'), 'confirmar')).toEqual({ tipo: 'recarregar', mensagem: AVISO_DE_CONFLITO_DO_AJUSTE });
    expect(traduzirErroDoAjuste(new ErroApi(409, 'COBRANCA_NAO_ABERTA', 'x'), 'confirmar').tipo).toBe('recarregar');
    expect(traduzirErroDoAjuste(new ErroApi(404, 'NAO_ENCONTRADO', 'x'), 'previa').tipo).toBe('recarregar');
  });

  it('indisponível: a mensagem da API no campo e a lista recarrega', () => {
    expect(traduzirErroDoAjuste(new ErroApi(409, 'AJUSTE_INDISPONIVEL', 'Mensalidade cobrada pela Kiwify.'), 'previa'))
      .toEqual({ tipo: 'campo', campo: 'principal', mensagem: 'Mensalidade cobrada pela Kiwify.', indisponivel: true });
  });

  it('inválido: o campo apontado pela API, senão a mensagem no campo principal', () => {
    expect(traduzirErroDoAjuste(new ErroApi(422, 'AJUSTE_INVALIDO', 'x', [{ field: 'motivo', message: 'Até 300 caracteres.' }]), 'confirmar'))
      .toEqual({ tipo: 'campo', campo: 'motivo', mensagem: 'Até 300 caracteres.', indisponivel: false });
    expect(traduzirErroDoAjuste(new ErroApi(422, 'AJUSTE_INVALIDO', 'x', [{ field: 'vencimento', message: 'Data igual à atual.' }]), 'confirmar'))
      .toEqual({ tipo: 'campo', campo: 'principal', mensagem: 'Data igual à atual.', indisponivel: false });
    expect(traduzirErroDoAjuste(new ErroApi(422, 'AJUSTE_INVALIDO', 'O valor final precisa ser de pelo menos R$ 0,01.'), 'previa'))
      .toEqual({ tipo: 'campo', campo: 'principal', mensagem: 'O valor final precisa ser de pelo menos R$ 0,01.', indisponivel: false });
  });

  it('sem conexão e o resto ficam na folha', () => {
    expect(traduzirErroDoAjuste(new ErroApi(0, null, MENSAGEM_SEM_CONEXAO), 'confirmar'))
      .toEqual({ tipo: 'geral', mensagem: 'Sem conexão com o servidor. Confira a internet e tente de novo.' });
    expect(traduzirErroDoAjuste(new ErroApi(403, 'PERMISSAO_NEGADA', 'Você não pode alterar o financeiro.'), 'confirmar'))
      .toEqual({ tipo: 'geral', mensagem: 'Você não pode alterar o financeiro.' });
  });
});
