import type { ContaFinanceira } from '../api/financeiroTipos';
import { PALETAS, contraste, textoSobre } from '../tema/tokens';
import { BANCOS, DATA_DA_LISTA_DE_BANCOS } from './bancos';
import {
  bancoEDados, bancoPeloCodigo, buscarBancos, COMUNS, detalheDaConta, errosDosDados, linhasDosDados, ajudaDoSaldoInicial, nomeAoTrocarBanco, OPCOES_DE_BANCO, OUTRO_BANCO, siglaDoBanco,
  temDadosGuardados, textoDosDados, type FormularioDosDados,
} from './contaBancaria';

const NADA = { temTitular: false, temAgencia: false, finalDaConta: null, modalidade: null };
const conta = (c: Partial<ContaFinanceira> = {}): ContaFinanceira => ({
  id: 'c1', nome: 'Nubank', tipo: 'BANCO', saldoInicialCentavos: 0, dataInicial: '2026-01-01', arquivada: false, saldoCentavos: 0, temMovimentacao: false, versao: 1,
  bancoCodigo: null, dados: NADA, ...c,
});
const GUARDADA = conta({ bancoCodigo: '260', dados: { temTitular: true, temAgencia: true, finalDaConta: '4821', modalidade: 'CORRENTE' } });
const VAZIO: FormularioDosDados = { titular: '', agencia: '', numero: '', modalidade: '' };
const formulario = (f: Partial<Parameters<typeof bancoEDados>[0]> = {}): Parameters<typeof bancoEDados>[0] => ({ tipo: 'BANCO', banco: '', dados: VAZIO, remover: false, ...f });

describe('lista de bancos do Banco Central', () => {
  it('só tem código de três dígitos, sem repetir, com nome, e traz a data', () => {
    expect(BANCOS).toHaveLength(463);
    expect(new Set(BANCOS.map(([c]) => c)).size).toBe(463);
    for (const [codigo, nome, curto] of BANCOS) {
      expect(codigo).toMatch(/^\d{3}$/);
      expect(nome.trim() && curto.trim()).toBeTruthy();
    }
    expect(DATA_DA_LISTA_DE_BANCOS).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });

  it('lê acento e vírgula do arquivo', () => {
    expect(BANCOS).toContainEqual(['341', 'Itaú Unibanco S.A.', 'Itaú Unibanco']);
    expect(bancoPeloCodigo('539')?.nome).toBe('Santinvest S.A. - Credito, Financiamento e Investimentos');
  });

  it('os mais usados são os códigos certos: o nome do Banco Central confere', () => {
    const noBc = { '001': /Banco do Brasil/, '104': /Caixa Economica/, '341': /Itaú/, '237': /Bradesco/, '033': /Santander/, '260': /^NU Pagamentos/, '077': /Inter/, '336': /C6/, '748': /Sicredi/, '756': /Sicoob/, '323': /Mercado Pago/, '290': /Pagseguro/i };
    expect(COMUNS.map((b) => b.codigo).sort()).toEqual(Object.keys(noBc).sort());
    for (const [codigo, nome] of Object.entries(noBc)) expect(BANCOS.find(([c]) => c === codigo)?.[1]).toMatch(nome);
  });

  it('cor de banco: iniciais com 4,5:1, e o contorno do tema separa o selo do cartão nas paletas claras e escuras', () => {
    for (const b of COMUNS.filter((c) => c.cor)) expect(contraste(textoSobre(b.cor as string), b.cor as string)).toBeGreaterThanOrEqual(4.5);
    for (const { cores } of Object.values(PALETAS)) expect(contraste(cores.bordaCampo, cores.superficie)).toBeGreaterThanOrEqual(3);
  });

  it('iniciais de quem não está entre os mais usados', () => {
    expect(siglaDoBanco('Banco da Amazonia')).toBe('AM');
    expect(siglaDoBanco('State Street BR')).toBe('SS');
    expect(siglaDoBanco('STN')).toBe('ST');
    for (const [, , curto] of BANCOS) expect(siglaDoBanco(curto)).not.toMatch(/^$|[^A-ZÀ-Ý0-9]|.{3}/);
  });
});

describe('escolha do banco', () => {
  const valores = (texto: string, atual = '') => buscarBancos(texto, atual).map((o) => o.valor);
  it('sem busca, os doze e "Outro banco"; o já escolhido continua à vista', () => {
    expect(valores('')).toEqual([...COMUNS.map((b) => b.codigo), OUTRO_BANCO]);
    expect(valores('', '003')).toContain('003');
  });
  it('acha por nome conhecido, nome oficial, sem acento e por código; nunca fica sem saída', () => {
    expect(valores('nubank')[0]).toBe('260');
    expect(valores('nu pagamentos')).toContain('260');
    expect(valores('ITAU')[0]).toBe('341');
    expect(valores('461')[0]).toBe('461');
    expect(valores('banco que não existe')).toEqual([OUTRO_BANCO]);
    expect(valores('banco').length).toBeLessThanOrEqual(31);
    expect(OPCOES_DE_BANCO).toHaveLength(464);
  });
  it('preenche o nome sem apagar o que a pessoa escreveu', () => {
    expect(nomeAoTrocarBanco('', '', '260')).toBe('Nubank');
    expect(nomeAoTrocarBanco('Nubank', '260', '341')).toBe('Itaú');
    expect(nomeAoTrocarBanco('Nubank', '260', OUTRO_BANCO)).toBe('');
    expect(nomeAoTrocarBanco('Conta da loja', '260', '341')).toBe('Conta da loja');
    expect(nomeAoTrocarBanco('Conta da loja', '', OUTRO_BANCO)).toBe('Conta da loja');
  });
  it('a segunda conta do mesmo banco vem com número, sem repetir nome que já existe', () => {
    const caixa = { nome: 'Caixa', bancoCodigo: '104' };
    expect(nomeAoTrocarBanco('', '', '104', [caixa])).toBe('Caixa 2');
    expect(nomeAoTrocarBanco('', '', '104', [caixa, { nome: 'caixa 2', bancoCodigo: '104' }])).toBe('Caixa 3');
    expect(nomeAoTrocarBanco('', '', '104', [{ nome: 'Conta da loja', bancoCodigo: '104' }])).toBe('Caixa 2');
    expect(nomeAoTrocarBanco('', '', '104', [{ nome: 'Caixa', bancoCodigo: null }])).toBe('Caixa 2');
    // "Caixa 2" veio do banco: troca junto e some no "Em mãos".
    expect(nomeAoTrocarBanco('Caixa 2', '104', '341', [caixa])).toBe('Itaú');
    expect(nomeAoTrocarBanco('Caixa 2', '104', '', [caixa])).toBe('');
    expect(nomeAoTrocarBanco('Caixa da loja', '104', '341', [caixa])).toBe('Caixa da loja');
  });
  it('a ajuda do saldo diz de quando é o número', () => {
    expect(ajudaDoSaldoInicial('2027-01-01', '2027-01-01')).toBe('Quanto tem na conta hoje. Em branco, começa em zero.');
    expect(ajudaDoSaldoInicial('2027-12-01', '2027-12-20')).toBe('Quanto tinha em 01/12. Em branco, começa em zero.');
    expect(ajudaDoSaldoInicial('2026-12-01', '2027-01-01')).toBe('Quanto tinha em 01/12/2026. Em branco, começa em zero.');
    expect(ajudaDoSaldoInicial(null, '2027-01-01')).toBe('Quanto tinha no dia em que a conta começa a contar. Em branco, começa em zero.');
  });
});

describe('o que vai no pedido', () => {
  it('ao criar, só o que foi preenchido, sem espaço em volta', () => {
    expect(bancoEDados(formulario(), null)).toEqual({});
    expect(bancoEDados(formulario({ banco: OUTRO_BANCO }), null)).toEqual({});
    expect(bancoEDados(formulario({ banco: '260', dados: { titular: ' Ana Fictícia ', agencia: '0001', numero: ' ', modalidade: 'PAGAMENTO' } }), null))
      .toEqual({ bancoCodigo: '260', dados: { titular: 'Ana Fictícia', agencia: '0001', modalidade: 'PAGAMENTO' } });
  });
  it('ao editar, em branco mantém: nada vazio vai, a não ser banco e tipo que a pessoa tirou', () => {
    const igual = { banco: '260', dados: { ...VAZIO, modalidade: 'CORRENTE' as const } };
    expect(bancoEDados(formulario(igual), GUARDADA)).toEqual({});
    expect(bancoEDados(formulario({ ...igual, banco: OUTRO_BANCO }), GUARDADA)).toEqual({ bancoCodigo: '' });
    expect(bancoEDados(formulario({ ...igual, dados: { ...VAZIO, numero: '99887-1' } }), GUARDADA)).toEqual({ dados: { numero: '99887-1', modalidade: '' } });
  });
  it('apagar os dados leva só o que foi escrito de novo', () => {
    expect(bancoEDados(formulario({ banco: '260', remover: true }), GUARDADA)).toEqual({ removerDados: true });
    expect(bancoEDados(formulario({ banco: '260', remover: true, dados: { ...VAZIO, titular: 'Ana', modalidade: 'CORRENTE' } }), GUARDADA))
      .toEqual({ removerDados: true, dados: { titular: 'Ana', modalidade: 'CORRENTE' } });
  });
  it('"Em mãos" não leva banco nem dados', () => {
    expect(bancoEDados(formulario({ tipo: 'DINHEIRO', banco: '260', remover: true, dados: { ...VAZIO, titular: 'Ana' } }), GUARDADA)).toEqual({});
  });
});

it('confere agência e número como a API, e deixa em branco', () => {
  expect(errosDosDados(VAZIO)).toEqual({});
  expect(errosDosDados({ titular: 'Ana', agencia: '1234-X', numero: '12.345-6' })).toEqual({});
  expect(Object.keys(errosDosDados({ titular: 'a'.repeat(101), agencia: 'XX', numero: '1' }))).toEqual(['dados.titular', 'dados.agencia', 'dados.numero']);
  expect(Object.keys(errosDosDados({ titular: '', agencia: '12345678901', numero: '12/3' }))).toEqual(['dados.agencia', 'dados.numero']);
});

it('resume a conta sem repetir o banco que já está no nome', () => {
  expect(detalheDaConta(GUARDADA)).toBe('Conta corrente · final 4821');
  expect(detalheDaConta({ ...GUARDADA, nome: 'Reserva', dados: { ...NADA, modalidade: 'PAGAMENTO' } })).toBe('Nubank · Conta de pagamento');
  expect(detalheDaConta(conta({ nome: 'Caixa pequeno', tipo: 'DINHEIRO' }))).toBe('Em mãos');
  expect([temDadosGuardados(GUARDADA), temDadosGuardados(conta({ bancoCodigo: '260' })), temDadosGuardados(null)]).toEqual([true, false, false]);
});

it('copia só o que existe', () => {
  expect(textoDosDados(linhasDosDados({ titular: 'Ana Fictícia', agencia: null, numero: '12345-6', modalidade: 'POUPANCA' }, '341')))
    .toBe('Banco: Itaú (341)\nTitular: Ana Fictícia\nConta: 12345-6\nTipo de conta: Poupança');
  expect(linhasDosDados({ titular: null, agencia: null, numero: null, modalidade: null }, null)).toEqual([]);
});
